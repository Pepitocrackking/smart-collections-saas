-- Fase 2 / tarea 2.2: índices, unicidad y triggers.

create index organization_members_user_idx on public.organization_members (user_id);
create index debtors_org_idx on public.debtors (org_id, name);
create unique index debtors_org_tax_id_uidx on public.debtors (org_id, tax_id) where tax_id is not null;
create index invoices_org_status_due_idx on public.invoices (org_id, status, due_date);
create index invoices_debtor_idx on public.invoices (debtor_id);
create index payment_reports_invoice_idx on public.payment_reports (invoice_id);
create index payment_reports_org_status_idx on public.payment_reports (org_id, status, created_at desc);
create index dunning_rules_org_active_idx on public.dunning_rules (org_id) where active;
-- una regla se envía una sola vez por factura (evita duplicados del cron)
create unique index message_logs_invoice_rule_uidx on public.message_logs (invoice_id, rule_id)
  where rule_id is not null;
create index message_logs_org_created_idx on public.message_logs (org_id, created_at desc);
create unique index exchange_rates_global_uidx on public.exchange_rates (rate_date) where org_id is null;
create unique index exchange_rates_org_uidx on public.exchange_rates (org_id, rate_date) where org_id is not null;

-- updated_at automático
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger debtors_updated_at before update on public.debtors
  for each row execute function public.set_updated_at();
create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();
create trigger dunning_rules_updated_at before update on public.dunning_rules
  for each row execute function public.set_updated_at();

-- org_id y public_token son inmutables (el enlace enviado al cliente no debe cambiar)
create function public.invoices_immutable_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.org_id is distinct from old.org_id then
    raise exception 'org_id no se puede modificar';
  end if;
  if new.public_token is distinct from old.public_token then
    raise exception 'public_token no se puede modificar';
  end if;
  return new;
end;
$$;

create trigger invoices_immutable before update on public.invoices
  for each row execute function public.invoices_immutable_fields();

-- Quien crea la organización queda como owner
create function public.add_creator_as_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null then
    insert into public.organization_members (org_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger organizations_add_owner after insert on public.organizations
  for each row execute function public.add_creator_as_owner();

-- created_by siempre es el usuario autenticado (no se puede falsificar)
create function public.organizations_set_creator() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger organizations_creator before insert on public.organizations
  for each row execute function public.organizations_set_creator();
