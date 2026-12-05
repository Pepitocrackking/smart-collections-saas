-- Plataforma (Fase 11 / tarea 11.1): lo que Supabase daba «gratis» y ahora ponemos nosotros.
-- Funciona en cualquier Postgres 15+ (Docker local, Neon…) con un rol propietario normal
-- (en Neon, `neondb_owner`: CREATEROLE + BYPASSRLS, sin ser superusuario).
--
--   · roles anon / authenticated / service_role (los de las políticas RLS)
--   · auth.users / sessions / accounts / verifications (tablas de Better Auth) y auth.uid()/jwt()/role()
--   · privilegios por defecto sobre `public`, como los que ponía Supabase
--
-- La capa de datos fija el rol y las claims por transacción:
--   set local role authenticated; select set_config('request.jwt.claims', '{"sub":"<uuid>"}', true);

-- ============ Roles ============
do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select from pg_roles where rolname = 'service_role') then
    begin
      create role service_role nologin noinherit bypassrls;
    exception when insufficient_privilege then
      -- hosts donde el propietario no puede crear roles con BYPASSRLS: el API usa la conexión del
      -- propietario (que ya salta RLS), así que este rol solo hace falta para los tests
      create role service_role nologin noinherit;
      raise notice 'service_role creado SIN bypassrls (el propietario no puede otorgarlo)';
    end;
  end if;
end
$$;

-- El propietario debe poder hacer `set local role …` (PG16+ no lo concede solo al crear el rol)
do $$
begin
  begin
    execute format('grant anon, authenticated, service_role to %I with set true', current_user);
  exception when others then
    begin
      execute format('grant anon, authenticated, service_role to %I', current_user);
    exception when others then
      null; -- superusuario u host que ya lo concede
    end;
  end;
end
$$;

-- ============ Esquema auth ============
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Usuarios (modelo de Better Auth; ids uuid para conservar las FKs del esquema)
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sessions_user_idx on auth.sessions (user_id);

create table auth.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  password text,                      -- hash scrypt para provider_id = 'credential'
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index accounts_user_idx on auth.accounts (user_id);

create table auth.verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Las tablas de auth NO son accesibles por los roles de la app: solo las toca Better Auth con la
-- conexión del propietario (y los triggers/funciones security definer).
revoke all on all tables in schema auth from public, anon, authenticated, service_role;

-- ============ auth.uid() / auth.jwt() / auth.role() (leen las claims de la transacción) ============
create function auth.jwt() returns jsonb
  language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

create function auth.uid() returns uuid
  language sql stable
as $$
  select nullif(
    coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), auth.jwt() ->> 'sub'),
    ''
  )::uuid
$$;

create function auth.role() returns text
  language sql stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), auth.jwt() ->> 'role')
$$;

grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

-- ============ Privilegios por defecto en public (lo que Supabase concede a sus roles) ============
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
