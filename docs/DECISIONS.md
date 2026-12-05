# Decisiones del proyecto

Se agrega al final; nunca se reescribe el historial. Formato: fecha · decisión · por qué.

## Fase 0 — Respuestas del usuario (2026-12-05)

| #   | Tema        | Decisión                                                                                                                                                                    |
| --- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | n8n         | **No depender de n8n.** El JSON del flujo se incluye en `workflows/n8n-collection.json` solo como adaptador opcional por webhook firmado.                                   |
| 2   | Mensajería  | Envío **directo desde NestJS** con interfaz de proveedores (adapters), cola con reintentos y log de mensajes.                                                               |
| 3   | Proveedores | Por defecto **proveedor simulado** (registra mensajes, sin cuentas). **Evolution API** (WhatsApp) y **Resend** (email) implementados y activables por variables de entorno. |
| 4   | Bolívares   | Portal público calcula Bs con **tasa BCV automática** (API pública), se guarda la tasa por factura/día y el admin puede hacer override manual.                              |
| 5   | Stripe      | **No.** Solo reporte manual de comprobantes (Zelle, Pago Móvil, transferencia, efectivo).                                                                                   |
| 6   | Dashboard   | **Todas** las métricas: total por cobrar, cartera vencida +30 días (aging 0-30/31-60/61-90/+90), tasa de recuperación mensual, proyección de flujo de caja.                 |
| 7   | Supabase    | **Local con Supabase CLI en Docker**; migraciones en el repo; luego se apunta a cloud cambiando variables.                                                                  |
| 8   | Repo        | `smart-collections-saas`, **público**, cuenta GitHub `Pepitocrackking`. Raíz = `d:\proyecto2`.                                                                              |

## Defaults técnicos elegidos por Claude (el usuario dio autorización total)

- Monorepo con **pnpm workspaces** (`apps/web`, `apps/api`, paquete compartido `packages/shared` para tipos/zod).
- Auth con **Supabase Auth** (email + contraseña). Roles por organización: `owner`, `admin`, `viewer` en `organization_members`.
- UI y mensajes en **español**; montos en USD con equivalente en Bs.
- Tablas adicionales a las del manual: `organization_members`, `dunning_rules`, `message_logs`, `exchange_rates`.
- El portal `/pay/:token` es público: acceso a datos solo vía API del servidor con service role, nunca RLS abierta. Tokens aleatorios de 32+ bytes.
- Webhooks firmados con HMAC-SHA256 (`X-Signature`) usando `organizations.webhook_secret`.
- Los secretos nunca se commitean: solo `.env.example`.
- Tests: Vitest/Jest en unidad; pruebas de RLS contra Supabase local.

## Decisiones técnicas durante la ejecución

