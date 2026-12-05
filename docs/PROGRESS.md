# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 9 — Simulador y demo
**Tarea actual:** 9.1 — Modo dry-run del motor · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 9, tarea 1: modo «dry-run» del motor de cobranza (`apps/api/src/dunning/`): reutilizar la evaluación pura (`packages/shared/src/dunning.ts`) y renderizar las plantillas **sin encolar ni enviar** (nada en `message_logs`); endpoint `POST /dunning/simulate` (owner/admin, su org) que devuelva los mensajes que saldrían hoy (factura, deudor, canal, destinatario, texto renderizado, regla). Luego 9.2 UI del simulador (botón «Simular ejecución diaria» en `/dashboard/cobranza`), 9.3 vista previa del portal del cliente (iframe/ruta de `/pay/[token]` de la factura elegida), 9.4 datos demo realistas + usuario demo (seed con pagos aprobados en meses pasados para que la gráfica de recuperación tenga historia: `payment_reports` aprobados con `reviewed_at` anteriores y `amount_approved_usd`).

## Último avance

2026-12-05 — **Fase 8 COMPLETA** (tag `fase-8`): dashboard con datos reales. SQL `security invoker` (`dashboard_summary/aging/recovery/projection`, `caracas_today`), 6 KPIs, gráficas Recharts de antigüedad, proyección semanal (8 semanas) y recuperación mensual con «Ver tabla» accesible, filtros de fecha (presets + rango personalizado, helpers puros en `shared/dashboard.ts`). Verificado: 73 tests shared, 137 asserts pgTAP, 7 e2e nuevos (`00-dashboard.spec.ts`), lint, prettier, build.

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
| 8   | Dashboard financiero                         | COMPLETA  |
| 9   | Simulador y demo                             | EN CURSO  |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [ ] 9.1 Modo dry-run del motor (no envía, devuelve vista previa)
- [ ] 9.2 UI del simulador con lista de mensajes renderizados
- [ ] 9.3 Vista previa del portal del cliente desde el simulador
- [ ] 9.4 Datos demo realistas + usuario demo

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 149 tests
pnpm --filter @smart-collections/shared test   # 73 tests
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
