-- Fase 12 / tarea 12.2: límite de intentos de login, registro y recuperación de contraseña.
-- Better Auth limita solo las peticiones HTTP a /api/auth/*; las Server Actions de la web llaman a su
-- API directamente y no pasan por ahí, así que el límite se lleva aquí, en una tabla compartida entre
-- instancias (funciona igual en serverless y con varias réplicas). Solo la conexión del propietario
-- (la web) la usa: los roles de la app no tienen acceso.

create table auth.rate_limits (
  key text primary key,
  count integer not null,
  window_start timestamptz not null default now()
);
create index rate_limits_window_idx on auth.rate_limits (window_start);
alter table auth.rate_limits enable row level security;
revoke all on auth.rate_limits from public, anon, authenticated, service_role;

-- Cuenta un intento en la ventana fija de `p_window_sec` segundos y devuelve el total y los segundos
-- que faltan para que la ventana se reinicie. Atómica (un solo upsert): dos peticiones simultáneas
-- nunca leen el mismo contador.
create function auth.rate_limit_hit(p_key text, p_window_sec integer)
returns table (hits integer, reset_in_sec integer)
language sql
volatile
set search_path = pg_catalog, auth
as $$
  insert into auth.rate_limits as r (key, count, window_start)
  values (p_key, 1, now())
  on conflict (key) do update
    set count = case
          when r.window_start + make_interval(secs => p_window_sec) <= now() then 1
          else r.count + 1
        end,
        window_start = case
          when r.window_start + make_interval(secs => p_window_sec) <= now() then now()
          else r.window_start
        end
  returning
    r.count,
    greatest(1, ceil(extract(epoch from (r.window_start + make_interval(secs => p_window_sec) - now())))::integer);
$$;

-- Olvida el contador de una clave (p. ej. tras un login correcto) y limpia filas viejas.
create function auth.rate_limit_reset(p_key text) returns void
language sql
volatile
set search_path = pg_catalog, auth
as $$
  delete from auth.rate_limits where key = p_key;
$$;

create function auth.rate_limit_prune(p_older_than_sec integer default 86400) returns integer
language sql
volatile
set search_path = pg_catalog, auth
as $$
  with d as (
    delete from auth.rate_limits
    where window_start < now() - make_interval(secs => p_older_than_sec)
    returning 1
  )
  select count(*)::integer from d;
$$;

revoke all on function auth.rate_limit_hit(text, integer) from public, anon, authenticated, service_role;
revoke all on function auth.rate_limit_reset(text) from public, anon, authenticated, service_role;
revoke all on function auth.rate_limit_prune(integer) from public, anon, authenticated, service_role;
