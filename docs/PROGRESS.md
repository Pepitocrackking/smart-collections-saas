# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 4 — Importación masiva CSV/Excel
**Tarea actual:** 4.3 — Validación fila a fila y deduplicación · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 4, tarea 4.3: en el API, `POST /imports/validate` (multipart: `file` + campo `mapping` JSON = `ColumnMapping` de `packages/shared/src/imports.ts`). Reutiliza `parseTabularFile` y devuelve por fila: datos normalizados (teléfono con `normalizePhone`, monto con coma/punto decimal, fecha ISO desde `YYYY-MM-DD`/`DD/MM/YYYY`/serial Excel) o lista de errores por campo; marca duplicados dentro del archivo y contra `invoices.invoice_number` existentes de la org (service role, filtrando por `org_id` del guard). Definir en `shared` el esquema de fila (`importRowSchema`) y la respuesta (`ImportValidationResponse`: filas ok / duplicadas / con error + conteos). La web (`components/import-wizard.tsx`, botón "Validar datos" aún sin acción) llama vía un route handler nuevo `app/api/imports/validate/route.ts` (igual que `preview`) y muestra el resumen y la tabla de errores por fila. La importación real es la 4.4.

## Último avance

2026-12-05 — Tarea 4.2 HECHA: página `/dashboard/importar` (sidebar "Importar", solo owner/admin), subida → route handler `/api/imports/preview` (reenvía al API con el JWT) → vista previa + selects de mapeo con autodetección (`autoDetectMapping` en shared, 16 tests shared). Playwright ahora levanta también el API (`apps/web/playwright.config.ts`, CI compila el api); 11 e2e en verde. Fix: `incremental` fuera del tsconfig del api (`nest build` no emitía `dist`).
2026-12-05 — Tarea 4.1 HECHA (módulo `imports`, AuthGuard, parser, `POST /imports/preview`).

## Fases

| #   | Fase                                         | Estado    |
| --- | -------------------------------------------- | --------- |
| 0   | Descubrimiento y plan                        | COMPLETA  |
| 1   | Fundaciones del monorepo                     | COMPLETA  |
| 2   | Base de datos multi-tenant                   | COMPLETA  |
| 3   | Auth y panel base                            | COMPLETA  |
| 4   | Importación masiva CSV/Excel                 | EN CURSO  |
| 5   | Tasa BCV y portal público de pago            | PENDIENTE |
| 6   | Conciliación y notificaciones en tiempo real | PENDIENTE |
| 7   | Motor de cobranza y mensajería               | PENDIENTE |
| 8   | Dashboard financiero                         | PENDIENTE |
| 9   | Simulador y demo                             | PENDIENTE |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [x] 4.1 Parser CSV/XLSX en el API (con límites de tamaño)
- [x] 4.2 Mapeo de columnas en UI + vista previa
- [ ] 4.3 Validación fila a fila, deduplicación por número de factura
- [ ] 4.4 Importación transaccional y resumen (creadas / omitidas / con error)
- [ ] 4.5 Archivos de ejemplo + tests

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 16 tests (parser + endpoint)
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
