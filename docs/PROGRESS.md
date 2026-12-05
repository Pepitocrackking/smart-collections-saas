# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 3 — Auth y panel base
**Tarea actual:** 3.1 — Supabase Auth en web · estado: EN CURSO

## Siguiente paso (concreto)

Fase 3: instalar `@supabase/ssr` y `@supabase/supabase-js` en `apps/web`; clientes server/browser, middleware de sesión (en Next 16 se llama `proxy.ts`), login/registro/logout. Supabase local ya con seed: usuario `demo@smartcollections.test` / `Demo1234!` (owner de Distribuidora Andina), `viewer@...` y `otro@...` (org Delta).

## Último avance

2026-12-05 — **Fase 2 COMPLETA** (tag `fase-2`): 4 migraciones (tablas, índices/triggers, RLS, storage), seed demo y 24 tests pgTAP de aislamiento (`pnpm db:test`) en verde; job `database` en CI.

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

- [ ] 3.1 Supabase Auth en web (login/registro/logout, middleware)
- [ ] 3.2 Onboarding: crear organización + datos de pago
- [ ] 3.3 Layout del dashboard
- [ ] 3.4 CRUD de deudores
- [ ] 3.5 CRUD de facturas
- [ ] 3.6 Configuración de la organización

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
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
