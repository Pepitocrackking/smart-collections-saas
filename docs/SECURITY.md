# Seguridad — revisión (v1.0, actualizada en la v2.0 con Neon)

Resultado de la revisión de la Fase 10 (2026-12-05), actualizada tras la migración a Neon (Fase 11). Las secciones marcadas con **(v2)** cambian respecto de la v1.0 con Supabase. Cada punto indica **qué se comprobó**, **qué se corrigió** y **dónde está el test** que lo vigila.

## Modelo de amenazas en una página

| Superficie                      | Quién llega                        | Qué lo protege                                                                                                                                                                                       |
| ------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel (`/dashboard`)            | Usuarios con sesión                | Better Auth (cookie firmada + `auth.sessions`); RLS por organización; roles `owner/admin/viewer`                                                                                                     |
| Portal público (`/pay/[token]`) | Cualquiera con el enlace           | Token de 64 hex (244 bits), solo lectura de lo necesario, rate limiting por IP y token, honeypot                                                                                                     |
| API (`apps/api`)                | La web (sesión) y el scheduler     | `AuthGuard` (token de sesión validado contra `auth.sessions`) o `X-Cron-Secret` en tiempo constante; la org nunca viene del cliente                                                                  |
| Base de datos (Neon)            | Solo web y API, por `DATABASE_URL` | RLS en todas las tablas (`withUser` fija `role authenticated` + claims por transacción); funciones `security definer` con `search_path` fijo y `EXECUTE` mínimo; no hay API REST expuesta de la base |
| Mensajería saliente             | Webhooks de la org                 | Firma HMAC-SHA256, bloqueo SSRF (localhost/redes privadas), sin redirecciones                                                                                                                        |

## Lo revisado

### Secretos

- `git grep` de claves (JWT, `sk_live`, `re_…`, llaves privadas) sobre todo el repo: **nada**. Solo hay variables vacías o de ejemplo en `.env.example`.
- `.env`, `.env.*` y `apps/*/.env*` están en `.gitignore`; `pnpm setup:env` los genera localmente.
- **(v2)** No hay claves de base de datos en el navegador: `DATABASE_URL` (rol propietario de Neon), `BETTER_AUTH_SECRET` y las claves S3/R2 son solo de servidor (ninguna lleva prefijo `NEXT_PUBLIC_`). Con Supabase la `anon key` era pública; ahora no existe una puerta de entrada a la base más que web y API.
- `webhook_secret` de cada organización: fuera del `grant select` de `authenticated` (privilegio por columna); solo se lee con `get_webhook_secret`/`ensure_webhook_secret` (owner/admin). Test: `db/tests/webhook_secret.test.sql`.

### Aislamiento entre organizaciones (RLS)

- **Todas** las tablas de `public` tienen RLS (test `security.test.sql`).
- FKs compuestas `(id, org_id)` hacen imposible mezclar organizaciones aunque falle una política.
- Escritura solo `owner/admin`; `viewer` solo lee. El portal y las colas escriben únicamente con la conexión del propietario desde el API. `anon` no ve ninguna tabla.
- **(v2)** La conexión del propietario (`neondb_owner`) se salta RLS: solo se usa en código de servidor que no depende de un identificador del cliente sin validar (portal por token, cron, importación ya autorizada). Todo lo que hace un usuario en el panel pasa por `withUser`, que valida que el id sea un uuid y revierte la transacción si algo falla (test `packages/db/src/db.spec.ts`: el rol no se filtra entre conexiones del pool).
- Las funciones del dashboard son `security invoker`: usan los permisos del usuario, así que RLS filtra aunque pase el `p_org` de otra organización (test en `dashboard.test.sql`: 0 filas).
- Tests: `rls.test.sql`, `dashboard.test.sql`, `security.test.sql` y e2e `isolation.spec.ts`.

### Autenticación (Fase 12)

