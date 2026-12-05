# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 7 — Motor de cobranza y mensajería
**Tarea actual:** 7.1 — CRUD de reglas escalonadas · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 7, tarea 1: CRUD de reglas escalonadas de cobranza en `/dashboard/cobranza` (nueva entrada en `apps/web/src/components/sidebar.tsx`), sobre la tabla `dunning_rules` (`name`, `days_offset` −60..365, `channel` whatsapp|email, `template`, `notify_manager`, `active`; único `(org_id, days_offset, channel)`; el seed trae 4 reglas con variables `{{deudor}} {{factura}} {{monto}} {{vencimiento}} {{dias_vencida}} {{link}}`). Patrón a seguir: `apps/web/src/lib/debtor-actions.ts` + `components/debtor-form.tsx` (Server Actions + `parseForm` con zod de `packages/shared`; escritura solo owner/admin vía RLS; viewer solo lee). Añade `dunningRuleInputSchema` en `packages/shared/src/schemas.ts` (valida que la plantilla solo use variables conocidas y que `notify_manager` solo se use con plantillas internas), lista con activar/desactivar, crear, editar y eliminar, e2e en `apps/web/e2e/cobranza.spec.ts`. Luego 7.2 (motor puro `packages/shared`/API testeado), 7.3 (proveedores + `SimulatedProvider`), 7.4 (Evolution API + Resend), 7.5 (cola con reintentos), 7.6 (plantillas + alerta al gerente), 7.7 (webhook firmado + `workflows/n8n-collection.json`) y 7.8 (cron + endpoint manual).

## Último avance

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

- [ ] 7.1 CRUD de reglas escalonadas (`dunning_rules`: −3, 0, +3, +7 días, canal, plantilla)
- [ ] 7.2 Motor puro de evaluación (testeado): qué regla aplica a cada factura hoy, sin duplicar envíos
- [ ] 7.3 Interfaz de proveedores + `SimulatedProvider`
- [ ] 7.4 `EvolutionApiProvider` (WhatsApp) y `ResendProvider` (email)
- [ ] 7.5 Cola con reintentos/backoff + `message_logs`
- [ ] 7.6 Plantillas con variables y alerta al gerente
- [ ] 7.7 Adaptador opcional por webhook firmado + `workflows/n8n-collection.json`
- [ ] 7.8 Cron `@nestjs/schedule` diario + endpoint manual de ejecución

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
