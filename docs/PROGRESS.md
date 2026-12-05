# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 8 — Dashboard financiero
**Tarea actual:** 8.1 — Consultas/vistas SQL · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 8, tarea 1: consultas/vistas SQL para las 4 métricas del dashboard (decisión 6 de `docs/DECISIONS.md`), en una migración nueva `supabase/migrations/20261205000011_dashboard_views.sql`, con `security_invoker = true` (las vistas respetan RLS: cada org ve lo suyo) y pgTAP en `supabase/tests/database/dashboard.test.sql`: (1) **total por cobrar** = Σ(`amount_usd − amount_paid_usd`) de facturas no pagadas; (2) **cartera vencida y aging** 0-30 / 31-60 / 61-90 / +90 días (usa `due_date` contra el día de Caracas: `(now() at time zone 'America/Caracas')::date`; mismas fronteras que `agingBucket` de `packages/shared/src/domain.ts`); (3) **recuperación mensual** = cobrado en el mes (suma de `payment_reports.amount_approved_usd` aprobados por mes de `reviewed_at`) ÷ facturado/vencido del mes (define la fórmula en DECISIONS.md: p. ej. cobrado en el mes / saldo pendiente al inicio del mes + facturas emitidas); (4) **proyección semanal** = saldo por cobrar agrupado por semana de vencimiento (próximas 8 semanas + «ya vencido»). Expón funciones `dashboard_summary(p_from date, p_to date)` etc. para los filtros de fecha de 8.5. Luego 8.2 KPIs (`apps/web/src/app/dashboard/page.tsx`, hoy calcula en memoria), 8.3 gráfica de aging y 8.4 proyección con **Recharts** (añadir dependencia y leer la skill `dataviz` antes de escribir código de gráficas), 8.5 recuperación mensual + filtros de fecha, e2e en `apps/web/e2e/dashboard.spec.ts`.

## Último avance

2026-12-05 — **Fase 7 COMPLETA** (tag `fase-7`): CRUD de reglas con vista previa, motor puro (ventana de recuperación y sin duplicados), proveedores (simulado/Evolution/Resend/webhook firmado + `workflows/n8n-collection.json`), cola con reintentos y backoff, contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, «Ejecutar ahora» e historial de envíos. Verificado: 149 tests api, 64 shared, 108 asserts pgTAP, 30 e2e Playwright, lint, prettier, build. Detalle: CRUD de reglas con vista previa, motor puro, proveedores (simulado/Evolution/Resend/webhook firmado), cola con reintentos y backoff (`message_logs`, `claim_queued_messages`), contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, botón «Ejecutar ahora» e historial de envíos. Verificado con Evolution simulado (503 → reintento → enviado), 147 tests api, 108 asserts pgTAP, 30 e2e.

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
| 7   | Motor de cobranza y mensajería               | COMPLETA  |
| 8   | Dashboard financiero                         | EN CURSO  |
| 9   | Simulador y demo                             | PENDIENTE |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [ ] 8.1 Consultas/vistas SQL: total por cobrar, aging, recuperación mensual, proyección semanal
- [ ] 8.2 KPIs principales
- [ ] 8.3 Gráfica de antigüedad de saldos (Recharts)
- [ ] 8.4 Gráfica de proyección de flujo de caja
- [ ] 8.5 Tasa de recuperación mensual + filtros de fecha

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 149 tests
pnpm --filter @smart-collections/api examples:xlsx   # regenera examples/facturas-excel.xlsx
pnpm --filter @smart-collections/web dev   # web en :3000
pnpm dev           # shared build + api y web en paralelo
pnpm db:start      # Supabase local (API :55321, DB :55322, Studio :55323)
pnpm db:reset      # aplica migraciones + seed
pnpm db:test       # tests pgTAP (RLS, importación, pagos, historial)
pnpm setup:env     # genera apps/web/.env.local y apps/api/.env desde Supabase local
pnpm db:types      # regenera apps/web/src/lib/database.types.ts
pnpm --filter @smart-collections/shared build && pnpm --filter @smart-collections/api build && pnpm --filter @smart-collections/web build && pnpm db:reset && pnpm --filter @smart-collections/web e2e   # e2e (necesita BD recién sembrada) (web :3100 + api :4000; requiere db:start + seed)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
