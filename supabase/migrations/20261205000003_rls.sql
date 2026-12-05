-- Fase 2 / tarea 2.3: RLS por organización.
-- El portal público NO usa RLS abierta: el API accede con service role (ver DECISIONS.md).

create function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = (select auth.uid())
  );
$$;

create function public.has_org_role(p_org uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role = any (p_roles)
  );
$$;

revoke all on function public.is_org_member(uuid) from public, anon;
revoke all on function public.has_org_role(uuid, text[]) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;

-- anon no toca nada de negocio
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.debtors enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_reports enable row level security;
alter table public.dunning_rules enable row level security;
alter table public.message_logs enable row level security;
alter table public.exchange_rates enable row level security;

-- organizations
create policy organizations_select on public.organizations for select to authenticated
  using (public.is_org_member(id) or created_by = (select auth.uid()));
create policy organizations_insert on public.organizations for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy organizations_update on public.organizations for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));
create policy organizations_delete on public.organizations for delete to authenticated
  using (public.has_org_role(id, array['owner']));

-- organization_members: cada miembro ve a su equipo; solo el owner administra
create policy members_select on public.organization_members for select to authenticated
  using (public.is_org_member(org_id));
create policy members_insert on public.organization_members for insert to authenticated
  with check (public.has_org_role(org_id, array['owner']));
create policy members_update on public.organization_members for update to authenticated
  using (public.has_org_role(org_id, array['owner']))
  with check (public.has_org_role(org_id, array['owner']));
create policy members_delete on public.organization_members for delete to authenticated
  using (public.has_org_role(org_id, array['owner']));

-- debtors / invoices / dunning_rules: lectura para miembros, escritura owner/admin
create policy debtors_select on public.debtors for select to authenticated
  using (public.is_org_member(org_id));
create policy debtors_write on public.debtors for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

create policy invoices_select on public.invoices for select to authenticated
  using (public.is_org_member(org_id));
create policy invoices_write on public.invoices for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

create policy dunning_rules_select on public.dunning_rules for select to authenticated
  using (public.is_org_member(org_id));
create policy dunning_rules_write on public.dunning_rules for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

-- payment_reports: se crean desde el portal (service role); el equipo aprueba/rechaza
create policy payment_reports_select on public.payment_reports for select to authenticated
  using (public.is_org_member(org_id));
create policy payment_reports_review on public.payment_reports for update to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

-- message_logs: solo lectura (los escribe el motor con service role)
create policy message_logs_select on public.message_logs for select to authenticated
  using (public.is_org_member(org_id));

-- exchange_rates: tasa global visible para todos los autenticados; override manual por org
create policy exchange_rates_select on public.exchange_rates for select to authenticated
  using (org_id is null or public.is_org_member(org_id));
create policy exchange_rates_write on public.exchange_rates for all to authenticated
  using (org_id is not null and public.has_org_role(org_id, array['owner', 'admin']))
  with check (org_id is not null and source = 'manual'
    and public.has_org_role(org_id, array['owner', 'admin']));

-- Realtime: el panel escucha nuevos reportes de pago y cambios de facturas
alter publication supabase_realtime add table public.payment_reports, public.invoices;
