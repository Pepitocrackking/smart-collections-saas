-- Historial por factura (Fase 6 / tarea 6.4). Ejecutar: pnpm db:test
begin;
select plan(12);

-- El seed ya generó "invoice_created" por cada factura (los triggers corren también en el seed)
select is((select count(*)::int from public.invoice_events where kind = 'invoice_created'), 9,
  'cada factura del seed tiene su evento de creación');
select is((select count(*)::int from public.invoice_events where invoice_id = 'a1000006-0000-0000-0000-00000000000a'), 2,
  'F-0006: creada + reporte pendiente del seed');

-- Portal (service role) reporta un pago en F-0004
set local role service_role;
select public.submit_payment_report('a1000004-0000-0000-0000-00000000000a', 'zelle', 'EVT-1', 100, 'USD', 100, null, null);
reset role;

select is((select data->>'reference' from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a' and kind = 'payment_reported'), 'EVT-1',
  'el reporte del cliente queda registrado');
select is((select actor_id from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a' and kind = 'payment_reported'), null,
  'sin actor (cliente anónimo)');
select is((select data->>'to' from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a' and kind = 'status_changed'), 'in_review',
  'el paso a "en revisión" también');

-- Un owner aprueba parcialmente
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select public.review_payment_report(
  (select id from public.payment_reports where reference_number = 'EVT-1'), true, null, 60);

select is((select actor_email from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a' and kind = 'payment_approved'),
  'demo@smartcollections.test', 'la aprobación registra quién la hizo');
select is((select (data->>'amount_usd')::numeric from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a' and kind = 'payment_approved'), 60.00,
  'con el monto acreditado');
select is((select array_agg(kind order by created_at) from public.invoice_events
  where invoice_id = 'a1000004-0000-0000-0000-00000000000a'),
  array['invoice_created', 'payment_reported', 'status_changed', 'payment_approved', 'status_changed'],
  'el orden cronológico se conserva dentro de la misma transacción');

-- Inmutable para los usuarios
select throws_ok($$insert into public.invoice_events (org_id, invoice_id, kind)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1000004-0000-0000-0000-00000000000a', 'status_changed')$$,
  '42501', null, 'un usuario no puede insertar eventos');
select throws_ok($$delete from public.invoice_events$$, '42501', null, 'ni borrarlos');

-- Aislamiento
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.invoice_events where org_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'otra organización no ve el historial');
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select cmp_ok((select count(*)::int from public.invoice_events), '>', 9, 'el viewer sí puede leer el historial de su org');

select * from finish();
rollback;
