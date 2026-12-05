-- Fase 6 / tarea 6.2: aprobar o rechazar un reporte de pago (conciliación).
-- Transaccional: actualiza el reporte y el saldo/estado de la factura en una sola operación.
-- La llamada la hace un usuario autenticado; la autorización (owner/admin de la org del reporte)
-- se verifica dentro de la función.

alter table public.payment_reports
  -- monto realmente acreditado a la factura (puede diferir del reportado; nunca excede el saldo)
  add column amount_approved_usd numeric(12, 2) check (amount_approved_usd is null or amount_approved_usd > 0);

create function public.review_payment_report(
  p_report_id uuid,
  p_approve boolean,
  p_note text default null,
  p_amount_usd numeric default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid;
  v_rep public.payment_reports%rowtype;
  v_inv public.invoices%rowtype;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_today date := (now() at time zone 'America/Caracas')::date;
  v_credit numeric(12, 2) := 0;
  v_paid numeric(12, 2);
  v_other int;
  v_status text;
begin
  select invoice_id into v_invoice_id from public.payment_reports where id = p_report_id;
  if not found then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;

  -- mismo orden de bloqueo que submit_payment_report: primero la factura, luego el reporte
  select * into v_inv from public.invoices where id = v_invoice_id for update;
  select * into v_rep from public.payment_reports where id = p_report_id for update;

  if not public.has_org_role(v_rep.org_id, array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_rep.status <> 'pending_approval' then
    raise exception 'already_reviewed' using errcode = 'P0001';
  end if;

  select count(*) into v_other from public.payment_reports
  where invoice_id = v_inv.id and status = 'pending_approval' and id <> v_rep.id;

  v_paid := v_inv.amount_paid_usd;

  if p_approve then
    if v_inv.status = 'paid' then
      raise exception 'invoice_paid' using errcode = 'P0001';
    end if;
    v_credit := coalesce(p_amount_usd, v_rep.amount_reported);
    if v_credit <= 0 then
      raise exception 'invalid_amount' using errcode = 'P0001';
    end if;
    -- nunca se acredita más que el saldo (la tolerancia de tasa no genera saldo a favor)
    v_credit := least(round(v_credit, 2), v_inv.amount_usd - v_inv.amount_paid_usd);
    v_paid := v_inv.amount_paid_usd + v_credit;
  elsif v_note is null then
    raise exception 'note_required' using errcode = 'P0001';
  end if;

  update public.payment_reports
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_note = v_note,
      amount_approved_usd = case when p_approve then v_credit end
  where id = v_rep.id;

  v_status := case
    when v_paid >= v_inv.amount_usd then 'paid'
    when v_inv.status = 'paid' then 'paid'                -- ya estaba pagada por otra vía
    when v_other > 0 then 'in_review'
    when v_inv.due_date < v_today then 'overdue'
    else 'pending'
  end;

  update public.invoices set amount_paid_usd = v_paid, status = v_status where id = v_inv.id;

  return jsonb_build_object(
    'invoice_status', v_status,
    'amount_paid_usd', v_paid,
    'credited_usd', v_credit
  );
end;
$$;

revoke all on function public.review_payment_report(uuid, boolean, text, numeric) from public, anon;
grant execute on function public.review_payment_report(uuid, boolean, text, numeric) to authenticated;
