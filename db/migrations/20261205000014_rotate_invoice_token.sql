-- Fase 12 / tarea 12.3: rotar el enlace público de una factura.
-- El token viaja en la URL (`/pay/<token>`): si se filtra (reenviado, capturado en un chat) hay que poder
-- invalidarlo. Hasta ahora `public_token` era inmutable para todos; ahora solo cambia a través de
-- `rotate_invoice_token` (owner/admin de la organización) y la rotación queda en el historial.

alter table public.invoice_events drop constraint invoice_events_kind_check;
alter table public.invoice_events add constraint invoice_events_kind_check check (kind in (
  'invoice_created', 'status_changed', 'payment_reported', 'payment_approved', 'payment_rejected',
  'token_rotated'
));

-- Los roles de la app (anon/authenticated/service_role) siguen sin poder tocar el token con un UPDATE:
-- dentro de la función `security definer` `current_user` es el propietario, y ahí sí se permite.
create or replace function public.invoices_immutable_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.org_id is distinct from old.org_id then
    raise exception 'org_id no se puede modificar';
  end if;
  if new.public_token is distinct from old.public_token
     and current_user in ('anon', 'authenticated', 'service_role') then
    raise exception 'public_token no se puede modificar';
  end if;
  return new;
end;
$$;

create function public.rotate_invoice_token(p_invoice uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices%rowtype;
  v_token text;
begin
  select * into v_inv from public.invoices where id = p_invoice for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;
  if not public.has_org_role(v_inv.org_id, array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.invoices set public_token = v_token where id = p_invoice;
  -- no se guarda ningún token en el historial (ni el viejo ni el nuevo)
  perform public.log_invoice_event(v_inv.org_id, v_inv.id, 'token_rotated', '{}'::jsonb);
  return v_token;
end;
$$;

revoke all on function public.rotate_invoice_token(uuid) from public, anon;
grant execute on function public.rotate_invoice_token(uuid) to authenticated;
