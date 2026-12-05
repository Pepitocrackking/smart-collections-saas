-- Fase 2 / tarea 2.4: bucket privado de comprobantes.
-- Ruta: {org_id}/{invoice_id}/{archivo}. Sube el API con service role; el equipo lee por URL firmada.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment_receipts', 'payment_receipts', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function public.try_uuid(p_text text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p_text::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

create policy payment_receipts_select on storage.objects for select to authenticated
  using (
    bucket_id = 'payment_receipts'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
  );