- **Límite de intentos** en login, registro, «olvidé mi contraseña» y restablecimiento, guardado en Postgres (`auth.rate_limits`, función atómica `auth.rate_limit_hit`): sirve igual en serverless y con varias réplicas. Login: 30/10 min por IP y 8/10 min por correo (con el límite superado ni la contraseña correcta entra; un login correcto reinicia el del correo). Olvidé contraseña: 3 correos/10 min por dirección. Tests: `packages/db` (atomicidad), `packages/shared` (reglas) y `e2e/rate-limit.spec.ts`.
- **Por qué propio y no el de Better Auth**: las Server Actions llaman a `auth.api.*` directamente y esa vía no pasa por su limitador (que solo ve peticiones HTTP a `/api/auth/*`).
- **IP real**: solo con `WEB_TRUST_PROXY=true` (Vercel, Railway, nginx…) se toma la última IP de `X-Forwarded-For`, la que añade tu proxy, y se activan los límites por IP (login 30/10 min, registro 10/h, recuperación y reinicio 10/10 min). **Sin proxy de confianza no se limita por IP**: la cabecera la puede inventar cualquiera y todas las peticiones llegan «de la misma IP», así que un cubo compartido dejaría que un atacante bloqueara el login de todos con 30 intentos (lo vigila un e2e); quedan los límites por correo, que son por cuenta. Si expones la web directamente a Internet, ponla detrás de un proxy.
- **Verificación en dos pasos (TOTP)**, opcional para cualquiera y recomendada a los `owner` (aviso en `/dashboard/seguridad`). El secreto y los 10 códigos de respaldo se guardan **cifrados** con `BETTER_AUTH_SECRET` en `auth.two_factors` (inaccesible para los roles de la app); cada código de respaldo sirve una vez. Con 2FA activo, la contraseña correcta no crea sesión: deja un desafío de 10 min; 5 fallos matan el desafío y 10 fallos seguidos bloquean la verificación de esa cuenta 15 min. Desactivarlo o generar códigos nuevos exige la contraseña. Tests: `e2e/two-factor.spec.ts`.
- **Recuperación de contraseña**: enlace de un solo uso que vence en 1 h; al cambiarla se cierran las demás sesiones; la respuesta es idéntica exista o no el correo.
- **Verificación de correo**: se envía al registrarse; solo es obligatoria con `REQUIRE_EMAIL_VERIFICATION=true`.

### Funciones de base de datos

- Toda función `security definer` fija `search_path` (test `security.test.sql`).
- **Corregido** (migración `20261205000012`): las funciones de trigger y `try_uuid` eran ejecutables por `anon`/`authenticated` por el `EXECUTE` por defecto de `PUBLIC`. No se podían invocar directamente (Postgres lo impide para triggers) pero se exponían como RPC. Ahora se revocan y un test comprueba que los triggers siguen disparándose.
- `anon` no puede ejecutar ninguna función de negocio (test).

### API

- Rutas autenticadas: `AuthGuard` (consulta `auth.sessions` con el token y exige `expires_at > now()`; test `session-resolver.spec.ts`) + comprobación de rol (`owner/admin` para importar, ejecutar y simular cobranza).
- `POST /dunning/run-all` exige `X-Cron-Secret` comparado con `timingSafeEqual`; sin `CRON_SECRET` responde 503 (no queda abierto por omisión).
- **Añadido**: rate limiting por IP (30/min) en `/dunning/*` para frenar la fuerza bruta del secreto (test `dunning.controller.spec.ts`).
- **Añadido**: `helmet` en el API (nosniff, HSTS, sin `X-Powered-By`, etc.).
- CORS limitado a `WEB_ORIGIN`. La IP real se toma de `X-Forwarded-For` solo si el que conecta es un proxy local/privado (`TRUST_PROXY`), así no se puede falsear para saltarse los límites.
- Entradas: zod en `packages/shared` (la misma validación en web y API); fechas del simulador acotadas a ±1 año; parámetros del dashboard validados antes de llegar a SQL (que además va parametrizado —Drizzle `sql` con parámetros—: no hay SQL dinámico).

### Subida de archivos

- Importación: 5 MB, 5000 filas, 50 columnas, solo primera hoja; sin `xlsx`/SheetJS (vulnerabilidades en npm), se usa `exceljs`.
- Comprobantes: ≤ 5 MB; el tipo se detecta por **magic bytes** (no por `Content-Type` ni extensión); almacenamiento privado (R2/S3 sin acceso público, o disco local fuera de la web), ruta `{org}/{factura}/{uuid}.ext`, lectura por URL firmada de 60 s (S3) o por la ruta `/dashboard/pagos/[id]/comprobante`, que antes comprueba con RLS que el usuario es miembro de la org del reporte. **(v2)** El driver local rechaza claves con `..` o absolutas y no sobrescribe archivos (test `packages/storage`).

### Portal público

- Token de 64 hex generado en BD e inmutable; un token inexistente da 404 sin distinguir "mal formado" de "no existe".
- Límites: ver 60/min por IP y 30/min por token; reportar 5 por 10 min por IP y 10/h por token; máx. 5 reportes pendientes por factura; referencia duplicada rechazada.
- **Añadido**: `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex` y `Cache-Control: no-store` en `/pay/*` (el token viaja en la URL: no debe filtrarse por `Referer` a terceros ni indexarse). No expone teléfono ni correo del deudor (test `portal.spec.ts`).

