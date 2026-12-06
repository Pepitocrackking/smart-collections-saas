-- Fase 12 / tarea 12.4: segundo factor (TOTP) con el plugin `twoFactor` de Better Auth.
-- `auth.users.two_factor_enabled` marca quién lo tiene activo; `auth.two_factors` guarda el secreto TOTP
-- y los códigos de respaldo, ambos CIFRADOS por Better Auth con BETTER_AUTH_SECRET (ni la base ni un
-- volcado de ella bastan para generar códigos). Solo la conexión del propietario las toca.

alter table auth.users add column two_factor_enabled boolean not null default false;

create table auth.two_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  secret text not null,
  backup_codes text not null,
  -- false hasta que el usuario confirma un primer código (así no se activa a ciegas)
  verified boolean not null default true,
  failed_verification_count integer not null default 0,
  locked_until timestamptz
);
create index two_factors_user_idx on auth.two_factors (user_id);
create index two_factors_secret_idx on auth.two_factors (secret);

alter table auth.two_factors enable row level security;
revoke all on auth.two_factors from public, anon, authenticated, service_role;
