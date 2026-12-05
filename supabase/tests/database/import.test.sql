-- Importación masiva transaccional (Fase 4 / tarea 4.4). Ejecutar: pnpm db:test
begin;
select plan(14);

-- ============ Solo service role puede ejecutarla ============
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok(
  $$select public.import_invoices('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]'::jsonb)$$,
  '42501', null, 'un usuario autenticado no puede llamar import_invoices (ni siquiera de su org)');

set local role anon;
select throws_ok(
  $$select public.import_invoices('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]'::jsonb)$$,
  '42501', null, 'anon no puede llamar import_invoices');

reset role;
set local role service_role;

-- ============ Importación de un lote ============
create temp table result on commit drop as
select public.import_invoices(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[
    {"debtor_name":"Cliente Nuevo C.A.","whatsapp_phone":"+584125550199","tax_id":"J-55555555-5","email":"n@x.test","invoice_number":"IMP-1","amount_usd":100.5,"due_date":"2027-01-31"},
    {"debtor_name":"Cliente Nuevo C.A.","whatsapp_phone":"+584125550199","tax_id":"J-55555555-5","invoice_number":"IMP-2","amount_usd":20,"due_date":"2027-02-28"},
    {"debtor_name":"Otro Sin Rif","whatsapp_phone":"+584245550188","invoice_number":"IMP-3","amount_usd":5,"due_date":"2027-03-01"},
    {"debtor_name":"Otro Sin Rif","whatsapp_phone":"+584245550188","invoice_number":"F-0001","amount_usd":1,"due_date":"2027-03-01"}
  ]'::jsonb
) as r;

select is((select r->>'invoices_created' from result), '3', 'crea 3 facturas');
select is((select r->>'invoices_skipped' from result), '1', 'omite la que ya existía (F-0001 del seed)');
select is((select r->>'debtors_created' from result), '2', 'crea 2 deudores (uno reutilizado dentro del lote)');
select is((select count(*)::int from public.invoices
  where org_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and invoice_number in ('IMP-1', 'IMP-2', 'IMP-3')), 3,
  'las facturas quedan en la organización indicada');
select is((select count(distinct debtor_id)::int from public.invoices where invoice_number in ('IMP-1', 'IMP-2')), 1,
  'dos facturas del mismo RIF comparten deudor');
select is((select status from public.invoices where invoice_number = 'IMP-1'), 'pending', 'estado inicial pendiente');
select is((select length(public_token) from public.invoices where invoice_number = 'IMP-1'), 64, 'token público generado');

-- ============ Reutiliza deudores existentes (por nombre + teléfono) y no duplica ============
create temp table result2 on commit drop as
select public.import_invoices(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"debtor_name":"  otro sin rif ","whatsapp_phone":"+584245550188","tax_id":"V-1","invoice_number":"IMP-4","amount_usd":9,"due_date":"2027-04-01"}]'::jsonb
) as r;
select is((select r->>'debtors_reused' from result2), '1', 'reutiliza el deudor existente (nombre sin distinguir mayúsculas)');
select is((select tax_id from public.debtors where whatsapp_phone = '+584245550188'), 'V-1',
  'completa el RIF faltante del deudor reutilizado');

-- ============ Atomicidad: una fila inválida revierte todo el lote ============
select throws_ok(
  $$select public.import_invoices('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"debtor_name":"Atomico","whatsapp_phone":"+584125550177","invoice_number":"ATM-1","amount_usd":5,"due_date":"2027-01-01"},
      {"debtor_name":"Atomico","whatsapp_phone":"+584125550177","invoice_number":"ATM-2","amount_usd":-5,"due_date":"2027-01-01"}]'::jsonb)$$,
  '23514', null, 'un monto inválido hace fallar el lote');

select is((select count(*)::int from public.invoices where invoice_number in ('ATM-1', 'ATM-2')), 0,
  'no queda ninguna fila del lote fallido');
select is((select count(*)::int from public.debtors where name = 'Atomico'), 0, 'ni el deudor del lote fallido');

select * from finish();
rollback;
