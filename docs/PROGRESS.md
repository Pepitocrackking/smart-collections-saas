# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 2 — Base de datos multi-tenant
**Tarea actual:** 2.1 — Migración con tablas base · estado: PENDIENTE

## Siguiente paso (concreto)

Fase 2, tarea 2.1: `npx supabase migration new schema_base` y escribir en `supabase/migrations/` las tablas `organizations`, `organization_members` (roles owner/admin/viewer), `debtors`, `invoices`, `payment_reports`, `dunning_rules`, `message_logs`, `exchange_rates` (modelo del manual §5 + las adicionales de DECISIONS.md). Verificar con `pnpm db:start && pnpm db:reset`. Recordar: puertos 553xx; `pnpm db:stop` al terminar.

## Último avance

2026-12-05 — **Fase 1 COMPLETA** (tag `fase-1`). Tarea 1.6: CI en GitHub Actions (lint, format, build, typecheck, test) en verde.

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

- [x] 1.1 Workspace pnpm, tsconfig base, eslint/prettier, .gitignore, .env.example
- [x] 1.2 apps/api: NestJS + schedule + /health
- [x] 1.3 apps/web: Next.js + Tailwind + página base
- [x] 1.4 packages/shared: tipos y zod
- [x] 1.5 supabase init + docker-compose + scripts raíz
- [x] 1.6 GitHub Actions (install, lint, build, test)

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
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
