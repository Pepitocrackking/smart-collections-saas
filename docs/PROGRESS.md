# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 5 — Tasa BCV y portal público de pago
**Tarea actual:** 5.4 — Reporte de pago + comprobante · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 5, tarea 2: módulo `apps/api/src/portal/` con `GET /public/invoices/:token` (sin `AuthGuard`; acceso con service role por `invoices.public_token`, 64 hex; valida formato antes de consultar). Devuelve solo lo necesario: nº de factura, deudor (nombre), monto USD, pagado, saldo, vencimiento, estado efectivo, datos de pago de la org (`organizations.payment_methods_info`, nombre de la org) y tasa vigente vía `ExchangeRatesService.getCurrent(orgId)` con el equivalente en Bs (`usdToBs` de shared). Nunca expongas `id`, `org_id`, teléfono/correo ni notas. 404 genérico si el token no existe. Tipos de respuesta en `packages/shared`. Luego 5.3 (`/pay/[token]`), 5.4 (reporte de pago + comprobante) y 5.5 (rate limiting).

## Último avance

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
| 5   | Tasa BCV y portal público de pago            | EN CURSO  |
| 6   | Conciliación y notificaciones en tiempo real | PENDIENTE |
| 7   | Motor de cobranza y mensajería               | PENDIENTE |
| 8   | Dashboard financiero                         | PENDIENTE |
| 9   | Simulador y demo                             | PENDIENTE |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [x] 5.1 Servicio de tasa BCV (API pública, caché diario, fallback + override manual)
- [x] 5.2 Endpoint público por token (solo lectura de lo necesario)
- [x] 5.3 Página `/pay/[token]` con desglose, métodos de pago y botón copiar
- [ ] 5.4 Formulario de reporte de pago + subida de comprobante a Storage privado
- [ ] 5.5 Rate limiting y protección anti-abuso del portal

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 43 tests
pnpm --filter @smart-collections/api examples:xlsx   # regenera examples/facturas-excel.xlsx
pnpm --filter @smart-collections/web dev   # web en :3000
pnpm dev           # shared build + api y web en paralelo
pnpm db:start      # Supabase local (API :55321, DB :55322, Studio :55323)
pnpm db:reset      # aplica migraciones + seed
pnpm db:test       # tests pgTAP de RLS
pnpm setup:env     # genera apps/web/.env.local y apps/api/.env desde Supabase local
pnpm db:types      # regenera apps/web/src/lib/database.types.ts
pnpm --filter @smart-collections/shared build && pnpm --filter @smart-collections/api build && pnpm --filter @smart-collections/web build && pnpm --filter @smart-collections/web e2e   # e2e (web :3100 + api :4000; requiere db:start + seed)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
