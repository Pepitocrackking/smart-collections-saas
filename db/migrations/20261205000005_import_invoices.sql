-- Fase 4 / tarea 4.4: importación masiva transaccional.
-- Una sola llamada = una transacción: o entra todo el lote o no entra nada.
-- Solo la ejecuta el API con service role; la organización la fija el servidor, nunca el cliente.

create function public.import_invoices(p_org uuid, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_tax text;
  v_debtor uuid;
  v_found boolean;
  v_inserted int;
  v_created uuid[] := '{}';
  v_reused uuid[] := '{}';
  v_invoices int := 0;
  v_skipped int := 0;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows debe ser un arreglo JSON' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 5000 then
    raise exception 'Máximo 5000 filas por importación' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    -- una factura que ya existe se omite (no se sobrescribe ni crea deudores huérfanos)
    if exists (
      select 1 from public.invoices i
      where i.org_id = p_org and i.invoice_number = btrim(r->>'invoice_number')
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_tax := nullif(btrim(r->>'tax_id'), '');
    v_debtor := null;

    -- 1) mismo RIF/cédula; 2) mismo nombre + teléfono
    if v_tax is not null then
      select d.id into v_debtor from public.debtors d where d.org_id = p_org and d.tax_id = v_tax;
    end if;
    if v_debtor is null then
      select d.id into v_debtor
      from public.debtors d
      where d.org_id = p_org
        and lower(btrim(d.name)) = lower(btrim(r->>'debtor_name'))
        and d.whatsapp_phone = r->>'whatsapp_phone'
      order by d.created_at
      limit 1;
      if v_debtor is not null and v_tax is not null then
        update public.debtors set tax_id = v_tax where id = v_debtor and tax_id is null;
      end if;
    end if;
    v_found := v_debtor is not null;

    if not v_found then
      insert into public.debtors (org_id, name, tax_id, email, whatsapp_phone, notes)
      values (
        p_org,
        btrim(r->>'debtor_name'),
        v_tax,
        nullif(btrim(r->>'email'), ''),
        r->>'whatsapp_phone',
        nullif(btrim(r->>'notes'), '')
      )
      returning id into v_debtor;
      v_created := v_created || v_debtor;
    elsif not (v_debtor = any (v_created)) and not (v_debtor = any (v_reused)) then
      v_reused := v_reused || v_debtor;
    end if;

    insert into public.invoices (org_id, debtor_id, invoice_number, amount_usd, due_date)
    values (
      p_org,
      v_debtor,
      btrim(r->>'invoice_number'),
      (r->>'amount_usd')::numeric,
      (r->>'due_date')::date
    )
    on conflict (org_id, invoice_number) do nothing;
    get diagnostics v_inserted = row_count;
    v_invoices := v_invoices + v_inserted;
    v_skipped := v_skipped + (1 - v_inserted);
  end loop;

  return jsonb_build_object(
    'invoices_created', v_invoices,
    'invoices_skipped', v_skipped,
    'debtors_created', coalesce(array_length(v_created, 1), 0),
    'debtors_reused', coalesce(array_length(v_reused, 1), 0)
  );
end;
$$;

revoke all on function public.import_invoices(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_invoices(uuid, jsonb) to service_role;
