# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 12 — Cuentas y endurecimiento · **COMPLETA** (no dependió de Neon)
**Tarea actual:** — (fase cerrada)

## Siguiente paso (concreto)

1. No quedan tareas en `docs/PLAN.md`. Ideas fuera de plan: exigir 2FA a los `owner` (hoy solo se recomienda), rate limiting por organización en el API, escaneo antivirus de comprobantes, notificación por correo de inicios de sesión nuevos.
2. **Tú**: dominio propio verificado en Resend (para escribir a clientes), WhatsApp real con Evolution API (opcional), y rotar la clave de Resend y la contraseña de Neon.
3. **Recomendado**: rotar la contraseña de `neondb_owner` en Neon y la clave de Resend (ambas se mostraron en la conversación).

## Último avance

2026-12-08 — **Rediseño del front** (paleta índigo→violeta→fucsia, fondo con degradados, menú lateral oscuro con borde luminoso animado e iconos, tablas animadas, login/registro en pantalla dividida con panel animado, alertas con `sonner`, diálogo de confirmación propio, animaciones con `motion`, iconos `lucide-react`) y **bancos elegibles** (lista cerrada `VE_BANKS` validada en el servidor; antes era texto libre). 88 tests shared y 58 e2e en verde, 0 violaciones de CSP.

2026-12-07 — **Producción completa en Vercel, sin R2**: driver `blob` (Vercel Blob privado) para los comprobantes en web y API. Flujo extremo a extremo verificado en producción con navegador real (registro → factura → pago con comprobante desde el portal → aprobación → factura pagada; comprobante idéntico byte a byte; sin sesión → /login; 0 violaciones de CSP). 171 tests api, 13 storage, 85 shared. **Falta**: dominio propio en Resend (hoy solo envía a tu correo), rotar la clave de Resend y la contraseña de Neon, contraseña de tu cuenta (enlace del correo), WhatsApp real (Evolution API).

