-- Datos de prueba (Fase 2 / tarea 2.5; Postgres plano desde la Fase 11). Contraseña de todos los usuarios: Demo1234!
-- Org A "Distribuidora Andina": owner + viewer. Org B "Agencia Delta": owner (para probar aislamiento).

-- Usuarios (Better Auth): el hash es scrypt de «Demo1234!» (formato salt:clave de better-auth)
insert into auth.users (id, name, email, email_verified) values
  ('11111111-1111-1111-1111-111111111111', 'Demo Owner', 'demo@smartcollections.test', true),
  ('22222222-2222-2222-2222-222222222222', 'Demo Viewer', 'viewer@smartcollections.test', true),
  ('33333333-3333-3333-3333-333333333333', 'Otro Owner', 'otro@smartcollections.test', true);

insert into auth.accounts (user_id, account_id, provider_id, password)
select u.id, u.id::text, 'credential', '4ae700823a8d91d99ff20989f4decbba:cb3eddaf9451b22377bbe8ab76199310ea9f430ce1a9c4a77735e269bbed70cb82c28b180d34746f8e62f28d352f5e88683b5746b59924c37db5e9d889945803'
from auth.users u
where u.id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
               '33333333-3333-3333-3333-333333333333');

-- created_by lo fija el trigger con auth.uid() (null en el seed), así que se inserta el miembro a mano
insert into public.organizations (id, name, payment_methods_info) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Distribuidora Andina',
   '{"zelle":{"email":"pagos@andina.example","titular":"Distribuidora Andina C.A."},
     "pago_movil":{"banco":"Banesco (0134)","telefono":"0412-5550101","cedula_rif":"J-12345678-9"},
     "transferencia":{"banco":"Mercantil","cuenta":"0105-0000-00-0000000000","titular":"Distribuidora Andina C.A.","rif":"J-12345678-9"}}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Agencia Delta',
   '{"zelle":{"email":"cobros@delta.example","titular":"Agencia Delta"}}');

insert into public.organization_members (org_id, user_id, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'viewer'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'owner');

insert into public.debtors (id, org_id, name, tax_id, email, whatsapp_phone) values
  ('d0000001-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Abastos El Sol C.A.', 'J-30123456-7', 'compras@elsol.example', '+584125550001'),
  ('d0000002-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Farmacia Santa Rosa', 'J-29876543-1', 'admin@santarosa.example', '+584145550002'),
  ('d0000003-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ferretería La Unión', 'J-31234567-0', null, '+584245550003'),
  ('d0000004-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Restaurante Los Pinos', 'J-28765432-5', 'gerencia@lospinos.example', '+584165550004'),
  ('d0000001-0000-0000-0000-00000000000b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Estudio Norte', 'J-40111222-3', 'hola@norte.example', '+584125550101');

insert into public.invoices (id, org_id, debtor_id, invoice_number, amount_usd, exchange_rate_bs, due_date, status, amount_paid_usd) values
  ('a1000001-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000001-0000-0000-0000-00000000000a', 'F-0001', 1250.00, 48.5000, current_date + 3,  'pending',   0),
  ('a1000002-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000001-0000-0000-0000-00000000000a', 'F-0002',  480.00, 48.5000, current_date - 5,  'overdue',   0),
  ('a1000003-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000002-0000-0000-0000-00000000000a', 'F-0003',  920.50, 48.5000, current_date - 20, 'overdue',   0),
  ('a1000004-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000002-0000-0000-0000-00000000000a', 'F-0004',  310.00, 48.5000, current_date + 12, 'pending',   0),
  ('a1000005-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000003-0000-0000-0000-00000000000a', 'F-0005', 2100.00, 48.5000, current_date - 45, 'overdue',   0),
  ('a1000006-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000003-0000-0000-0000-00000000000a', 'F-0006',  150.00, 48.5000, current_date - 2,  'in_review', 0),
  ('a1000007-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000004-0000-0000-0000-00000000000a', 'F-0007',  760.00, 48.5000, current_date - 70, 'overdue',   0),
  ('a1000008-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000004-0000-0000-0000-00000000000a', 'F-0008',  540.00, 48.5000, current_date - 15, 'paid',    540.00),
  ('b1000001-0000-0000-0000-00000000000b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'd0000001-0000-0000-0000-00000000000b', 'F-0001',  300.00, 48.5000, current_date + 5,  'pending',   0);

insert into public.payment_reports (id, org_id, invoice_id, method, reference_number, amount_reported, status) values
  ('c1000001-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1000006-0000-0000-0000-00000000000a', 'pago_movil', '00123456', 150.00, 'pending_approval');

insert into public.dunning_rules (org_id, name, days_offset, channel, template, notify_manager) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Recordatorio preventivo', -3, 'whatsapp',
   'Hola {{deudor}}, te recordamos que la factura {{factura}} por {{monto}} vence el {{vencimiento}}. Paga aquí: {{link}}', false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aviso de vencimiento', 0, 'whatsapp',
   'Hola {{deudor}}, hoy vence tu factura {{factura}} por {{monto}}. Puedes pagar y reportar tu pago aquí: {{link}}', false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Seguimiento firme', 3, 'email',
   'Estimado {{deudor}}, su factura {{factura}} por {{monto}} lleva {{dias_vencida}} días vencida. Regularice su pago aquí: {{link}}', false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alerta al gerente', 7, 'email',
   'La factura {{factura}} de {{deudor}} ({{monto}}) lleva {{dias_vencida}} días vencida.', true);

-- la app usa la fecha de Caracas (UTC-4): con current_date, después de las 20:00 allí el seed quedaría con la tasa de "mañana"
insert into public.exchange_rates (org_id, rate_date, rate_bs, source) values
  (null, public.caracas_today(), 48.5000, 'bcv');
