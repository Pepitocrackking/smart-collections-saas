-- Rotación del token público de una factura (Fase 12 / tarea 12.3). Ejecutar: pnpm pg:test
begin;
select plan(10);

create temp table old_token as
  select public_token as t from public.invoices where id = 'a1000001-0000-0000-0000-00000000000a';
grant select on old_token to authenticated, anon;

-- Un owner rota el token de su factura
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
create temp table new_token as
  select public.rotate_invoice_token('a1000001-0000-0000-0000-00000000000a') as t;
grant select on new_token to authenticated;

select is(length((select t from new_token)), 64, 'devuelve un token nuevo de 64 hex');
select isnt((select t from new_token), (select t from old_token), 'el token cambió');
select is((select public_token from public.invoices where id = 'a1000001-0000-0000-0000-00000000000a'),
  (select t from new_token), 'la factura guarda el nuevo');
select is((select count(*)::int from public.invoices where public_token = (select t from old_token)), 0,
  'el enlace anterior ya no corresponde a ninguna factura');
select is((select count(*)::int from public.invoice_events
  where invoice_id = 'a1000001-0000-0000-0000-00000000000a' and kind = 'token_rotated'), 1,
  'queda en el historial');
select is((select data::text from public.invoice_events
  where invoice_id = 'a1000001-0000-0000-0000-00000000000a' and kind = 'token_rotated'), '{}',
  'el historial no guarda ningún token');

-- El UPDATE directo sigue prohibido
select throws_ok(
  $$update public.invoices set public_token = 'otro' where id = 'a1000001-0000-0000-0000-00000000000a'$$,
  'P0001', 'public_token no se puede modificar', 'sigue siendo inmutable por UPDATE directo');

-- Un viewer no puede
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$select public.rotate_invoice_token('a1000001-0000-0000-0000-00000000000a')$$,
  '42501', 'forbidden', 'un viewer no puede rotar');

-- Un owner de otra organización tampoco (ni ve la factura: RLS no lo evita porque la función es definer,
-- la comprobación de rol sí)
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select throws_ok($$select public.rotate_invoice_token('a1000001-0000-0000-0000-00000000000a')$$,
  '42501', 'forbidden', 'otra organización no puede rotar');

-- anon no puede ejecutarla
reset role;
set local role anon;
select throws_ok($$select public.rotate_invoice_token('a1000001-0000-0000-0000-00000000000a')$$,
  '42501', null, 'anon no puede ejecutarla');

select * from finish();
rollback;
