-- Reporte de pago del portal (Fase 5 / tarea 5.4). Ejecutar: pnpm db:test
begin;
select plan(14);

-- ============ Solo service role ============
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'zelle', 'ZZ-1', 10, 'USD', 10, null, null)$$,
  '42501', null, 'un usuario autenticado no puede llamar submit_payment_report');
set local role anon;
select throws_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'zelle', 'ZZ-1', 10, 'USD', 10, null, null)$$,
  '42501', null, 'anon no puede llamar submit_payment_report');
reset role;
set local role service_role;

-- ============ Flujo feliz (F-0001: 1250 USD, pendiente) ============
select lives_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'pago_movil', ' 00998877 ',
      1000, 'VES', 48500, 48.5,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000001-0000-0000-0000-00000000000a/comprobante.png')$$,
  'registra el reporte');
select is((select status from public.invoices where id = 'a1000001-0000-0000-0000-00000000000a'),
  'in_review', 'la factura pasa a en revisión');
select is((select exchange_rate_bs from public.invoices where id = 'a1000001-0000-0000-0000-00000000000a'),
  48.5::numeric, 'guarda la tasa en la factura');
select is((select reference_number from public.payment_reports where currency = 'VES'),
  '00998877', 'recorta espacios de la referencia');
select is((select status from public.payment_reports where currency = 'VES'),
  'pending_approval', 'el reporte queda pendiente de aprobación');

-- ============ Rechazos ============
select throws_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'zelle', '00998877', 10, 'USD', 10, null, null)$$,
  'P0001', 'duplicate_reference', 'rechaza la misma referencia (sin distinguir mayúsculas/espacios)');
select throws_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'zelle', 'ZZ-2', 5000, 'USD', 5000, null, null)$$,
  'P0001', 'amount_exceeds_balance', 'rechaza montos que exceden el saldo');
select throws_ok(
  $$select public.submit_payment_report('a1000008-0000-0000-0000-00000000000a', 'zelle', 'ZZ-3', 5, 'USD', 5, null, null)$$,
  'P0001', 'invoice_paid', 'rechaza facturas ya pagadas');
select throws_ok(
  $$select public.submit_payment_report('a1000001-0000-0000-0000-00000000000a', 'zelle', 'ZZ-4', 5, 'USD', 5, null,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/otra/x.png')$$,
  'P0001', 'invalid_receipt_path', 'el comprobante debe vivir bajo {org}/{factura}/');
select throws_ok(
  $$select public.submit_payment_report('00000000-0000-0000-0000-000000000000', 'zelle', 'ZZ-5', 5, 'USD', 5, null, null)$$,
  'P0002', 'invoice_not_found', 'factura inexistente');

-- ============ Límite de pendientes por factura ============
select lives_ok($$
  select public.submit_payment_report('a1000002-0000-0000-0000-00000000000a', 'zelle', 'LIM-' || i, 1, 'USD', 1, null, null)
  from generate_series(1, 5) i$$, 'acepta hasta 5 reportes pendientes');
select throws_ok(
  $$select public.submit_payment_report('a1000002-0000-0000-0000-00000000000a', 'zelle', 'LIM-6', 1, 'USD', 1, null, null)$$,
  'P0001', 'too_many_pending', 'el sexto pendiente se rechaza');

select * from finish();
rollback;
