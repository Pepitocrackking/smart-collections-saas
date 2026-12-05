# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 4 — Importación masiva CSV/Excel
**Tarea actual:** 4.1 — Parser CSV/XLSX en el API · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 4, tarea 4.1: en `apps/api` agregar módulo `imports` con parser CSV/XLSX (límite de tamaño y de filas), endpoint `POST /imports/preview` (multipart, autenticado con el JWT de Supabase del usuario → derivar org) que devuelva cabeceras + primeras filas. Falta aún en el API: validar JWT de Supabase (guard) y cliente Supabase (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ya están en `apps/api/.env` vía `pnpm setup:env`). El mapeo de columnas y la vista previa van en la web (`/dashboard/importar`).

## Último avance

2026-12-05 — **Fase 3 COMPLETA** (tag `fase-3`): Auth (login/registro/logout + `proxy.ts`), onboarding de organización, layout con sidebar, CRUD de deudores y facturas (estado efectivo, enlace de pago, marcar pagada), configuración. 8 tests e2e Playwright + 11 unitarios de shared en verde.

## Fases

| #   | Fase                                         | Estado    |
| --- | -------------------------------------------- | --------- |
| 0   | Descubrimiento y plan                        | COMPLETA  |
| 1   | Fundaciones del monorepo                     | PENDIENTE |
| 2   | Base de datos multi-tenant                   | PENDIENTE |
| 3   | Auth y panel base                            | PENDIENTE |
| 4   | Importación masiva CSV/Excel                 | PENDIENTE |
| 5   | Tasa BCV y portal público de pago            | PENDIENTE |
| 6   | Conciliación y notificaciones en tiempo real | PENDIENTE |
| 7   | Motor de cobranza y mensajería               | PENDIENTE |
| 8   | Dashboard financiero                         | PENDIENTE |
| 9   | Simulador y demo                             | PENDIENTE |
| 10  | Pulido y entrega                             | PENDIENTE |

## Tareas de la fase actual

- [ ] 4.1 Parser CSV/XLSX en el API (con límites de tamaño)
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
pnpm --filter @smart-collections/api test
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
