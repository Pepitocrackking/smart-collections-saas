-- Fase 2 / tarea 2.1: tablas base multi-tenant.
-- Toda fila de negocio lleva org_id; las FKs compuestas impiden mezclar organizaciones.

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  webhook_url text,                       -- adaptador opcional (n8n u otro) por webhook firmado
  webhook_secret text,                    -- HMAC-SHA256 (X-Signature)
  payment_methods_info jsonb not null default '{}'::jsonb, -- Zelle, Pago Móvil, transferencia
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('owner', 'admin', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.debtors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  tax_id text,
  email text,
  whatsapp_phone text not null check (char_length(trim(whatsapp_phone)) >= 7),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  debtor_id uuid not null,
  invoice_number text not null check (char_length(trim(invoice_number)) >= 1),
  amount_usd numeric(12, 2) not null check (amount_usd > 0),
  amount_paid_usd numeric(12, 2) not null default 0 check (amount_paid_usd >= 0),
  exchange_rate_bs numeric(12, 4) check (exchange_rate_bs is null or exchange_rate_bs > 0),
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'in_review', 'paid', 'overdue')),
  -- 64 hex = 244 bits aleatorios (gen_random_uuid usa CSPRNG)
  public_token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  reminders_sent_count int not null default 0 check (reminders_sent_count >= 0),
  last_reminder_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, invoice_number),
  foreign key (debtor_id, org_id) references public.debtors (id, org_id) on delete cascade
);

create table public.payment_reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  invoice_id uuid not null,
  method text not null check (method in ('pago_movil', 'zelle', 'transferencia', 'efectivo')),
  reference_number text not null check (char_length(trim(reference_number)) >= 3),
  amount_reported numeric(12, 2) not null check (amount_reported > 0),
  receipt_image_path text,
  status text not null default 'pending_approval'
    check (status in ('pending_approval', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  foreign key (invoice_id, org_id) references public.invoices (id, org_id) on delete cascade
);

create table public.dunning_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  days_offset int not null check (days_offset between -60 and 365), -- negativo = antes del vencimiento
  channel text not null check (channel in ('whatsapp', 'email')),
  template text not null,
  notify_manager boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, days_offset, channel)
);

create table public.message_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null,
  rule_id uuid,
  channel text not null check (channel in ('whatsapp', 'email')),
  provider text not null,
  recipient text not null,
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'simulated')),
  attempts int not null default 0 check (attempts >= 0),
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (invoice_id, org_id) references public.invoices (id, org_id) on delete cascade,
  foreign key (rule_id, org_id) references public.dunning_rules (id, org_id) on delete set null (rule_id)
);

-- org_id null = tasa global (BCV); con org_id = override manual de esa organización
create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  rate_date date not null,
  rate_bs numeric(12, 4) not null check (rate_bs > 0),
  source text not null check (source in ('bcv', 'manual')),
  created_at timestamptz not null default now()
);
