-- Dashboard financiero (Fase 8 / tarea 8.1).
-- Todas las funciones son `security invoker`: corren con los permisos del usuario, así que RLS
-- sigue aislando por organización (además filtran por p_org porque un usuario puede ser de varias).
-- "Hoy" es siempre el día de Caracas, igual que review_payment_report y el motor de cobranza.

create function public.caracas_today() returns date
  language sql stable
  as $$ select (now() at time zone 'America/Caracas')::date $$;

-- Saldo abierto de una factura = monto − abonos acreditados. Una factura `paid` no debe nada.
-- Se usa en las 3 funciones de "foto de hoy" (resumen, aging, proyección).

-- 1) KPIs: total por cobrar, cartera vencida (por fecha, sin importar el estado guardado) y en revisión.
--    p_from/p_to filtran por fecha de vencimiento (ambos inclusivos y opcionales).
create function public.dashboard_summary(p_org uuid, p_from date default null, p_to date default null)
  returns table (
    total_open_usd numeric,
    open_count int,
    overdue_usd numeric,
    overdue_count int,
    overdue_over30_usd numeric,
    overdue_over30_count int,
    in_review_count int
  )
  language sql stable security invoker set search_path = public
as $$
  with open_inv as (
    select i.status, public.caracas_today() - i.due_date as days_over,
           i.amount_usd - i.amount_paid_usd as open_usd
    from public.invoices i
    where i.org_id = p_org
      and i.status <> 'paid'
      and i.amount_usd > i.amount_paid_usd
      and (p_from is null or i.due_date >= p_from)
      and (p_to is null or i.due_date <= p_to)
  )
  select
    coalesce(sum(open_usd), 0)::numeric,
    count(*)::int,
    coalesce(sum(open_usd) filter (where days_over > 0), 0)::numeric,
    (count(*) filter (where days_over > 0))::int,
    coalesce(sum(open_usd) filter (where days_over > 30), 0)::numeric,
    (count(*) filter (where days_over > 30))::int,
    (count(*) filter (where status = 'in_review'))::int
  from open_inv
$$;

-- 2) Antigüedad de saldos. Siempre devuelve los 5 tramos (aunque estén en cero) en orden.
--    Mismas fronteras que `agingBucket` de packages/shared: ≤0 al día, 1-30, 31-60, 61-90, >90.
create function public.dashboard_aging(p_org uuid, p_from date default null, p_to date default null)
  returns table (bucket text, sort_order int, invoice_count int, amount_usd numeric)
  language sql stable security invoker set search_path = public
as $$
  with open_inv as (
    select public.caracas_today() - i.due_date as days_over,
           i.amount_usd - i.amount_paid_usd as open_usd
    from public.invoices i
    where i.org_id = p_org
      and i.status <> 'paid'
      and i.amount_usd > i.amount_paid_usd
      and (p_from is null or i.due_date >= p_from)
      and (p_to is null or i.due_date <= p_to)
  ), tagged as (
    select open_usd,
      case when days_over <= 0 then 'al_dia'
           when days_over <= 30 then '0-30'
           when days_over <= 60 then '31-60'
           when days_over <= 90 then '61-90'
           else '+90' end as bucket
    from open_inv
  )
  select b.bucket, b.ord, (count(t.bucket))::int, coalesce(sum(t.open_usd), 0)::numeric
  from (values ('al_dia', 0), ('0-30', 1), ('31-60', 2), ('61-90', 3), ('+90', 4)) as b(bucket, ord)
  left join tagged t on t.bucket = b.bucket
  group by b.bucket, b.ord
  order by b.ord
$$;

-- 3) Tasa de recuperación mensual.
--    exigible(mes) = Σ por factura con vencimiento ≤ fin de mes de (monto − abonos aprobados ANTES del mes)
--                  = saldo vencido al inicio del mes + facturas que vencen en el mes.
--    cobrado(mes)  = Σ abonos aprobados en el mes (día de Caracas de reviewed_at) sobre esas mismas facturas.
--    tasa = cobrado / exigible × 100 (null si no hay nada exigible). Rango por defecto: últimos 6 meses;
--    máximo 36 meses para acotar el costo.
create function public.dashboard_recovery(p_org uuid, p_from date default null, p_to date default null)
  returns table (month date, collected_usd numeric, due_usd numeric, rate_pct numeric)
  language sql stable security invoker set search_path = public
