# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 5 — Tasa BCV y portal público de pago
**Tarea actual:** 5.1 — Servicio de tasa BCV · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 5, tarea 1: servicio de tasa BCV en el API (`apps/api/src/exchange-rates/`): cliente HTTP a `BCV_RATE_API_URL` (por defecto `https://ve.dolarapi.com/v1/dolares/oficial`, ver `.env.example`; usa `fetch` nativo con timeout y valida la respuesta con zod), caché diario en la tabla `exchange_rates` (fila global `org_id is null`, índice único por `rate_date`; solo escribe el service role), fallback a la última tasa guardada si la API externa falla, y override manual por organización (`exchange_rates.org_id = <org>`, lo fija un owner/admin vía `PUT /exchange-rates/override` con `AuthGuard` existente en `apps/api/src/auth/auth.guard.ts`). Un `@Cron` diario refresca la tasa y `GET /exchange-rates/current` devuelve la vigente para la org (override > global de hoy > última conocida). Tests unitarios con `fetch` simulado (éxito, caída de la API, respuesta inválida, override). Revisa primero las columnas reales de `exchange_rates` en `supabase/migrations/20261205000001_schema_base.sql`. Luego tareas 5.2 (endpoint público por token), 5.3 (`/pay/[token]`), 5.4 (reporte de pago + comprobante) y 5.5 (rate limiting).

## Último avance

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

- [ ] 5.1 Servicio de tasa BCV (API pública, caché diario, fallback + override manual)
- [ ] 5.2 Endpoint público por token (solo lectura de lo necesario)
- [ ] 5.3 Página `/pay/[token]` con desglose, métodos de pago y botón copiar
- [ ] 5.4 Formulario de reporte de pago + subida de comprobante a Storage privado
- [ ] 5.5 Rate limiting y protección anti-abuso del portal

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 29 tests (importación)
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
