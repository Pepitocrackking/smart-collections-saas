# Plan por fases — Smart Collections SaaS

Cada fase termina con algo que corre y se verifica. Cada tarea = un commit `fase-N/tarea-M: ...`. Estado vivo en `docs/PROGRESS.md`.

## Fase 1 — Fundaciones del monorepo

**Terminado cuando:** `pnpm install && pnpm build` pasa, `docker compose up` y `supabase start` levantan, web en :3000 y api en :4000 responden.

1. Workspace pnpm, tsconfig base, eslint/prettier, `.gitignore`, `.env.example`.
2. `apps/api`: NestJS + `@nestjs/schedule` + endpoint `/health`.
3. `apps/web`: Next.js (App Router) + TypeScript + Tailwind + página base.
4. `packages/shared`: tipos y esquemas zod compartidos.
5. `supabase init` + `docker-compose.yml` (web, api; Supabase se levanta con su CLI) + scripts raíz (`dev`, `build`, `test`, `db:reset`).
6. GitHub Actions: install + lint + build + test.

## Fase 2 — Base de datos multi-tenant

**Terminado cuando:** `supabase db reset` aplica migraciones + seed y los tests de RLS demuestran aislamiento entre organizaciones.

1. Migración: `organizations`, `organization_members`, `debtors`, `invoices`, `payment_reports` (del manual) + `dunning_rules`, `message_logs`, `exchange_rates`.
2. Índices, constraints (estados válidos), triggers (`updated_at`, token público).
3. Políticas RLS por organización y helper `is_org_member()`.
4. Bucket privado `payment_receipts` con políticas de Storage.
5. Seed de demo (2 orgs, deudores, facturas en distintos estados).
6. Tests de RLS (org A no ve datos de org B).

## Fase 3 — Auth y panel base

**Terminado cuando:** un usuario se registra, crea su organización y gestiona deudores y facturas desde el panel.

1. Supabase Auth en web (login/registro/logout, middleware de sesión).
2. Onboarding: crear organización + datos de pago (Zelle, Pago Móvil, transferencia).
3. Layout del dashboard (sidebar, estados vacíos, diseño responsive).
4. CRUD de deudores.
5. CRUD de facturas (estado, vencimiento, token público autogenerado).
6. Configuración de la organización.

## Fase 4 — Importación masiva CSV/Excel

**Terminado cuando:** se sube un archivo de ejemplo (Saint/Odoo/Excel) y se crean deudores+facturas con reporte de errores por fila.

1. Parser CSV/XLSX en el API (con límites de tamaño).
2. Mapeo de columnas en UI + vista previa.
3. Validación fila a fila, deduplicación por número de factura.
4. Importación transaccional y resumen (creadas / omitidas / con error).
5. Archivos de ejemplo + tests.

## Fase 5 — Tasa BCV y portal público de pago

**Terminado cuando:** `/pay/:token` muestra el desglose USD/Bs, copia datos bancarios con un clic y permite subir comprobante sin cuenta.

1. Servicio de tasa BCV (API pública, caché diario, fallback + override manual) en `exchange_rates`.
2. Endpoint público por token (solo lectura de lo necesario).
3. Página `/pay/[token]` con desglose, métodos de pago y botón copiar.
4. Formulario de reporte de pago + subida de comprobante (validación de tipo/tamaño) a Storage privado.
5. Rate limiting y protección anti-abuso del portal.

## Fase 6 — Conciliación y notificaciones en tiempo real

**Terminado cuando:** un reporte de pago aparece al instante en el panel y se aprueba/rechaza con un clic actualizando la factura.

1. Bandeja de reportes pendientes con vista del comprobante (URL firmada).
2. Aprobar/rechazar (maneja pagos parciales y estado `paid`/`in_review`).
3. Supabase Realtime: toast + contador de pendientes.
4. Historial/auditoría por factura.

## Fase 7 — Motor de cobranza y mensajería

**Terminado cuando:** el cron diario evalúa facturas, genera los mensajes correctos según la cadencia y los envía por el proveedor configurado, con log y reintentos.

1. CRUD de reglas escalonadas (`dunning_rules`: −3, 0, +3, +7 días, canal, plantilla).
2. Motor puro de evaluación (testeado): qué regla aplica a cada factura hoy, sin duplicar envíos.
3. Interfaz de proveedores + `SimulatedProvider`.
4. `EvolutionApiProvider` (WhatsApp) y `ResendProvider` (email).
5. Cola con reintentos/backoff + `message_logs`.
6. Plantillas con variables (`{{deudor}}`, `{{monto}}`, `{{link}}`…) y alerta al gerente.
7. Adaptador opcional por webhook firmado + `workflows/n8n-collection.json`.
8. Cron `@nestjs/schedule` diario + endpoint manual de ejecución.

## Fase 8 — Dashboard financiero

**Terminado cuando:** el dashboard muestra las 4 métricas con datos reales.

1. Consultas/vistas SQL: total por cobrar, aging, recuperación mensual, proyección semanal.
2. KPIs principales.
3. Gráfica de antigüedad de saldos (Recharts).
4. Gráfica de proyección de flujo de caja.
5. Tasa de recuperación mensual + filtros de fecha.

