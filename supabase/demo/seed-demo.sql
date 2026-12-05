-- Datos de demostración realistas (Fase 9 / tarea 9.4). Se carga A PARTE del seed de pruebas con
-- `pnpm db:demo` (no forma parte de `db reset`, así los tests no dependen de estos datos).
-- Es re-ejecutable: borra y vuelve a crear la organización demo. Todo es determinista y relativo a
-- «hoy» (día de Caracas), así que siempre hay facturas por vencer, vencidas y con historial de pagos.
--
-- Usuario: presentacion@smartcollections.test · Contraseña: Demo1234!  (rol owner)

begin;

delete from public.organizations where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
delete from auth.users where id = '44444444-4444-4444-4444-444444444444';

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values (
  '00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated',
  'presentacion@smartcollections.test', extensions.crypt('Demo1234!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
values (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444',
  jsonb_build_object('sub', '44444444-4444-4444-4444-444444444444', 'email', 'presentacion@smartcollections.test', 'email_verified', true),
  'email', now(), now(), now());

insert into public.organizations (id, name, manager_email, manager_phone, payment_methods_info) values (
  'dddddddd-dddd-dddd-dddd-dddddddddddd', 'Ferretería Industrial El Ávila C.A.',
  'gerencia@elavila.example', '+584121110000',
  '{"zelle":{"email":"cobranzas@elavila.example","titular":"Ferretería Industrial El Ávila C.A."},
    "pago_movil":{"banco":"Banesco (0134)","telefono":"0412-1110000","cedula_rif":"J-40123456-7"},
    "transferencia":{"banco":"Mercantil","cuenta":"0105-0123-45-0123456789","titular":"Ferretería Industrial El Ávila C.A.","rif":"J-40123456-7"}}'
);
insert into public.organization_members (org_id, user_id, role)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', '44444444-4444-4444-4444-444444444444', 'owner');

insert into public.dunning_rules (org_id, name, days_offset, channel, template, notify_manager) values
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Recordatorio preventivo', -3, 'whatsapp',
   'Hola {{deudor}}, te recordamos que la factura {{factura}} por {{monto}} (Bs. {{monto_bs}}) vence el {{vencimiento}}. Paga aquí: {{link}}', false),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Aviso de vencimiento', 0, 'whatsapp',
   'Hola {{deudor}}, hoy vence tu factura {{factura}} por {{monto}}. Puedes pagar y reportar tu pago aquí: {{link}}', false),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Seguimiento firme', 3, 'email',
   'Estimado {{deudor}}, su factura {{factura}} por {{monto}} lleva {{dias_vencida}} días vencida. Regularice su pago aquí: {{link}}', false),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Alerta al gerente', 7, 'email',
   'La factura {{factura}} de {{deudor}} ({{monto}}) lleva {{dias_vencida}} días vencida.', true);

do $$
declare
  v_org   constant uuid := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  v_user  constant uuid := '44444444-4444-4444-4444-444444444444';
  v_today constant date := public.caracas_today();
  v_names text[] := array[
    'Abastos El Sol C.A.', 'Farmacia Santa Rosa', 'Ferretería La Unión', 'Restaurante Los Pinos',
    'Constructora Caroní', 'Taller Mecánico Hermanos Rojas', 'Panadería La Espiga', 'Clínica Dental Sonrisas',
    'Distribuidora Los Andes', 'Librería El Saber', 'Hotel Posada del Valle', 'Agropecuaria San José',
    'Electro Hogar Oriente', 'Lavandería Burbujas', 'Automercado La Cascada', 'Imprenta Gráfica Zulia',
    'Gimnasio Fuerza Total', 'Transportes Ruta Norte', 'Óptica Visión Clara', 'Inversiones Maracay 2020',
    'Cafetería El Aroma', 'Colegio Santa Teresa', 'Carnicería El Corral', 'Servicios Eléctricos Pérez'];
  v_prefix text[] := array['0412','0414','0424','0416','0426'];
  v_methods text[] := array['pago_movil','zelle','transferencia','efectivo'];
  i int; k int; n int := 0;
  v_debtor uuid; v_inv uuid; v_due date; v_over int; v_h int; v_amount numeric;
  v_outcome text; v_status text; v_paid numeric; v_paydate date; v_reviewed timestamptz;
  v_rate numeric; v_method text; v_cur text;
  d record;
