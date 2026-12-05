-- Revisión de seguridad (Fase 10 / tarea 10.4). Ejecutar: pnpm db:test
begin;
select plan(5);

-- Toda tabla de public tiene RLS activado
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'todas las tablas de public tienen RLS');

-- Toda función security definer fija search_path (evita secuestro por esquemas del usuario)
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0, 'toda función security definer fija search_path');

-- Las funciones de trigger no son ejecutables por roles de la API
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
             and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'las funciones de trigger no son ejecutables por anon/authenticated');

-- anon no ejecuta ninguna función de negocio
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
             and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon no puede ejecutar funciones de public');

-- Los triggers siguen disparándose (un usuario normal crea una factura y se registra el evento)
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, due_date)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000001-0000-0000-0000-00000000000a', 'SEC-1', 10, current_date + 5);
select is((select count(*)::int from public.invoice_events e join public.invoices i on i.id = e.invoice_id
           where i.invoice_number = 'SEC-1'), 1, 'el trigger de creación sigue registrando el evento');

select * from finish();
rollback;
