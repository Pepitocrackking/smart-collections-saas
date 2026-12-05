-- Dashboard financiero (Fase 8 / tarea 8.1). Ejecutar: pnpm db:test
-- Datos del seed (org A): F-0001 1250 (+3), F-0002 480 (-5), F-0003 920.50 (-20), F-0004 310 (+12),
-- F-0005 2100 (-45), F-0006 150 (-2, in_review), F-0007 760 (-70), F-0008 540 pagada.
begin;
select plan(29);

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- ============ Resumen ============
select is((select total_open_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 5970.50, 'total por cobrar (sin la pagada)');
select is((select open_count from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 7, 'facturas abiertas');
select is((select overdue_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 4410.50, 'cartera vencida por fecha (incluye la que está en revisión)');
select is((select overdue_count from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 5, 'facturas vencidas');
select is((select overdue_over30_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 2860.00, 'cartera vencida de más de 30 días');
select is((select in_review_count from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 1, 'facturas en revisión');
select is((select total_open_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', current_date - 30, current_date + 30)), 3110.50,
  'el filtro de fechas acota por vencimiento (480 + 920.50 + 150 + 1250 + 310)');
select is((select total_open_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', current_date + 100, null)), 0.00,
  'un rango sin facturas da cero (no null)');

-- ============ Aging ============
select is((select count(*)::int from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 5, 'siempre 5 tramos');
select is((select string_agg(bucket, ',' order by sort_order) from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')),
  'al_dia,0-30,31-60,61-90,+90', 'tramos en orden');
select is((select amount_usd from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where bucket = 'al_dia'), 1560.00, 'al día');
select is((select amount_usd from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where bucket = '0-30'), 1550.50, '0-30');
select is((select amount_usd from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where bucket = '31-60'), 2100.00, '31-60');
select is((select amount_usd from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where bucket = '61-90'), 760.00, '61-90');
select is((select amount_usd from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where bucket = '+90'), 0.00, '+90 vacío es 0');
select is((select sum(amount_usd) from public.dashboard_aging('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')),
  (select total_open_usd from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 'el aging suma el total por cobrar');

-- ============ Proyección ============
select is((select count(*)::int from public.dashboard_projection('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 9, 'semana 0 (vencido) + 8 semanas');
select is((select amount_usd from public.dashboard_projection('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where week_index = 0), 4410.50, 'ya vencido');
select is((select amount_usd from public.dashboard_projection('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where week_index = 1), 1250.00, 'semana 1 (vence en 3 días)');
select is((select amount_usd from public.dashboard_projection('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where week_index = 2), 310.00, 'semana 2 (vence en 12 días)');
select is((select week_end - week_start from public.dashboard_projection('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where week_index = 3), 6, 'cada semana abarca 7 días');

-- ============ Recuperación ============
select is((select count(*)::int from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), 6, 'por defecto, 6 meses');
select is((select max(month) from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')), date_trunc('month', public.caracas_today())::date, 'termina en el mes actual');
select is((select rate_pct from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') order by month desc limit 1), 0.0, 'sin cobros aprobados la tasa es 0');

-- Un cobro aprobado se refleja: abono de 800 sobre F-0005 (2100) aprobado ahora
reset role;
update public.payment_reports set status = 'approved', amount_approved_usd = 800, reviewed_at = now() where id = 'c1000001-0000-0000-0000-00000000000a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select collected_usd from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') order by month desc limit 1), 800.00, 'cobrado del mes');
select cmp_ok((select rate_pct from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') order by month desc limit 1), '>', 0::numeric, 'la tasa sube');
select is((select count(*)::int from public.dashboard_recovery('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2020-01-01', '2026-12-31')), 36, 'máximo 36 meses');

-- ============ Aislamiento ============
select is((select total_open_usd from public.dashboard_summary('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')), 0.00,
  'el usuario de la org A no ve cifras de la org B');
set local role anon;
select throws_ok($$select * from public.dashboard_summary('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, '42501', null, 'anon no puede ejecutar el resumen');
select * from finish();
rollback;