begin
  -- Deudores (los 4 primeros sirven de «escaparate» para el simulador de hoy)
  for i in 1..24 loop
    insert into public.debtors (id, org_id, name, tax_id, email, whatsapp_phone, notes)
    values (
      ('d00000' || lpad(i::text, 2, '0') || '-0000-0000-0000-0000000000dd')::uuid, v_org, v_names[i],
      'J-' || (30000000 + i * 137531)::text || '-' || (i % 10)::text,
      case when i % 7 = 0 then null
           else lower(translate(split_part(v_names[i], ' ', 1), 'áéíóúÁÉÍÓÚñÑ', 'aeiouaeiounn')) || i || '@demo.example' end,
      '+58' || substr(v_prefix[1 + i % 5], 2) || lpad((2000000 + i * 48131)::text, 7, '0'),
      case when i % 6 = 0 then 'Cliente corporativo: pide factura por correo.' end
    );
  end loop;

  -- 4 facturas por deudor repartidas en ~4 meses. El resultado (pagada, abonada, en revisión,
  -- vencida) depende de la antigüedad: lo viejo casi siempre se cobró; lo reciente, no tanto.
  for i in 1..24 loop
    v_debtor := ('d00000' || lpad(i::text, 2, '0') || '-0000-0000-0000-0000000000dd')::uuid;
    for k in 0..3 loop
      n := n + 1;
      v_due := v_today - (k * 38) - ((i * 3) % 17) + 5;
      v_over := v_today - v_due;
      v_h := (i * 7 + k * 13) % 10;
      v_amount := 150 + ((i * 37 + k * 91) % 40) * 35 + ((i + k) % 4) * 0.5 * 10;
      v_outcome := case
        when v_over <= 0 then 'pending'
        when v_over > 60 then case when v_h < 8 then 'paid' else 'overdue' end
        when v_over > 30 then case when v_h < 6 then 'paid' when v_h < 7 then 'partial' else 'overdue' end
        else case when v_h < 3 then 'paid' when v_h < 4 then 'partial' when v_h < 5 then 'in_review' else 'overdue' end
      end;
      v_paid := case v_outcome when 'paid' then v_amount when 'partial' then round(v_amount * 0.5, 2) else 0 end;
      v_status := case v_outcome when 'paid' then 'paid' when 'in_review' then 'in_review'
                                 when 'pending' then 'pending' else 'overdue' end;
      v_inv := gen_random_uuid();

      insert into public.invoices (id, org_id, debtor_id, invoice_number, amount_usd, amount_paid_usd,
                                   exchange_rate_bs, due_date, status, created_at)
      values (v_inv, v_org, v_debtor, 'F-' || (1000 + n), v_amount, v_paid,
              round(48.5 - v_over * 0.04, 4), v_due, v_status, (v_due - 30)::timestamptz);

      if v_outcome in ('paid', 'partial') then
        -- pagó entre 2 y ~38 días después de vencer (nunca en el futuro)
        v_paydate := least(v_due + 2 + ((i * v_h + k) % 36), v_today - 1);
        v_reviewed := ((v_paydate + 1)::timestamp + time '10:00') at time zone 'America/Caracas';
        v_method := v_methods[1 + (i + k) % 4];
        v_cur := case when v_method in ('pago_movil', 'transferencia') then 'VES' else 'USD' end;
        v_rate := round(48.5 - (v_today - v_paydate) * 0.04, 4);
        insert into public.payment_reports (org_id, invoice_id, method, reference_number, amount_reported, status,
          reviewed_by, reviewed_at, created_at, currency, amount_original, rate_bs, amount_approved_usd)
        values (v_org, v_inv, v_method, 'REF-' || lpad((700000 + n)::text, 7, '0'), v_paid, 'approved',
          v_user, v_reviewed, v_reviewed - interval '20 hours', v_cur,
          case when v_cur = 'VES' then round(v_paid * v_rate, 2) else v_paid end,
          case when v_cur = 'VES' then v_rate end, v_paid);
      elsif v_outcome = 'in_review' then
        insert into public.payment_reports (org_id, invoice_id, method, reference_number, amount_reported, status, created_at)
        values (v_org, v_inv, v_methods[1 + (i + k) % 4], 'REF-' || lpad((700000 + n)::text, 7, '0'), v_amount,
                'pending_approval', now() - ((i % 5) || ' hours')::interval);
      end if;
    end loop;
  end loop;

  -- Escaparate para el simulador: facturas que HOY disparan cada regla (sin recordatorios previos)
  insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, exchange_rate_bs, due_date, status, created_at)
  values
    (v_org, 'd0000001-0000-0000-0000-0000000000dd', 'F-2001', 1480.00, 48.5, v_today + 3, 'pending', (v_today - 27)::timestamptz),
    (v_org, 'd0000002-0000-0000-0000-0000000000dd',  'F-2002',  625.50, 48.5, v_today,     'pending', (v_today - 30)::timestamptz),
    (v_org, 'd0000003-0000-0000-0000-0000000000dd',  'F-2003',  890.00, 48.5, v_today - 3, 'overdue', (v_today - 33)::timestamptz),
    (v_org, 'd0000004-0000-0000-0000-0000000000dd',  'F-2004', 2350.75, 48.5, v_today - 7, 'overdue', (v_today - 37)::timestamptz);

  -- Facturas por vencer en las próximas ~8 semanas (alimentan la proyección de flujo de caja)
  insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, exchange_rate_bs, due_date, status, created_at)
  select v_org, ('d00000' || lpad((((j * 5) % 24) + 1)::text, 2, '0') || '-0000-0000-0000-0000000000dd')::uuid,
         'F-' || (3000 + j), 300 + ((j * 173) % 1800), 48.5, v_today + 7 + j * 3, 'pending', (v_today + 7 + j * 3 - 30)::timestamptz
  from generate_series(1, 16) as j;

  -- Historial de recordatorios ya enviados (solo a facturas con más de 12 días vencidas, para que la
  -- ejecución de hoy no los repita y las recientes sí aparezcan en el simulador).
  for d in
    select i.id as invoice_id, i.invoice_number, i.amount_usd, i.due_date, i.status, i.amount_paid_usd,
           b.name as debtor_name, b.email, b.whatsapp_phone,
           (select max(pr.reviewed_at)::date from public.payment_reports pr
             where pr.invoice_id = i.id and pr.status = 'approved') as last_paid
    from public.invoices i join public.debtors b on b.id = i.debtor_id
    where i.org_id = v_org and v_today - i.due_date > 12
  loop
    insert into public.message_logs (org_id, invoice_id, rule_id, channel, provider, recipient, subject, body,
                                     status, attempts, sent_at, created_at, is_manager_alert)
    select v_org, d.invoice_id, r.id, r.channel, 'simulated',
           case when r.notify_manager then 'gerencia@elavila.example'
                when r.channel = 'whatsapp' then d.whatsapp_phone else d.email end,
           'Factura ' || d.invoice_number,
           case when r.notify_manager
                  then 'La factura ' || d.invoice_number || ' de ' || d.debtor_name || ' lleva ' || r.days_offset || ' días vencida.'
                  else 'Hola ' || d.debtor_name || ', recordatorio de la factura ' || d.invoice_number || ' por $' || d.amount_usd || '.' end,
           'simulated', 1,
           ((d.due_date + r.days_offset)::timestamp + time '09:00') at time zone 'America/Caracas',
           ((d.due_date + r.days_offset)::timestamp + time '09:00') at time zone 'America/Caracas',
           r.notify_manager
    from public.dunning_rules r
    where r.org_id = v_org
      and d.due_date + r.days_offset <= v_today - 1
      and (d.last_paid is null or d.due_date + r.days_offset <= d.last_paid)
      and (r.notify_manager or (r.channel = 'whatsapp' and d.whatsapp_phone is not null)
           or (r.channel = 'email' and d.email is not null));
  end loop;

  update public.invoices i
  set reminders_sent_count = c.n, last_reminder_at = c.last_at
  from (select invoice_id, count(*) filter (where not is_manager_alert)::int as n, max(sent_at) as last_at
        from public.message_logs where org_id = v_org group by invoice_id) c
  where i.id = c.invoice_id;
end;
$$;

commit;
