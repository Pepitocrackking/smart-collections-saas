-- Tests de aislamiento multi-tenant (Fase 2 / tarea 2.6). Ejecutar: pnpm db:test
begin;
select plan(24);

-- Ejecuta una sentencia y devuelve las filas afectadas (los CTE de UPDATE no caben en subconsultas)
create function public.__t_rows(q text) returns int language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Un objeto de storage por organización (insertados como superusuario)
insert into storage.objects (bucket_id, name, owner)
values ('payment_receipts', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000006-0000-0000-0000-00000000000a/x.png', null),
       ('payment_receipts', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/b1000001-0000-0000-0000-00000000000b/y.png', null);

-- ============ Usuario de la org A (owner) ============
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is((select count(*)::int from public.organizations), 1, 'owner A ve solo su organización');
select is((select count(*)::int from public.invoices), 8, 'owner A ve sus 8 facturas');
select is((select count(*)::int from public.debtors where org_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0,
  'owner A no ve deudores de B');
select is((select count(*)::int from storage.objects where bucket_id = 'payment_receipts'), 1,
  'owner A ve solo el comprobante de su org');
select is((select count(*)::int from public.exchange_rates where org_id is null), 1,
  'tasa global visible para autenticados');

select throws_ok(
  $$insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, due_date)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000001-0000-0000-0000-00000000000b', 'X-1', 10, current_date)$$,
  '23503', null, 'una factura de A no puede apuntar a un deudor de B (FK compuesta)');

select throws_ok(
  $$update public.invoices set public_token = 'otro' where id = 'a1000001-0000-0000-0000-00000000000a'$$,
  'P0001', 'public_token no se puede modificar', 'public_token es inmutable');

select throws_ok(
  $$insert into public.payment_reports (org_id, invoice_id, method, reference_number, amount_reported)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1000001-0000-0000-0000-00000000000a', 'zelle', 'ABC123', 10)$$,
  '42501', null, 'un usuario autenticado no crea reportes de pago (solo el portal vía service role)');

select is(
  public.__t_rows($q$update public.payment_reports set status = 'approved'
     where id = 'c1000001-0000-0000-0000-00000000000a'$q$),
  1, 'owner A aprueba un reporte de su org');

select lives_ok(
  $$insert into public.organizations (name) values ('Nueva Org SA')$$,
  'un usuario crea su organización');
select is(
  (select role from public.organization_members
   where org_id = (select id from public.organizations where name = 'Nueva Org SA')
     and user_id = '11111111-1111-1111-1111-111111111111'),
  'owner', 'el creador queda como owner');

select lives_ok(
  $$insert into public.organizations (name, created_by) values ('Suplantada SA', '33333333-3333-3333-3333-333333333333')$$,
  'intentar falsificar created_by no falla, pero se corrige');
select is(
  (select created_by from public.organizations where name = 'Suplantada SA'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'created_by siempre es el usuario autenticado');

-- ============ Viewer de la org A ============
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select is((select count(*)::int from public.invoices), 8, 'viewer A lee las facturas de su org');
select throws_ok(
  $$insert into public.debtors (org_id, name, whatsapp_phone)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Intruso', '+584120000000')$$,
  '42501', null, 'viewer no puede crear deudores');
select is(
  public.__t_rows($q$update public.invoices set status = 'paid'
     where org_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$q$),
  0, 'viewer no puede modificar facturas');

-- ============ Usuario de la org B ============
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

select is((select count(*)::int from public.invoices), 1, 'owner B ve solo su factura');
select is((select count(*)::int from public.dunning_rules), 0, 'owner B no ve reglas de A');
select is((select count(*)::int from public.payment_reports), 0, 'owner B no ve reportes de A');
select is((select count(*)::int from storage.objects where bucket_id = 'payment_receipts'), 1,
  'owner B ve solo su comprobante');
select is(
  public.__t_rows($q$update public.invoices set status = 'paid'
     where id = 'a1000001-0000-0000-0000-00000000000a'$q$),
  0, 'owner B no puede modificar facturas de A');
select throws_ok(
  $$insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, due_date)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000001-0000-0000-0000-00000000000a', 'HACK-1', 10, current_date)$$,
  '42501', null, 'owner B no puede insertar facturas en la org A');
select throws_ok(
  $$insert into public.organization_members (org_id, user_id, role)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'owner')$$,
  '42501', null, 'nadie puede auto-agregarse como miembro de otra org');

-- ============ Anónimo ============
reset role;
set local role anon;
select throws_ok($$select * from public.invoices$$, '42501', null, 'anon no tiene acceso a facturas');

select * from finish();
rollback;
