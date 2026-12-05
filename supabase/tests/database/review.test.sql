-- Conciliación: aprobar/rechazar reportes de pago (Fase 6 / tarea 6.2). Ejecutar: pnpm db:test
begin;
select plan(20);

-- Reportes de prueba creados como lo haría el portal (service role)
set local role service_role;
-- F-0002: 480 USD, vencida. Dos reportes pendientes: 200 y 280
select public.submit_payment_report('a1000002-0000-0000-0000-00000000000a', 'zelle', 'REV-1', 200, 'USD', 200, null, null);
select public.submit_payment_report('a1000002-0000-0000-0000-00000000000a', 'zelle', 'REV-2', 280, 'USD', 280, null, null);
-- F-0004: 310 USD, vigente. Un reporte de 150
select public.submit_payment_report('a1000004-0000-0000-0000-00000000000a', 'zelle', 'REV-3', 150, 'USD', 150, null, null);
reset role;

create temp table ids on commit drop as
select reference_number as ref, id from public.payment_reports;
grant select on ids to authenticated;

-- ============ Autorización ============
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'; -- viewer
select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-1'), true)$$,
  '42501', 'forbidden', 'viewer no puede aprobar');

set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'; -- owner de otra org
select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-1'), true)$$,
  '42501', 'forbidden', 'el owner de otra organización no puede aprobar');
select throws_ok($$select public.review_payment_report('00000000-0000-0000-0000-000000000000', true)$$,
  'P0002', 'report_not_found', 'reporte inexistente');

set local role anon;
select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-1'), true)$$,
  '42501', null, 'anon no puede ejecutarla');
set local role authenticated;

-- ============ Aprobación parcial (owner de la org A) ============
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select public.review_payment_report((select id from ids where ref = 'REV-1'), true)->>'invoice_status'),
  'in_review', 'tras un abono parcial, con otro reporte pendiente, sigue en revisión');
select is((select amount_paid_usd from public.invoices where id = 'a1000002-0000-0000-0000-00000000000a'),
  200.00, 'suma el abono al pagado');
select is((select reviewed_by from public.payment_reports where reference_number = 'REV-1'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'registra quién revisó');
select is((select amount_approved_usd from public.payment_reports where reference_number = 'REV-1'),
  200.00, 'registra el monto acreditado');

select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-1'), false, 'x')$$,
  'P0001', 'already_reviewed', 'no se puede revisar dos veces');

-- ============ Rechazo ============
select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-2'), false)$$,
  'P0001', 'note_required', 'rechazar exige una nota');
select is((select public.review_payment_report((select id from ids where ref = 'REV-2'), false, 'No aparece en el banco')->>'invoice_status'),
  'overdue', 'al rechazar el último pendiente vuelve a vencida (fecha pasada)');
select is((select review_note from public.payment_reports where reference_number = 'REV-2'),
  'No aparece en el banco', 'guarda la nota del rechazo');
select is((select amount_paid_usd from public.invoices where id = 'a1000002-0000-0000-0000-00000000000a'),
  200.00, 'rechazar no cambia lo pagado');

-- ============ Monto ajustado y cierre del saldo ============
select is((select public.review_payment_report((select id from ids where ref = 'REV-3'), true, null, 100)->>'invoice_status'),
  'pending', 'abono ajustado: factura vigente vuelve a pendiente');
select is((select amount_approved_usd from public.payment_reports where reference_number = 'REV-3'),
  100.00, 'acredita el monto ajustado, no el reportado (150)');

-- F-0006 (150 USD, en revisión) con su reporte del seed: aprobarlo la deja pagada
select is((select public.review_payment_report('c1000001-0000-0000-0000-00000000000a', true)->>'invoice_status'),
  'paid', 'el reporte que cubre el total deja la factura pagada');
select is((select amount_paid_usd from public.invoices where id = 'a1000006-0000-0000-0000-00000000000a'),
  150.00, 'pagado = total');

-- Aprobar de más: se acredita solo el saldo
reset role;
set local role service_role;
select public.submit_payment_report('a1000003-0000-0000-0000-00000000000a', 'zelle', 'REV-4', 960, 'USD', 960, null, null); -- F-0003 = 920.50 (+5 % ok)
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select (public.review_payment_report((select id from public.payment_reports where reference_number = 'REV-4'), true)->>'credited_usd')::numeric),
  920.50, 'nunca acredita más que el saldo');
select is((select status from public.invoices where id = 'a1000003-0000-0000-0000-00000000000a'),
  'paid', 'y queda pagada');

-- Aprobar sobre una factura ya pagada se rechaza
select throws_ok($$select public.review_payment_report((select id from ids where ref = 'REV-3'), true)$$,
  'P0001', 'already_reviewed', 'un reporte ya revisado no se vuelve a procesar');

select * from finish();
rollback;