2026-12-07 — **API desplegado en Vercel** (https://smart-collections-api.vercel.app) y web reapuntada a él. Verificado en producción: `/health` 200, cron sin secreto 401 / con secreto 200 (API→Neon), CORS solo para la web, cabeceras de seguridad, web→API («Enlace no válido» para un token inexistente). Nuevo `GET /dunning/cron` para Vercel Cron; tope de archivos 4 MB; 171 tests api y 85 shared en verde. **Falta**: R2 (comprobantes), dominio propio en Resend, prueba de flujo completo (importar → portal de pago) en producción.

2026-12-07 — **Web desplegada en Vercel**: https://smart-collections-saas.vercel.app (cuenta `orlando-guerra`, despliegue por CLI, Neon de producción vacío). Registro y recuperación de contraseña probados en producción con Resend. **Falta**: alojar el API (Render/Koyeb), R2 para comprobantes, y poner sus URLs en Vercel (`NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`) + redesplegar.

2026-12-07 — **Resend validado con correo real** (ver DECISIONS): correo directo, recuperación de contraseña de punta a punta contra Neon (token de un solo uso) y recordatorio de cobranza por `POST /dunning/run` (2 correos `sent` por Resend, 1 WhatsApp simulado). Falta solo que confirmes la llegada a tu bandeja.

2026-12-07 — **Neon real validado** (proyecto desechable `us-east-1`). 15 migraciones y seed aplicados (migración con cadena directa, app con la _pooled_). Contra Neon: 16 tests db, 170 tests api (con Redis local) y 58 e2e en verde; 3 e2e superaban 30 s por latencia (~100 ms/consulta) y pasan con `E2E_TIMEOUT_MS=120000`. Dos pruebas dependían del entorno local (nombre del propietario y reloj) y se corrigieron; el código no cambió. **No verificado**: Resend (falta `RESEND_API_KEY`), pgTAP (solo corre en local, ya verde antes).

2026-12-05 — **Fase 12 COMPLETA** (tag `fase-12`, release `v2.1.0`), cierre 12.7: README, DEPLOY, SECURITY y DECISIONS al día; **Docker Compose verificado** de punta a punta con las dependencias nuevas (login → dashboard → /dashboard/seguridad, 0 violaciones de CSP, CSP con nonce en la cabecera). La verificación destapó un defecto de la 12.2 y se corrigió antes de cerrar: sin proxy de confianza todos compartían el cubo de IP «directo» y 30 intentos fallidos de un atacante bloqueaban el login de todos; ahora sin IP fiable solo rigen los límites por correo (nuevo e2e). Verificado: 85 tests shared, 16 db, 8 storage, 170 api (con Redis real), 150 pgTAP, **58 e2e** en `enforce`, lint, prettier, typecheck, build. **No verificado**: correo real por Resend ni Neon real (no hay claves).

2026-12-05 — **Tarea 12.6**: CSP con nonce. `src/lib/csp.ts` + `src/proxy.ts` (nonce de 16 bytes por petición en `x-nonce` y en la cabecera de la petición para que Next lo ponga en sus scripts; `script-src 'self' 'nonce-…' 'strict-dynamic'` sin `unsafe-inline`/`unsafe-eval`), `force-dynamic` en el layout raíz, `CSP_MODE=enforce|report-only|off`. Se hizo como se planeó: primero `report-only`, que destapó una violación real —zod 4 hace `new Function("")` en el navegador— resuelta con `z.config({ jitless: true })` en `src/instrumentation-client.ts` en vez de permitir `unsafe-eval`; luego `enforce`. `e2e/fixtures.ts` hace fallar **cualquier** prueba ante una violación de CSP (los 14 specs lo usan), y `e2e/csp.spec.ts` (4 tests) comprueba nonce distinto por respuesta, scripts de Next con ese nonce, e inyección bloqueada (`onerror`, `document.write`, `javascript:`). Nota de diseño: con `strict-dynamic` un script ya confiable puede crear otros con `createElement` (así cargan los chunks); lo que se bloquea es el HTML inyectado. Verificado: 57 e2e en `enforce` con 0 violaciones (y 54/54 en `report-only` antes de activarla), lint, prettier, typecheck, build.

2026-12-05 — **Tarea 12.5**: rate limiting compartido. `apps/api/src/portal/redis-throttler-storage.ts`: `ThrottlerStorage` sobre Redis (`ioredis`, un script Lua atómico: ventana fija + bloqueo), activado solo con `REDIS_URL` (sin ella, memoria como antes), compartido por los módulos del portal y de cobranza (`forRootAsync`); si Redis cae, avisa y degrada a memoria en vez de tumbar el portal. `db/docker-compose.yml` levanta además Redis (`pnpm pg:start`, puerto 56379; el CI lo hereda). Verificado: 7 tests nuevos contra Redis real (cuenta/bloqueo, claves independientes, vencimiento, 50 intentos simultáneos desde 2 réplicas suman exactamente 50, degradación a memoria, y **dos instancias Nest reales comparten el límite: 3 peticiones pasan, la 4.ª es 429 aunque alterne réplicas**); con el API real y `REDIS_URL`: 30 respuestas 200 y luego 429, claves hasheadas en Redis (el token no aparece). 170 tests api, lint, prettier, typecheck. DEPLOY, `.env.example` y `docker-compose.yml` actualizados (también las variables de correo y `WEB_TRUST_PROXY` de las tareas anteriores).

2026-12-05 — **Tarea 12.4**: verificación en dos pasos (TOTP) con el plugin `twoFactor` de Better Auth. Migración `…015` (`auth.users.two_factor_enabled`, `auth.two_factors` con secreto y códigos de respaldo **cifrados** por Better Auth, sin acceso para los roles de la app), esquema Drizzle, `/dashboard/seguridad` (activar con QR generado en el servidor + clave manual + 10 códigos de respaldo, regenerar códigos y desactivar, ambos con contraseña), paso `/login/2fa` (código de la app o de respaldo) y enlace «Seguridad» en el menú; aviso a los propietarios sin 2FA. **Trampa de Next resuelta**: activar/desactivar reemplaza la sesión, y desde una Server Action Next re-pinta con la cookie vieja (ya borrada) y rebota a /login; por eso esas dos llamadas van por `fetch` del navegador a `/api/auth/*` (`lib/auth-http.ts`) y el estado del panel vive en el cliente. Bloqueos de Better Auth: 5 intentos por desafío y 10 fallos → cuenta bloqueada 15 min; `/two-factor/*` limitado a 3/10 s por IP (escala con `RATE_LIMIT_FACTOR` en e2e). Verificado: 3 e2e nuevos (`two-factor.spec.ts`, con TOTP RFC 6238 generado en el test: activar con código malo y bueno, login en dos pasos, código de respaldo de un solo uso, desactivar con contraseña), 16 tests db, 150 pgTAP, 53 e2e, lint, prettier, build.

2026-12-05 — **Tarea 12.3**: rotación del token público. Migración `…014`: `rotate_invoice_token(p_invoice)` (owner/admin, bloquea la fila, token nuevo de 64 hex, evento `token_rotated` sin guardar ningún token), el trigger `invoices_immutable_fields` ahora solo deja cambiar `public_token` a quien no sea un rol de la app (dentro de la función `security definer` el usuario es el propietario; el UPDATE directo sigue dando «public_token no se puede modificar»). Web: botón «Regenerar enlace» con confirmación (avisa que los ya enviados dejan de funcionar) y línea en el historial. Verificado: 10 asserts pgTAP nuevos (`rotate_token.test.sql`; viewer, otra org y anon rechazados), 85 shared, 2 e2e nuevos (`token.spec.ts`: el enlace viejo da 404 en la API y «Enlace no válido» en el portal), 150 pgTAP, 50 e2e, lint, prettier, build.

2026-12-05 — **Tarea 12.2**: límite de intentos de autenticación. Hallazgo: las Server Actions llaman a `auth.api.*` directamente, así que el rate limit propio de Better Auth (solo HTTP) **no las protegía**. Ahora: migración `…013` (`auth.rate_limits` + `auth.rate_limit_hit/reset/prune`, upsert atómico, sin acceso para los roles de la app), `createPgRateLimitStore` en `packages/db`, `checkRateLimits`/`authLimits` en `packages/shared`, `apps/web/src/lib/auth-limits.ts`. Reglas: login 30/10 min por IP y **8/10 min por correo** (un login correcto reinicia el del correo; con el límite superado ni la contraseña correcta entra), registro 10/h por IP, «olvidé mi contraseña» 10/10 min por IP y 3/10 min por correo (superado, responde igual pero no envía correo), reset 10/10 min por IP. IP real solo con `WEB_TRUST_PROXY=true`. Verificado: 15 tests db (atomicidad con 20 intentos simultáneos), 84 shared, 163 api, 140 pgTAP, 3 e2e nuevos (`rate-limit.spec.ts`), 48 e2e en total, lint, prettier, build.

2026-12-05 — **Tarea 12.1**: recuperación de contraseña y verificación de correo. `packages/shared/src/mailer.ts` (`createMailSender`: `simulated` con bandeja `MAIL_OUTBOX_DIR` o `resend`; plantillas; 5 tests), `apps/web/src/lib/mailer.ts`, Better Auth con `sendResetPassword` (token de 1 h, un solo uso, revoca las demás sesiones) y `emailVerification.sendOnSignUp` (obligatoria solo con `REQUIRE_EMAIL_VERIFICATION=true`), páginas `/forgot-password` y `/reset-password`, enlace en el login. Respuesta idéntica exista o no el correo. Verificado: 78 tests shared, 4 e2e nuevos (`recovery.spec.ts`), 45 e2e en total, 140 pgTAP, lint, prettier, typecheck, build. De paso: el seed usaba `current_date` (UTC) para la tasa BCV y los e2e del portal fallaban después de las 20:00 de Caracas; ahora usa `caracas_today()`.

2026-12-05 — **Fase 11 COMPLETA** (tag `fase-11`, release `v2.0.0`): 11.7 CI y Docker sin Supabase (`.github/workflows/ci.yml` levanta el contenedor Postgres+pgTAP con `pnpm pg:start`; `docker-compose.yml` con `DATABASE_URL`, `BETTER_AUTH_SECRET` y un volumen `receipts` compartido; verificado en contenedores: login, dashboard, simulador, portal con comprobante y descarga idéntica) y 11.8 (borrados `supabase/` y los scripts `db:*` de Supabase; `setup:env` para Postgres; README, DEPLOY, SECURITY y `.env.example` con Neon + R2). Verificado: 163 tests api, 73 shared, 10 db, 8 storage, 140 asserts pgTAP, 41 e2e, lint, prettier, typecheck, build. **No verificado**: contra un Neon real (no había `DATABASE_URL` de Neon).

2026-12-05 — **Tareas 11.3–11.6** (juntas, un solo commit): Better Auth en la web (tablas `auth.*`, hash del seed compatible, proxy optimista + validación en cada página), `AuthGuard` del API por `auth.sessions` (`SessionResolver`), web y API migrados de supabase-js a Drizzle (`run`/`withUser` con RLS en la web, `DbService` en el API; fuera `@supabase/*` y `lib/supabase`), comprobantes en `@smart-collections/storage` (disco local o S3/R2 con URL firmada) y Realtime → polling (`/api/payments/poll` cada 4 s). Verificado: 163 tests api (incl. integración contra Postgres), 73 shared, 10 db, 8 storage, 140 asserts pgTAP, **41 e2e Playwright** contra Postgres local sin Supabase, lint, prettier, typecheck, build.

2026-12-05 — **Tarea 11.2**: `packages/db` (`@smart-collections/db`): esquema Drizzle a mano (numeric→number, fechas→string ISO, snake_case = columnas, así el código que recibía JSON de PostgREST no cambia), `createDb({url})` con `admin` (propietario, salta RLS) y `withUser(userId, fn)` (transacción con `set local role authenticated` + claims; valida uuid; revierte si falla) y `pgError(e)` que desenvuelve el error de `pg` que Drizzle esconde en `cause` (SQLSTATE y mensajes de las funciones SQL). 10 tests Jest contra el Postgres local (aislamiento, rol que no se filtra entre conexiones del pool, rollback, privilegio por columna, tipos, `dashboard_summary` por usuario).

2026-12-05 — **Tarea 11.1**: Postgres 17 + pgTAP en Docker (`db/docker`, `pnpm pg:start`) con rol `app` no superusuario (imita a `neondb_owner`); `db/migrations` = las 11 migraciones sin Storage/Realtime + `00000000000000_platform.sql` (roles, esquema `auth` con tablas de Better Auth, `auth.uid()/jwt()/role()`, privilegios por defecto); `scripts/db.mjs` (`migrate|seed|demo|reset|test`) con `pg`, apto también para Neon; pgTAP en esquema `tap`. 140 aserciones en verde (142 − 2 de storage). `supabase/` sigue intacto hasta 11.8.

2026-12-05 — **Fase 10 COMPLETA y release `v1.0.0`**: README con arquitectura (diagrama Mermaid), capturas y guía rápida; `docs/DEPLOY.md` (Supabase Cloud + Railway + Vercel) y `docs/SECURITY.md`; revisión de seguridad con correcciones (funciones de trigger sin `EXECUTE` para anon/authenticated, `helmet`, cabeceras y `no-referrer` en el portal, rate limit en `/dunning/*`, override de `uuid`) vigiladas por `security.test.sql`; Docker Compose verificado de punta a punta (login, dashboard, simulador y portal dentro de contenedores) con `SUPABASE_INTERNAL_URL`; e2e del flujo completo importar → recordar → pagar → conciliar. Verificado: 153 tests api, 73 shared, 142 asserts pgTAP, 41 e2e, lint, prettier, build.

2026-12-05 — **Fase 9 COMPLETA** (tag `fase-9`): simulador de cobranza. API `POST /dunning/simulate` (dry-run: no marca vencidas, no encola, no envía; `date` opcional ±1 año), UI «Simular ejecución diaria» en `/dashboard/cobranza` con mensajes ya renderizados y vista previa del portal del cliente en un marco de teléfono (iframe de `/pay/[token]`), y datos demo realistas (`pnpm db:demo`: org «Ferretería Industrial El Ávila», 24 deudores, ~110 facturas con 4 meses de pagos aprobados, 267 recordatorios históricos y facturas que hoy disparan cada regla). Verificado: 152 tests api, 73 shared, 137 asserts pgTAP, 40 e2e Playwright, lint, prettier, build.

2026-12-05 — **Fase 8 COMPLETA** (tag `fase-8`): dashboard con datos reales. SQL `security invoker` (`dashboard_summary/aging/recovery/projection`, `caracas_today`), 6 KPIs, gráficas Recharts de antigüedad, proyección semanal (8 semanas) y recuperación mensual con «Ver tabla» accesible, filtros de fecha (presets + rango personalizado, helpers puros en `shared/dashboard.ts`). Verificado: 73 tests shared, 137 asserts pgTAP, 7 e2e nuevos (`00-dashboard.spec.ts`), lint, prettier, build.

2026-12-05 — **Fase 7 COMPLETA** (tag `fase-7`): CRUD de reglas con vista previa, motor puro (ventana de recuperación y sin duplicados), proveedores (simulado/Evolution/Resend/webhook firmado + `workflows/n8n-collection.json`), cola con reintentos y backoff, contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, «Ejecutar ahora» e historial de envíos. Verificado: 149 tests api, 64 shared, 108 asserts pgTAP, 30 e2e Playwright, lint, prettier, build. Detalle: CRUD de reglas con vista previa, motor puro, proveedores (simulado/Evolution/Resend/webhook firmado), cola con reintentos y backoff (`message_logs`, `claim_queued_messages`), contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, botón «Ejecutar ahora» e historial de envíos. Verificado con Evolution simulado (503 → reintento → enviado), 147 tests api, 108 asserts pgTAP, 30 e2e.

2026-12-05 — **Fase 6 COMPLETA** (tag `fase-6`): bandeja `/dashboard/pagos` con comprobante por URL firmada, aprobar/rechazar (`review_payment_report`: abonos parciales, tope al saldo, estado `paid`/`in_review`/`overdue`/`pending`), Supabase Realtime (aviso + contador + refresco en vivo) e historial/auditoría por factura (`invoice_events` por triggers). Verificado: 66 tests api, 58 shared, 84 asserts pgTAP, 23 e2e Playwright, lint, prettier, build.

2026-12-05 — **Fase 5 COMPLETA** (tag `fase-5`): tasa BCV (cliente DolarApi, caché diario, fallback, override manual, cron), `GET /public/invoices/:token`, página `/pay/[token]` (desglose USD/Bs, copiar datos bancarios), reporte de pago con comprobante a Storage privado (`submit_payment_report` transaccional), rate limiting por IP y por token (`@nestjs/throttler`), honeypot. Verificado: 66 tests api, 55 shared, 52 asserts pgTAP, 17 e2e Playwright, lint, prettier, build.

2026-12-05 — Tarea 5.1: módulo `exchange-rates` (cliente DolarApi con zod + timeout, caché diario en `exchange_rates`, fallback a la última tasa, override manual del día por org, `@Cron` 06:00/13:00 Caracas, `GET /exchange-rates/current`, `PUT|DELETE /exchange-rates/override`). 43 tests api verificados y probado contra Supabase local y la API real.

2026-12-05 — **Fase 4 COMPLETA** (tag `fase-4`): importación masiva CSV/Excel. API: `AuthGuard` (JWT Supabase), parser CSV/XLSX con límites (5 MB/5000 filas/50 columnas), `POST /imports/preview|validate|run`; SQL: `import_invoices` transaccional (todo o nada); web: `/dashboard/importar` (subida, mapeo autodetectado, validación por fila, importación y resumen); `examples/` con archivos estilo Saint, Odoo y Excel. Verificado: 53 tests shared, 29 api, 38 asserts pgTAP, 14 e2e Playwright, lint, prettier, build.

## Fases

| #   | Fase                                         | Estado   |
| --- | -------------------------------------------- | -------- |
| 0   | Descubrimiento y plan                        | COMPLETA |
| 1   | Fundaciones del monorepo                     | COMPLETA |
| 2   | Base de datos multi-tenant                   | COMPLETA |
| 3   | Auth y panel base                            | COMPLETA |
| 4   | Importación masiva CSV/Excel                 | COMPLETA |
| 5   | Tasa BCV y portal público de pago            | COMPLETA |
| 6   | Conciliación y notificaciones en tiempo real | COMPLETA |
| 7   | Motor de cobranza y mensajería               | COMPLETA |
| 8   | Dashboard financiero                         | COMPLETA |
| 9   | Simulador y demo                             | COMPLETA |
| 10  | Pulido y entrega                             | COMPLETA |
| 11  | Migración de Supabase a Neon                 | COMPLETA |
| 12  | Cuentas y endurecimiento                     | COMPLETA |

## Tareas de la fase actual

- [x] 12.1 Recuperación de contraseña y verificación de correo (mailer web, Better Auth)
- [x] 12.2 Límite de intentos de login / registro / recuperación
- [x] 12.3 Rotación del token público de una factura
- [x] 12.4 MFA (2FA TOTP)
- [x] 12.5 Rate limiting compartido (Redis opcional)
- [x] 12.6 CSP con nonce (Report-Only → enforcing)
- [x] 12.7 Cierre: docs, tag `fase-12`, `v2.1.0`

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 170 tests (necesita pg:start: Postgres y Redis)
pnpm --filter @smart-collections/shared test   # 73 tests
pnpm --filter @smart-collections/api examples:xlsx   # regenera examples/facturas-excel.xlsx
pnpm --filter @smart-collections/web dev   # web en :3000
pnpm dev           # build de packages/* + api y web en paralelo
pnpm pg:start      # (Fase 11) Postgres 17 + pgTAP en Docker (puerto 55432) y, desde la 12.5, Redis (56379)
pnpm pg:reset      # recrea la base: migraciones + seed
pnpm pg:test       # pgTAP (150 aserciones)
# e2e: 58 pruebas; fallan ante cualquier violación de CSP
pnpm pg:demo       # datos demo (org «Ferretería Industrial El Ávila»: presentacion@smartcollections.test / Demo1234!)
pnpm setup:env     # genera apps/web/.env.local, apps/api/.env y .env apuntando al Postgres local (--force para sobrescribir)
pnpm build && pnpm pg:reset && pnpm --filter @smart-collections/web e2e   # e2e (necesita BD recién sembrada y `pnpm setup:env`; web :3100 + api :4000)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Confirmar en la bandeja los correos de prueba; rotar la clave de Resend y la contraseña de Neon. Neon y Resend ya están validados.