- 2026-12-05 · **NestJS 11 (CommonJS) + Jest 29**, no NestJS 12 · Nest 12 es solo ESM y rompe Jest/ts-jest con CommonJS. Se revisa al migrar a ESM.
- 2026-12-05 · `.gitattributes` con `eol=lf` · evita que prettier falle por CRLF en Windows.
- 2026-12-05 · **Next.js 16 + React 19 + Tailwind 4** (config por `@import "tailwindcss"` y `@tailwindcss/postcss`) · versiones estables actuales; ESLint lo ejecuta la config raíz, no `next lint`.
- 2026-12-05 · **Puertos de Supabase local en 553xx** (API 55321, DB 55322, Studio 55323, Mailpit 55324) y `project_id: smart-collections` · el usuario tiene otro stack Supabase (`erp-web-bridge`) usando 543xx; así conviven sin detener el otro proyecto.
- 2026-12-05 · **Dockerfile único** para api y web (`--build-arg APP`), `docker-compose.yml` solo con web+api; Supabase va con su CLI. En compose el SSR de web llega a la API por `API_INTERNAL_URL=http://api:4000`.
- 2026-12-05 · **Esquema multi-tenant**: FKs compuestas `(id, org_id)` en deudores→facturas→reportes/logs para que sea imposible mezclar organizaciones; `public_token` = 64 hex generado en BD e inmutable; un trigger agrega al creador como `owner` y fuerza `created_by = auth.uid()`.
- 2026-12-05 · **RLS**: lectura para cualquier miembro; escritura solo `owner/admin`; `viewer` solo lee. `payment_reports` e inserciones del portal, `message_logs` y tasa BCV global solo por service role (API). `anon` sin acceso a tablas.
- 2026-12-05 · **Storage** `payment_receipts`: privado, 5 MB, jpeg/png/webp/pdf, ruta `{org_id}/{invoice_id}/archivo`; lectura vía policy de miembros (URL firmada), subida solo service role.
- 2026-12-05 · **Tests de RLS en pgTAP** (`supabase/tests/database`, `pnpm db:test`) en vez de tests JS: corren dentro de la BD sin dependencias.
- 2026-12-05 · **Auth web**: `@supabase/ssr` con sesión por cookies; `src/proxy.ts` (Next 16 renombró middleware) refresca sesión con `getClaims()` y redirige; las páginas validan con `getUser()`. Formularios = Server Actions + `useActionState`, validación con zod de `packages/shared`; la autorización real la hace RLS (las acciones solo dan mensajes amigables según rol).
- 2026-12-05 · **Organización activa = la primera membresía del usuario** (sin selector multi-org por ahora).
- 2026-12-05 · **Estado efectivo de factura**: una `pending` con fecha pasada se muestra `overdue` en la UI sin esperar al cron (lógica pura en `shared`, testeada).
- 2026-12-05 · **Tests e2e con Playwright** (`apps/web/e2e`, puerto 3100) contra Supabase local + seed; corren en un job `e2e` de CI. Teléfonos se normalizan a `+58…`/internacional.
- 2026-12-05 · **Importación: auth del API** · `AuthGuard` valida el JWT con `supabase.auth.getUser(token)` (service role) y toma la org de la primera membresía; la org jamás viene del cliente. Solo owner/admin importan. Parser con `csv-parse` + `exceljs` (no `xlsx`/SheetJS por vulnerabilidades en npm); límites 5 MB, 5000 filas, 50 columnas, solo primera hoja.
- 2026-12-05 · **Importación: la web llama al API vía route handler** (`/api/imports/*`) que añade el `Authorization: Bearer` de la sesión; así no hace falta CORS ni exponer el token al navegador. Campos mapeables = los que existen en BD (deudor: nombre, teléfono*, RIF, correo, notas; factura: nº, monto USD, vencimiento); no hay moneda ni fecha de emisión en el esquema. `apps/api/tsconfig.json` sin `incremental` (con `deleteOutDir` `nest build` no emitía).
- 2026-12-05 · **Validación de importación**: una fila inválida no oculta a otra válida con el mismo nº de factura (gana la primera _válida_); las que ya existen en la org se **omiten** (no se sobrescriben). Montos: "1.234" = 1234 (convención es-VE) salvo que empiece en 0 ("0,125" = decimal). Fechas aceptadas: AAAA-MM-DD, DD/MM/AAAA, DD-MM-AA y serial de Excel; teléfonos con `normalizePhone`.
- 2026-12-05 · **Importación transaccional en SQL** (`import_invoices`, security definer, `execute` solo para service_role): deudor se reutiliza por `tax_id` y, si no, por nombre (sin distinguir mayúsculas) + teléfono normalizado; si coincide por nombre+teléfono y trae RIF, se completa el RIF faltante. Las facturas existentes se omiten sin crear deudores huérfanos. Todo el lote (≤5000 filas) en una llamada: si algo falla no se guarda nada. El API re-valida siempre antes de importar.
- 2026-12-05 · **Tasa BCV**: DolarApi devuelve `promedio` (la `venta` viene `null`), se usa `promedio ?? venta`. "Hoy" = día en hora de Caracas. Override manual = una fila `(org_id, hoy)` que solo rige ese día (al día siguiente vuelve el BCV); la escribe el API con service role y solo owner/admin. Si no hay tasa de hoy se refresca al vuelo; si la API cae se usa la última conocida con `stale: true`; sin historial → 503. Cron 06:00 y 13:00 America/Caracas.
- 2026-12-05 · **Reporte de pago del portal**: `POST /public/invoices/:token/reports` (multipart) → web lo alcanza vía route handler `/api/pay/[token]/report`. El tipo del comprobante se detecta por _magic bytes_ (jpeg/png/webp/pdf), no por el Content-Type; ≤5 MB; opcional. Se sube a `payment_receipts/{org}/{factura}/{uuid}.ext` y todo lo demás ocurre en la función SQL `submit_payment_report` (transaccional, `for update` sobre la factura): rechaza factura pagada, referencia duplicada (pendiente/aprobada), más de 5 pendientes y montos > saldo +5 %; pasa la factura a `in_review` y guarda en ella la tasa vista por el cliente. Si la BD rechaza, el API borra el comprobante. `payment_reports` gana `currency`, `amount_original` y `rate_bs`: `amount_reported` es siempre USD (lo que se suma a `amount_paid_usd` al aprobar) y el original queda para conciliar contra el banco.
- 2026-12-05 · `invoiceInputSchema.debtor_id` usa `z.guid()` en vez de `uuid()` (zod 4 exige versión RFC y los ids del seed `d0000001-0000-…` no la cumplen: el demo no podía crear facturas de deudores sembrados).
- 2026-12-05 · **Conciliación**: `review_payment_report(report, approve, note, amount)` (security definer, ejecutable por `authenticated`, comprueba `has_org_role(owner/admin)` dentro). Bloquea factura → reporte (mismo orden que `submit_payment_report`, sin deadlocks). Aprobar acredita `least(monto ajustado, saldo)` (nunca saldo a favor) y guarda `amount_approved_usd`; estado resultante: `paid` si cubre el total, `in_review` si quedan otros reportes pendientes, si no `overdue`/`pending` según la fecha (día de Caracas). Rechazar exige nota. Una factura ya `paid` solo permite rechazar. La web llama la función con la sesión del usuario (Server Action), no con service role.
- 2026-12-05 · **Realtime**: `PaymentsRealtimeProvider` en el layout del dashboard se suscribe (cliente de navegador con el JWT del usuario, así RLS filtra los eventos) a `payment_reports` y `invoices` de la org. INSERT → aviso (toast con monto, referencia y factura) + contador; cualquier cambio → recuenta pendientes y `router.refresh()` con debounce de 400 ms. El contador del sidebar parte del valor del servidor y se re-sincroniza al revalidar.
- 2026-12-05 · **Historial por factura**: tabla `invoice_events` escrita solo por triggers `security definer` (creación, cambio de estado, pago reportado, aprobado/rechazado) → cubre panel, API, importación y portal sin que cada punto de entrada deba acordarse. `created_at` usa `clock_timestamp()` para ordenar eventos de una misma transacción; inmutable para usuarios (sin políticas de escritura). La UI mezcla además `message_logs` (recordatorios) para la línea de tiempo.
- 2026-12-05 · **E2E**: la suite asume BD recién sembrada (`pnpm db:reset`): varios tests mutan datos del seed (p. ej. aprobar el reporte de F-0006) y CI ya parte de una BD limpia.
