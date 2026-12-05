# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 1 — Fundaciones del monorepo
**Tarea actual:** 1.3 — apps/web: Next.js + Tailwind + página base · estado: PENDIENTE

## Siguiente paso (concreto)

Tarea 1.3: crear `apps/web` (Next.js App Router + TypeScript + Tailwind, puerto 3000, UI en español) con página base que consulte `NEXT_PUBLIC_API_URL/health`. Scripts `build`/`typecheck`/`lint`. Extender `tsconfig.base.json` solo donde Next lo permita.

## Último avance

2026-12-05 — Tarea 1.2 hecha: `apps/api` con NestJS 11 + schedule + `GET /health`; typecheck, test, build y arranque real verificados.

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
- [ ] 1.3 apps/web: Next.js + Tailwind + página base
- [ ] 1.4 packages/shared: tipos y zod
- [ ] 1.5 supabase init + docker-compose + scripts raíz
- [ ] 1.6 GitHub Actions (install, lint, build, test)

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
