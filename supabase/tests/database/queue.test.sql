-- Cola de mensajes (Fase 7 / tarea 7.5). Ejecutar: pnpm db:test
begin;
select plan(15);

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$select public.enqueue_messages('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]'::jsonb)$$,
  '42501', null, 'un usuario no puede encolar');
select throws_ok($$select * from public.claim_queued_messages(10)$$, '42501', null, 'ni reservar mensajes');
reset role;

set local role service_role;
create temp table rules on commit drop as select id, days_offset from public.dunning_rules where channel = 'whatsapp';
grant select on rules to service_role;

-- Encola 2 mensajes (F-0002 y F-0003) con la regla de aviso de vencimiento
select is(public.enqueue_messages('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', jsonb_build_array(
  jsonb_build_object('invoice_id','a1000002-0000-0000-0000-00000000000a','rule_id',(select id from rules where days_offset = 0),
    'channel','whatsapp','provider','simulated','recipient','+584125550001','subject','S','body','Hola 1'),
  jsonb_build_object('invoice_id','a1000003-0000-0000-0000-00000000000a','rule_id',(select id from rules where days_offset = 0),
    'channel','whatsapp','provider','simulated','recipient','+584145550002','subject','S','body','Hola 2')
)), 2, 'encola 2 mensajes');

-- Idempotencia: el mismo (factura, regla) no se duplica
select is(public.enqueue_messages('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', jsonb_build_array(
  jsonb_build_object('invoice_id','a1000002-0000-0000-0000-00000000000a','rule_id',(select id from rules where days_offset = 0),
    'channel','whatsapp','provider','simulated','recipient','+584125550001','subject','S','body','Hola 1 otra vez')
)), 0, 'no duplica un (factura, regla) existente');
select is((select count(*)::int from public.message_logs), 2, 'quedan 2 filas');
select is((select status from public.message_logs where body = 'Hola 1'), 'queued', 'nacen en cola');

-- Reservar
select is((select count(*)::int from public.claim_queued_messages(1)), 1, 'respeta el límite del lote');
select is((select count(*)::int from public.claim_queued_messages(10)), 1, 'el segundo lote trae solo el pendiente');
select is((select count(*)::int from public.claim_queued_messages(10)), 0, 'lo reservado no se entrega otra vez (lease)');
select is((select min(attempts)::int from public.message_logs), 1, 'reservar cuenta como un intento');
select cmp_ok((select min(next_attempt_at) from public.message_logs), '>', now() + interval '4 minutes',
  'el lease adelanta next_attempt_at');

-- Un mensaje con reintento futuro no se entrega hasta su hora
update public.message_logs set next_attempt_at = now() - interval '1 second' where body = 'Hola 1';
update public.message_logs set next_attempt_at = now() + interval '1 hour' where body = 'Hola 2';
select is((select string_agg(body, ',') from public.claim_queued_messages(10)), 'Hola 1', 'solo los vencidos');

-- Entregado → la factura lleva la cuenta (y las alertas internas no cuentan)
update public.message_logs set status = 'sent', sent_at = now() where body = 'Hola 1';
select is((select reminders_sent_count from public.invoices where id = 'a1000002-0000-0000-0000-00000000000a'), 1,
  'reminders_sent_count sube al entregar');
select isnt((select last_reminder_at from public.invoices where id = 'a1000002-0000-0000-0000-00000000000a'), null,
  'last_reminder_at se actualiza');
update public.message_logs set is_manager_alert = true, status = 'queued' where body = 'Hola 2';
update public.message_logs set status = 'simulated' where body = 'Hola 2';
select is((select reminders_sent_count from public.invoices where id = 'a1000003-0000-0000-0000-00000000000a'), 0,
  'una alerta al gerente no cuenta como recordatorio');

select * from finish();
rollback;
