# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 7 — Motor de cobranza y mensajería
**Tarea actual:** 7.7 — Workflow n8n (resto de la fase casi lista) · estado: EN CURSO

## Siguiente paso (concreto)

Fase 7, cierre: falta `workflows/n8n-collection.json` (importable en n8n: Webhook trigger POST `/webhook/cobranza` → nodo Code que verifica `X-Signature` = `sha256=HMAC(secret, "{X-Timestamp}.{rawBody}")` y rechaza si el timestamp tiene > 5 min → IF `channel` → nodo HTTP a Evolution API (`/message/sendText/{instance}`) o nodo Send Email → Respond 200), `workflows/README.md` con el contrato del webhook (evento `reminder.send`, campos, firma) y cómo probarlo con `curl`; añadir al `.env.example`: `APP_URL`, `ALLOW_PRIVATE_WEBHOOKS`, `MESSAGING_SEND_DELAY_MS` y documentar `DUNNING_CRON=off`; correr todo (lint, prettier, tests api/shared, pgTAP, build, e2e con `pnpm db:reset` antes) y cerrar la Fase 7 (tag `fase-7`). Después: Fase 8 — Dashboard financiero (vistas SQL: total por cobrar, aging 0-30/31-60/61-90/+90, recuperación mensual, proyección semanal; KPIs en `apps/web/src/app/dashboard/page.tsx`; Recharts).

## Último avance

2026-12-05 — Fase 7 (tareas 7.1–7.6 y 7.8): CRUD de reglas con vista previa, motor puro, proveedores (simulado/Evolution/Resend/webhook firmado), cola con reintentos y backoff (`message_logs`, `claim_queued_messages`), contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, botón «Ejecutar ahora» e historial de envíos. Verificado con Evolution simulado (503 → reintento → enviado), 147 tests api, 108 asserts pgTAP, 30 e2e.

2026-12-05 — **Fase 6 COMPLETA** (tag `fase-6`): bandeja `/dashboard/pagos` con comprobante por URL firmada, aprobar/rechazar (`review_payment_report`: abonos parciales, tope al saldo, estado `paid`/`in_review`/`overdue`/`pending`), Supabase Realtime (aviso + contador + refresco en vivo) e historial/auditoría por factura (`invoice_events` por triggers). Verificado: 66 tests api, 58 shared, 84 asserts pgTAP, 23 e2e Playwright, lint, prettier, build.

2026-12-05 — **Fase 5 COMPLETA** (tag `fase-5`): tasa BCV (cliente DolarApi, caché diario, fallback, override manual, cron), `GET /public/invoices/:token`, página `/pay/[token]` (desglose USD/Bs, copiar datos bancarios), reporte de pago con comprobante a Storage privado (`submit_payment_report` transaccional), rate limiting por IP y por token (`@nestjs/throttler`), honeypot. Verificado: 66 tests api, 55 shared, 52 asserts pgTAP, 17 e2e Playwright, lint, prettier, build.

2026-12-05 — Tarea 5.1: módulo `exchange-rates` (cliente DolarApi con zod + timeout, caché diario en `exchange_rates`, fallback a la última tasa, override manual del día por org, `@Cron` 06:00/13:00 Caracas, `GET /exchange-rates/current`, `PUT|DELETE /exchange-rates/override`). 43 tests api verificados y probado contra Supabase local y la API real.

2026-12-05 — **Fase 4 COMPLETA** (tag `fase-4`): importación masiva CSV/Excel. API: `AuthGuard` (JWT Supabase), parser CSV/XLSX con límites (5 MB/5000 filas/50 columnas), `POST /imports/preview|validate|run`; SQL: `import_invoices` transaccional (todo o nada); web: `/dashboard/importar` (subida, mapeo autodetectado, validación por fila, importación y resumen); `examples/` con archivos estilo Saint, Odoo y Excel. Verificado: 53 tests shared, 29 api, 38 asserts pgTAP, 14 e2e Playwright, lint, prettier, build.

## Fases

| #   | Fase                                         | Estado    |
| --- | -------------------------------------------- | --------- |
| 0   | Descubrimiento y plan                        | COMPLETA  |
| 1   | Fundaciones del monorepo                     | COMPLETA  |
| 2   | Base de datos multi-tenant                   | COMPLETA  |
| 3   | Auth y panel base                            | COMPLETA  |
| 4   | Importación masiva CSV/Excel                 | COMPLETA  |
| 5   | Tasa BCV y portal público de pago            | COMPLETA  |
| 6   | Conciliación y notificaciones en tiempo real | COMPLETA  |
| 7   | Motor de cobranza y mensajería               | EN CURSO  |
| 8   | Dashboard financiero                         | PENDIENTE |
| 9   | Simulador y demo                             | PENDIENTE |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [x] 7.1 CRUD de reglas escalonadas (`dunning_rules`: −3, 0, +3, +7 días, canal, plantilla)
- [x] 7.2 Motor puro de evaluación (testeado): qué regla aplica a cada factura hoy, sin duplicar envíos
- [x] 7.3 Interfaz de proveedores + `SimulatedProvider`
- [x] 7.4 `EvolutionApiProvider` (WhatsApp) y `ResendProvider` (email)
- [x] 7.5 Cola con reintentos/backoff + `message_logs`
- [x] 7.6 Plantillas con variables y alerta al gerente
- [ ] 7.7 Adaptador opcional por webhook firmado + `workflows/n8n-collection.json` (hecho: `WebhookProvider` firmado + guard SSRF; falta el JSON de n8n)
- [x] 7.8 Cron `@nestjs/schedule` diario + endpoint manual de ejecución

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 66 tests
pnpm --filter @smart-collections/api examples:xlsx   # regenera examples/facturas-excel.xlsx
pnpm --filter @smart-collections/web dev   # web en :3000
pnpm dev           # shared build + api y web en paralelo
pnpm db:start      # Supabase local (API :55321, DB :55322, Studio :55323)
pnpm db:reset      # aplica migraciones + seed
pnpm db:test       # tests pgTAP (RLS, importación, pagos, historial)
pnpm setup:env     # genera apps/web/.env.local y apps/api/.env desde Supabase local
pnpm db:types      # regenera apps/web/src/lib/database.types.ts
pnpm --filter @smart-collections/shared build && pnpm --filter @smart-collections/api build && pnpm --filter @smart-collections/web build && pnpm --filter @smart-collections/web e2e   # e2e (web :3100 + api :4000; requiere db:start + seed)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
