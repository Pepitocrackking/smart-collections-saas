-- Fase 7 / tarea 7.7: el secreto HMAC del webhook solo lo ven owner/admin.
-- `organizations_select` deja leer la fila a cualquier miembro (incluido `viewer`), así que el
-- secreto se protege a nivel de columna y se entrega mediante funciones que comprueban el rol.

revoke select on public.organizations from authenticated;
grant select (id, name, webhook_url, payment_methods_info, manager_email, manager_phone,
              created_by, created_at, updated_at)
  on public.organizations to authenticated;

-- Secreto actual (null si no hay). Solo owner/admin de la organización.
create function public.get_webhook_secret(p_org uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_org_role(p_org, array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return (select webhook_secret from public.organizations where id = p_org);
end;
$$;

-- Crea el secreto si no existe (o lo regenera) y lo devuelve. 64 hex = 244 bits aleatorios.
create function public.ensure_webhook_secret(p_org uuid, p_regenerate boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_secret text;
begin
  if not public.has_org_role(p_org, array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select webhook_secret into v_secret from public.organizations where id = p_org for update;
  if v_secret is null or p_regenerate then
    v_secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    update public.organizations set webhook_secret = v_secret where id = p_org;
  end if;
  return v_secret;
end;
$$;

revoke all on function public.get_webhook_secret(uuid), public.ensure_webhook_secret(uuid, boolean) from public, anon;
grant execute on function public.get_webhook_secret(uuid), public.ensure_webhook_secret(uuid, boolean) to authenticated;