## Fase 9 — Simulador y demo

**Terminado cuando:** el botón "Simular ejecución diaria" muestra los mensajes que saldrían hoy y el portal tal como lo ve el cliente.

1. Modo "dry-run" del motor (no envía, devuelve vista previa).
2. UI del simulador con lista de mensajes renderizados.
3. Vista previa del portal del cliente desde el simulador.
4. Datos demo realistas + usuario demo.

## Fase 10 — Pulido y entrega

**Terminado cuando:** un tercero puede clonar el repo y tener todo corriendo con el README.

1. README con arquitectura, capturas y guía rápida.
2. Docker Compose completo y `.env.example` documentados.
3. Tests e2e del flujo principal (importar → recordar → pagar → conciliar).
4. Revisión de seguridad (secretos, RLS, rate limits, validaciones).
5. Guía de despliegue (Vercel/Railway/Supabase Cloud) y release `v1.0.0`.

## Fase 11 — Migración de Supabase a Neon (Postgres)

**Terminado cuando:** la app corre con `DATABASE_URL` (Postgres local en Docker o Neon) **sin ningún servicio de Supabase**, y pasan pgTAP, tests unitarios y los 41 e2e. La versión con Supabase queda en el tag `v1.0.0`.

Estrategia: el SQL (esquema, RLS, funciones transaccionales) **se conserva** — Neon es Postgres. Un shim `auth.uid()` + roles `anon/authenticated/service_role` mantiene vivas las políticas RLS y los tests; la capa de datos fija el rol y las claims por transacción (`set local role`, `set_config('request.jwt.claims')`), igual que hacen los pgTAP.

1. **Postgres local + migraciones propias**: imagen Docker (postgres 17 + pgTAP) con un rol no-superusuario como en Neon; `supabase/` → `db/`; runner `scripts/db.mjs` (reset/migrate/seed/test/demo); shim de `auth`; fuera la migración de Storage. pgTAP en verde.
2. **Capa de datos** `packages/db`: Drizzle (esquema introspectado), `pg` Pool, `withUser(userId, fn)` (RLS) y `admin` (service role).
3. **Auth con Better Auth** en la web (tablas en `auth.*`, ids uuid, hash de la demo embebido en el seed); `AuthGuard` del API valida la sesión contra `auth.sessions`.
4. **Web**: las 26 páginas/acciones/componentes pasan de supabase-js a Drizzle + `withUser`; dashboard vía las funciones SQL.
5. **API**: servicios pasan a la capa de datos; fuera `@supabase/supabase-js`.
6. **Comprobantes** en S3-compatible (Cloudflare R2) con driver de disco local para dev/tests; URLs firmadas; **Realtime → polling** autenticado.
7. **Tests y CI**: unitarios, e2e y GitHub Actions con servicio Postgres (sin Supabase CLI).
8. **Neon y entrega**: `.env.example`, README, DEPLOY, SECURITY; verificación contra Neon real cuando el usuario ponga `DATABASE_URL`; tag `fase-11`, release `v2.0.0`.

## Fase 12 — Cuentas y endurecimiento (sin depender de Neon)

**Terminado cuando:** un usuario puede recuperar su contraseña y verificar su correo, activar 2FA, y los intentos de login están limitados; el dueño puede rotar el token público de una factura; el rate limiting puede ser compartido entre réplicas (Redis opcional); y la web sirve una CSP con nonce. Todo verificado contra Postgres local (pgTAP, unitarios, e2e), sin tocar Neon.

1. **Recuperación de contraseña y verificación de correo** (Better Auth): remitente de correo en la web (`simulated` con bandeja de desarrollo, `resend`), páginas `/forgot-password` y `/reset-password`, enlace de verificación; la verificación obligatoria es opcional (`REQUIRE_EMAIL_VERIFICATION`, apagada por defecto para no romper cuentas existentes).
2. **Límite de intentos de login**: reglas propias del rate limit de Better Auth para `sign-in`, `sign-up` y `forget-password` (en BD o memoria), con mensaje claro en la UI.
3. **Rotación del token público** de una factura: función SQL `rotate_invoice_token` (owner/admin, auditada en `invoice_events`), botón en el detalle de factura; el enlace anterior deja de funcionar.
4. **MFA (2FA TOTP)** con el plugin `twoFactor`: migración de tablas, pantalla de activación con QR y códigos de respaldo, paso de verificación en el login; opcional para todos, recomendado para `owner`.
5. **Rate limiting compartido**: almacenamiento Redis opcional (`REDIS_URL`) para `@nestjs/throttler`; sin `REDIS_URL` se mantiene la memoria. Servicio Redis en Docker Compose y CI.
6. **CSP con nonce** en el proxy de Next (`script-src 'nonce-…' 'strict-dynamic'`), modo `Report-Only` primero y verificado con los e2e antes de aplicarla.
7. **Cierre**: SECURITY.md, README, DEPLOY, tag `fase-12`, release `v2.1.0`.
