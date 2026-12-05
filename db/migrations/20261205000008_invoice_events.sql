-- Fase 6 / tarea 6.4: historial (auditoría) por factura.
-- Lo escriben triggers (security definer), así no depende de que cada punto de entrada
-- (panel, API, importación, portal, cron) se acuerde de registrar el evento. Nadie lo edita.

create table public.invoice_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null,
  kind text not null check (kind in (
    'invoice_created', 'status_changed', 'payment_reported', 'payment_approved', 'payment_rejected'
  )),
  actor_id uuid references auth.users (id) on delete set null,   -- null = cliente (portal) o sistema
  actor_email text,
  data jsonb not null default '{}'::jsonb,
  -- clock_timestamp: varios eventos de una misma transacción conservan su orden real
  created_at timestamptz not null default clock_timestamp(),
  foreign key (invoice_id, org_id) references public.invoices (id, org_id) on delete cascade
);

create index invoice_events_invoice_idx on public.invoice_events (invoice_id, created_at desc);

alter table public.invoice_events enable row level security;
revoke all on public.invoice_events from anon;
revoke insert, update, delete on public.invoice_events from authenticated;
create policy invoice_events_select on public.invoice_events for select to authenticated
  using (public.is_org_member(org_id));

create function public.log_invoice_event(
  p_org uuid, p_invoice uuid, p_kind text, p_data jsonb, p_actor uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(p_actor, (select auth.uid()));  -- null = cliente del portal o sistema
begin
  insert into public.invoice_events (org_id, invoice_id, kind, actor_id, actor_email, data)
  values (p_org, p_invoice, p_kind, v_actor,
          (select u.email from auth.users u where u.id = v_actor), coalesce(p_data, '{}'::jsonb));
end;
$$;
revoke all on function public.log_invoice_event(uuid, uuid, text, jsonb, uuid) from public, anon, authenticated;

-- Factura creada
create function public.trg_invoice_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_invoice_event(new.org_id, new.id, 'invoice_created',
    jsonb_build_object('invoice_number', new.invoice_number, 'amount_usd', new.amount_usd, 'status', new.status));
  return new;
end;
$$;
create trigger invoices_log_created after insert on public.invoices
  for each row execute function public.trg_invoice_created();

-- Cambio de estado
create function public.trg_invoice_status_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_invoice_event(new.org_id, new.id, 'status_changed',
    jsonb_build_object('from', old.status, 'to', new.status, 'amount_paid_usd', new.amount_paid_usd));
  return new;
end;
$$;
create trigger invoices_log_status after update of status on public.invoices
  for each row when (old.status is distinct from new.status)
  execute function public.trg_invoice_status_changed();

-- Pago reportado por el cliente
create function public.trg_report_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_invoice_event(new.org_id, new.invoice_id, 'payment_reported',
    jsonb_build_object('report_id', new.id, 'method', new.method, 'reference', new.reference_number,
      'amount_usd', new.amount_reported, 'currency', new.currency, 'amount_original', new.amount_original,
      'has_receipt', new.receipt_image_path is not null));
  return new;
end;
$$;
create trigger payment_reports_log_created after insert on public.payment_reports
  for each row execute function public.trg_report_created();

-- Pago aprobado / rechazado
create function public.trg_report_reviewed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_invoice_event(new.org_id, new.invoice_id,
    case new.status when 'approved' then 'payment_approved' else 'payment_rejected' end,
    jsonb_build_object('report_id', new.id, 'reference', new.reference_number,
      'amount_usd', coalesce(new.amount_approved_usd, new.amount_reported), 'note', new.review_note),
    new.reviewed_by);
  return new;
end;
$$;
create trigger payment_reports_log_reviewed after update of status on public.payment_reports
  for each row when (old.status = 'pending_approval' and new.status in ('approved', 'rejected'))
  execute function public.trg_report_reviewed();
