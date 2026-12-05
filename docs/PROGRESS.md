# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 1 — Fundaciones del monorepo
**Tarea actual:** 1.6 — GitHub Actions (install, lint, build, test) · estado: PENDIENTE

## Siguiente paso (concreto)

Tarea 1.6: crear `.github/workflows/ci.yml` (checkout, pnpm 12.14.0, Node 24, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`, `pnpm build`, `pnpm test`; el build va antes del test porque api/web usan `packages/shared` compilado). Verificar con `gh run watch` tras el push. Luego cierre de fase 1 (criterio en PLAN.md) y tag `fase-1`.

## Último avance

2026-12-05 — Tarea 1.5 hecha: `supabase init`, `docker-compose.yml` + `Dockerfile`, scripts raíz (`dev`, `db:*`, `docker:*`). Verificado: `supabase start` + `db reset`, y `docker compose up` con web y api operativas.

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
- [ ] 1.6 GitHub Actions (install, lint, build, test)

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