as $$
  with bounds as (
    select date_trunc('month', coalesce(p_from, public.caracas_today() - interval '5 months'))::date as m0,
           date_trunc('month', coalesce(p_to, public.caracas_today()))::date as m1
  ), months as (
    select generate_series(m0, least(m1, (m0 + interval '35 months')::date), interval '1 month')::date as m
    from bounds
  ), calc as (
    select mo.m,
      coalesce((
        select sum(pr.amount_approved_usd)
        from public.payment_reports pr
        join public.invoices i on i.id = pr.invoice_id and i.org_id = pr.org_id
        where pr.org_id = p_org and pr.status = 'approved'
          and (pr.reviewed_at at time zone 'America/Caracas')::date >= mo.m
          and (pr.reviewed_at at time zone 'America/Caracas')::date < (mo.m + interval '1 month')::date
          and i.due_date < (mo.m + interval '1 month')::date
      ), 0) as collected,
      coalesce((
        select sum(greatest(i.amount_usd - coalesce((
          select sum(pr.amount_approved_usd)
          from public.payment_reports pr
          where pr.invoice_id = i.id and pr.org_id = i.org_id and pr.status = 'approved'
            and (pr.reviewed_at at time zone 'America/Caracas')::date < mo.m
        ), 0), 0))
        from public.invoices i
        where i.org_id = p_org and i.due_date < (mo.m + interval '1 month')::date
      ), 0) as due
    from months mo
  )
  select m, collected::numeric, due::numeric,
         case when due > 0 then least(round(collected / due * 100, 1), 100) end::numeric
  from calc
  order by m
$$;

-- 4) Proyección de flujo de caja: saldo por cobrar según su semana de vencimiento.
--    Semana 0 = ya vencido; semana k (1..p_weeks) = días [hoy + 7(k−1), hoy + 7k − 1].
--    Es una mirada hacia adelante: no usa el filtro de fechas del dashboard.
create function public.dashboard_projection(p_org uuid, p_weeks int default 8)
  returns table (week_index int, week_start date, week_end date, invoice_count int, amount_usd numeric)
  language sql stable security invoker set search_path = public
as $$
  with params as (select public.caracas_today() as today, least(greatest(p_weeks, 1), 26) as weeks),
  open_inv as (
    select i.due_date, i.amount_usd - i.amount_paid_usd as open_usd
    from public.invoices i
    where i.org_id = p_org and i.status <> 'paid' and i.amount_usd > i.amount_paid_usd
  ), tagged as (
    select o.open_usd,
      case when o.due_date < p.today then 0 else ((o.due_date - p.today) / 7) + 1 end as wk
    from open_inv o, params p
  )
  select w.k::int,
         case when w.k = 0 then null else p.today + 7 * (w.k - 1) end,
         case when w.k = 0 then null else p.today + 7 * w.k - 1 end,
         (count(t.wk))::int,
         coalesce(sum(t.open_usd), 0)::numeric
  from params p
  cross join lateral generate_series(0, p.weeks) as w(k)
  left join tagged t on t.wk = w.k
  group by w.k, p.today
  order by w.k
$$;

revoke all on function public.caracas_today() from public, anon;
revoke all on function public.dashboard_summary(uuid, date, date) from public, anon;
revoke all on function public.dashboard_aging(uuid, date, date) from public, anon;
revoke all on function public.dashboard_recovery(uuid, date, date) from public, anon;
revoke all on function public.dashboard_projection(uuid, int) from public, anon;
grant execute on function public.caracas_today() to authenticated, service_role;
grant execute on function public.dashboard_summary(uuid, date, date) to authenticated, service_role;
grant execute on function public.dashboard_aging(uuid, date, date) to authenticated, service_role;
grant execute on function public.dashboard_recovery(uuid, date, date) to authenticated, service_role;
grant execute on function public.dashboard_projection(uuid, int) to authenticated, service_role;