### Cabeceras de la web

- **Añadido** en `next.config.mjs`: `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN` (el simulador incrusta el portal en un iframe propio), `Referrer-Policy`, `Permissions-Policy`, HSTS y sin `X-Powered-By`.
- **(Fase 12.6) `Content-Security-Policy` con nonce por petición**, generada en `src/proxy.ts` (`src/lib/csp.ts`): `script-src 'self' 'nonce-…' 'strict-dynamic'` (sin `'unsafe-inline'` ni `'unsafe-eval'`: un `<script>` o un `onerror=` inyectados no corren), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `connect-src 'self'` (el navegador solo habla con la propia app; el API se llama desde el servidor), `frame-ancestors 'self'` y `frame-src 'self'` (solo el simulador incrusta `/pay/*`). `style-src` conserva `'unsafe-inline'` (Recharts y React escriben atributos `style`; no ejecutan código). `upgrade-insecure-requests` solo si `BETTER_AUTH_URL` es https. Todas las páginas son dinámicas (`force-dynamic` en el layout raíz): un nonce distinto por petición no es compatible con HTML prerenderizado.
- **Modo**: `CSP_MODE=enforce` (por defecto), `report-only` (solo avisa en la consola del navegador; úsalo al añadir un recurso externo) u `off`.
- **Zod sin JIT en el navegador** (`src/instrumentation-client.ts`): zod 4 prueba `new Function("")` y eso es una violación de CSP; en lugar de permitir `'unsafe-eval'` se desactiva su JIT en el cliente.
- **Vigilancia**: `e2e/fixtures.ts` hace fallar **cualquier** prueba si el navegador reporta una violación de CSP, así un cambio que la rompa se ve en los 57 flujos; `e2e/csp.spec.ts` comprueba el nonce, que no se repita entre respuestas y que HTML inyectado (`onerror`, `document.write`, `javascript:`) no se ejecuta.

### Mensajería y webhooks

- Firma `X-Signature: sha256=HMAC(secret, "{timestamp}.{cuerpo}")` + `X-Timestamp` para que el receptor rechace repeticiones.
- Guard SSRF: bloquea localhost y redes privadas salvo `ALLOW_PRIVATE_WEBHOOKS=true` (solo desarrollo); no sigue redirecciones.
- Una configuración incompleta de un proveedor hace fallar el arranque (no cae en silencio al modo simulado).

### Dependencias

- `pnpm audit --prod`: **corregido** `uuid` (GHSA-w5hq-g745-h8pq, transitivo de `exceljs`) con un `override` a `^11.1.1` en `pnpm-workspace.yaml`; los tests de importación XLSX siguen pasando.
- **Riesgo aceptado**: `glob` ≤ 14.0.5 (moderada, GHSA-c6wh-w8c3-cv3g) vía `exceljs → unzipper → fstream → rimraf`. Solo afecta a patrones `ignore` absolutos con llaves en la ruta de trabajo; esa ruta de código no se ejecuta (solo se _leen_ XLSX de memoria) y un override a glob 14 rompería la API que usa `rimraf`. Revisar al actualizar `exceljs`.

## Mejoras conocidas (fuera de la v1.0)

1. ~~CSP con nonce~~ — **hecho en la Fase 12.6**.
2. ~~Rate limiting compartido~~ — **hecho en la Fase 12.5**: con `REDIS_URL` todas las réplicas del API comparten los contadores (si Redis cae se degrada a memoria y se avisa en el log). Los intentos de login de la web ya iban a Postgres desde la 12.2.
3. ~~Rotación del token público~~ — **hecho en la Fase 12.3**: «Regenerar enlace» en el detalle de la factura (`rotate_invoice_token`, owner/admin, queda en el historial; el UPDATE directo sigue prohibido).
4. ~~MFA~~ — **hecho en la Fase 12.4** (TOTP + códigos de respaldo); falta, si se quiere, exigirlo a los `owner`.
5. ~~Limitar intentos de login~~ — **hecho en la Fase 12.2** (ver «Autenticación» arriba).
6. Escaneo antivirus de comprobantes si se aceptan de público no confiable a gran escala.

## Cómo reportar una vulnerabilidad

Abre un _security advisory_ privado en el repositorio de GitHub (pestaña **Security**) en lugar de un issue público.
