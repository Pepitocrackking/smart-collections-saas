# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 4 — Importación masiva CSV/Excel
**Tarea actual:** 4.5 — Archivos de ejemplo + tests · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 4, tarea 4.5 (última): crear `examples/` con archivos de ejemplo reales para probar la importación: `examples/saint-facturas.csv` (estilo Saint: `;` como separador, fechas DD/MM/AAAA, montos `1.234,56`), `examples/odoo-facturas.csv` (cabeceras en inglés, fechas ISO) y `examples/facturas.xlsx` (generado con `exceljs`; script `scripts/gen-example-xlsx.mjs` o similar), cada uno con algunas filas inválidas/duplicadas a propósito. Añadir tests que los usen: en api (`apps/api/src/imports/examples.spec.ts`: parsear cada archivo, `autoDetectMapping` debe resolver los 5 obligatorios y `validateTable` debe dar los conteos esperados) y un e2e que suba uno de ellos. Documentar en un `examples/README.md` cómo usarlos. Luego **cierre de Fase 4**: verificar criterio de PLAN.md (subir archivo de ejemplo → deudores+facturas con reporte de errores por fila), build + lint + format + tests (shared, api, db:test, e2e), marcar fase COMPLETA, tag `fase-4`, y dejar como siguiente paso la Fase 5 / tarea 1 (servicio de tasa BCV).

## Último avance

2026-12-05 — Tarea 4.4 HECHA: importación transaccional. Migración `20261205000005_import_invoices.sql` (función `import_invoices(p_org, p_rows)` security definer, solo service_role; reutiliza deudores por RIF o nombre+teléfono, omite facturas existentes, todo-o-nada), `POST /imports/run` (re-valida en servidor, org del guard), web: botón "Importar N facturas" + pantalla de resumen. 14 asserts pgTAP nuevos (`import.test.sql`), 26 tests api, 13 e2e en verde.
2026-12-05 — Tareas 4.1 a 4.3 HECHAS (parser, mapeo en UI, validación fila a fila).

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
- [x] 4.3 Validación fila a fila, deduplicación por número de factura
- [x] 4.4 Importación transaccional y resumen (creadas / omitidas / con error)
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
