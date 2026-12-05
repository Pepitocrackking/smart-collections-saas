-- Fase 7 / tareas 7.5 y 7.6: cola de mensajes con reintentos y contacto del gerente.
-- `message_logs` es a la vez la cola (status = queued) y el historial de envíos.

alter table public.message_logs
  add column subject text,
  -- cuándo se puede (re)intentar; el worker lo adelanta al reservar y al aplicar el backoff
  add column next_attempt_at timestamptz not null default now(),
  add column is_manager_alert boolean not null default false,
  add column provider_message_id text;

create index message_logs_queue_idx on public.message_logs (next_attempt_at) where status = 'queued';

-- Contacto para las alertas internas (reglas con "alerta al gerente")
alter table public.organizations
  add column manager_email text check (manager_email is null or char_length(manager_email) <= 200),
  add column manager_phone text check (manager_phone is null or char_length(manager_phone) <= 30);

-- Encola mensajes ya renderizados. Idempotente: (factura, regla) es único, así que ejecutar el
-- motor dos veces el mismo día no duplica nada. Devuelve cuántos se encolaron de verdad.
create function public.enqueue_messages(p_org uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows debe ser un arreglo JSON' using errcode = '22023';
  end if;
  with ins as (
    insert into public.message_logs
      (org_id, invoice_id, rule_id, channel, provider, recipient, subject, body, is_manager_alert)
    select p_org, (r->>'invoice_id')::uuid, (r->>'rule_id')::uuid, r->>'channel', r->>'provider',
           r->>'recipient', r->>'subject', r->>'body', coalesce((r->>'is_manager_alert')::boolean, false)
    from jsonb_array_elements(p_rows) r
    on conflict (invoice_id, rule_id) where rule_id is not null do nothing
    returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end;
$$;

-- Reserva un lote de mensajes vencidos de la cola. `for update skip locked` permite varios workers
-- sin enviar el mismo mensaje dos veces; el "lease" de 5 min hace que, si el proceso muere a mitad,
-- el mensaje vuelva a intentarse solo (y el intento ya cuenta).
create function public.claim_queued_messages(p_limit int default 50)
returns setof public.message_logs
language sql security definer set search_path = '' as $$
  update public.message_logs m
  set attempts = m.attempts + 1,
      next_attempt_at = now() + interval '5 minutes'
  where m.id in (
    select id from public.message_logs
    where status = 'queued' and next_attempt_at <= now()
    order by next_attempt_at, created_at
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  )
  returning m.*;
$$;

revoke all on function public.enqueue_messages(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.claim_queued_messages(int) from public, anon, authenticated;
grant execute on function public.enqueue_messages(uuid, jsonb) to service_role;
grant execute on function public.claim_queued_messages(int) to service_role;

-- Al entregarse un recordatorio al deudor, la factura lleva la cuenta (las alertas internas no cuentan)
create function public.trg_message_delivered() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_manager_alert then
    update public.invoices
    set reminders_sent_count = reminders_sent_count + 1, last_reminder_at = now()
    where id = new.invoice_id;
  end if;
  return new;
end;
$$;
create trigger message_logs_delivered after update of status on public.message_logs
  for each row when (old.status = 'queued' and new.status in ('sent', 'simulated'))
  execute function public.trg_message_delivered();
