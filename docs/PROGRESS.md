# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 4 — Importación masiva CSV/Excel
**Tarea actual:** 4.2 — Mapeo de columnas en UI + vista previa · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 4, tarea 4.2: en la web, página `/dashboard/importar` (enlace en el sidebar): subir archivo → `POST {API_URL}/imports/preview` (multipart, campo `file`, cabecera `Authorization: Bearer <access_token de Supabase>`; hay que llamarlo desde el navegador o un route handler, la URL pública del API es `NEXT_PUBLIC_API_URL`/`API_INTERNAL_URL`) → mostrar vista previa + selects de mapeo de columnas (deudor, tax_id, email, teléfono, nº factura, monto, moneda, emisión, vencimiento, descripción) con autodetección por nombre de cabecera. Tipos y límites en `packages/shared/src/imports.ts` (`IMPORT_LIMITS`, `ImportPreviewResponse`). El mapeo viaja luego con el archivo a `POST /imports/run` (tareas 4.3/4.4: validación fila a fila, dedup por `invoice_number`, importación transaccional).

## Último avance

2026-12-05 — Tarea 4.1 HECHA: módulo `imports` en el API (`AuthGuard` con JWT de Supabase + org derivada de la membresía, `SupabaseService` service-role, parser CSV/XLSX con detección de delimitador/BOM, límites 5 MB / 5000 filas / 50 columnas, `POST /imports/preview`; viewer → 403). 16 tests api en verde + prueba real contra Supabase local (201/401/403).
2026-12-05 — **Fase 3 COMPLETA** (tag `fase-3`).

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
- [ ] 4.2 Mapeo de columnas en UI + vista previa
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
pnpm --filter @smart-collections/web build && pnpm --filter @smart-collections/web e2e   # e2e (puerto 3100, requiere db:start + seed)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
