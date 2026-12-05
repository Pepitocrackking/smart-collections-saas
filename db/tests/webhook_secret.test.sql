-- Privacidad del secreto del webhook (Fase 7 / tarea 7.7). Ejecutar: pnpm db:test
begin;
select plan(9);

-- Un secreto existente puesto por el sistema
update public.organizations set webhook_secret = 'abc' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'; -- viewer
select throws_ok($$select webhook_secret from public.organizations$$, '42501', null,
  'el viewer no puede leer la columna webhook_secret');
select throws_ok($$select * from public.organizations$$, '42501', null, 'ni con select *');
select lives_ok($$select id, name, webhook_url, manager_email from public.organizations$$,
  'sí puede leer el resto de columnas');
select throws_ok($$select public.get_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, '42501', 'forbidden',
  'ni por la función');
select throws_ok($$select public.ensure_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true)$$, '42501', 'forbidden',
  'ni regenerarlo');

set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'; -- owner
select is(public.get_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'abc', 'el owner lo obtiene por la función');
select is(public.ensure_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'abc', 'ensure no cambia uno existente');
select isnt(public.ensure_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true), 'abc', 'regenerar lo cambia');

set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'; -- owner de otra org
select throws_ok($$select public.get_webhook_secret('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, '42501', 'forbidden',
  'el owner de otra organización tampoco');

select * from finish();
rollback;
