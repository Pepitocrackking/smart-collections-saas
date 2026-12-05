-- Fase 5 / tarea 5.4: reporte de pago desde el portal público.
-- Una sola llamada = una transacción: guarda el reporte y pasa la factura a "en revisión".
-- Solo la ejecuta el API con service role; la factura la resuelve el servidor a partir del token.

alter table public.payment_reports
  add column currency text not null default 'USD' check (currency in ('USD', 'VES')),
  -- monto tal como lo escribió el cliente, en `currency` (amount_reported es siempre el equivalente en USD)
  add column amount_original numeric(14, 2) check (amount_original is null or amount_original > 0),
  -- tasa Bs/USD con la que se convirtió (null si pagó en USD)
  add column rate_bs numeric(12, 4) check (rate_bs is null or rate_bs > 0);

create function public.submit_payment_report(
  p_invoice_id uuid,
  p_method text,
  p_reference text,
  p_amount_usd numeric,
  p_currency text,
  p_amount_original numeric,
  p_rate_bs numeric,
  p_receipt_path text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices%rowtype;
  v_ref text := trim(p_reference);
  v_id uuid;
begin
  -- bloquea la factura: dos reportes simultáneos se serializan
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;
  if v_inv.status = 'paid' then
    raise exception 'invoice_paid' using errcode = 'P0001';
  end if;
  if (select count(*) from public.payment_reports
      where invoice_id = v_inv.id and status = 'pending_approval') >= 5 then
    raise exception 'too_many_pending' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payment_reports
             where invoice_id = v_inv.id and status in ('pending_approval', 'approved')
               and lower(trim(reference_number)) = lower(v_ref)) then
    raise exception 'duplicate_reference' using errcode = 'P0001';
  end if;
  -- tolerancia de 5 % por diferencias de tasa al pagar en bolívares
  if p_amount_usd > (v_inv.amount_usd - v_inv.amount_paid_usd) * 1.05 then
    raise exception 'amount_exceeds_balance' using errcode = 'P0001';
  end if;
  if p_receipt_path is not null
     and p_receipt_path not like v_inv.org_id::text || '/' || v_inv.id::text || '/%' then
    raise exception 'invalid_receipt_path' using errcode = 'P0001';
  end if;

  insert into public.payment_reports (
    org_id, invoice_id, method, reference_number, amount_reported,
    currency, amount_original, rate_bs, receipt_image_path
  ) values (
    v_inv.org_id, v_inv.id, p_method, v_ref, p_amount_usd,
    p_currency, p_amount_original, p_rate_bs, p_receipt_path
  ) returning id into v_id;

  -- la tasa vista por el cliente queda guardada en la factura
  update public.invoices
  set status = case when status in ('pending', 'overdue') then 'in_review' else status end,
      exchange_rate_bs = coalesce(p_rate_bs, exchange_rate_bs)
  where id = v_inv.id;

  return v_id;
end;
$$;

revoke all on function public.submit_payment_report(uuid, text, text, numeric, text, numeric, numeric, text)
  from public, anon, authenticated;
grant execute on function public.submit_payment_report(uuid, text, text, numeric, text, numeric, numeric, text)
  to service_role;
