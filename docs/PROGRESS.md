# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 4 — Importación masiva CSV/Excel
**Tarea actual:** 4.4 — Importación transaccional y resumen · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 4, tarea 4.4: `POST /imports/run` en el API (misma entrada que `/imports/validate`: `file` + `mapping`). Re-valida en servidor con `ImportsService.validate()` (devuelve `valid: ValidatedRow[]` con `data: ImportRowData`) — nunca confíes en una validación previa del cliente. Importación **transaccional**: crear una función SQL `import_invoices(p_org uuid, p_rows jsonb)` (migración nueva `supabase/migrations/2026120500000X_import_invoices.sql`, `security definer`, solo ejecutable por service role) que en una sola transacción hace upsert de deudores (clave: `tax_id` si viene, si no `whatsapp_phone`+`name` dentro de la org; ojo al índice único `debtors_org_tax_id_uidx`) e inserta las facturas (`unique (org_id, invoice_number)`), y devuelve conteos (deudores creados/reutilizados, facturas creadas). Llamarla con `supabase.admin.rpc(...)` en lotes razonables (o una sola llamada ≤5000 filas). Respuesta: `ImportRunResponse` en shared = `{ created, debtorsCreated, debtorsReused, skipped: {errors, duplicatesInFile, alreadyExist}, issues }`. Web: botón "Importar N facturas" tras validar (route handler `app/api/imports/run/route.ts` + `forwardToApi`), pantalla de resumen con enlace a `/dashboard/facturas`; e2e que importa un CSV y verifica que aparecen las facturas. Test pgTAP/SQL de la función si es viable. Probar rol viewer → 403 y que la org nunca viene del cliente.

## Último avance

2026-12-05 — Tarea 4.3 HECHA: validación fila a fila. `shared/import-rows.ts` (`parseAmount` 1.234,56/1,234.56, `parseFlexibleDate` ISO/DD-MM-AAAA/serial Excel, `normalizeImportRow` con todos los errores por campo, `applyMapping`, `columnMappingSchema`); API `POST /imports/validate` (`import-validation.ts` puro + `ImportsService` consulta existentes por org); web: botón "Validar datos" → resumen + tabla de problemas por fila. 52 tests shared, 22 api, 12 e2e en verde.
2026-12-05 — Tarea 4.2 HECHA (página de importación, vista previa y mapeo). 4.1 HECHA (parser + preview).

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
