# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 1 — Fundaciones del monorepo
**Tarea actual:** 1.1 — Workspace pnpm, tsconfig base, eslint/prettier, .gitignore, .env.example · estado: PENDIENTE

## Siguiente paso (concreto)
Empezar la tarea 1.1 de `docs/PLAN.md`: crear `package.json` raíz con pnpm workspaces (`apps/*`, `packages/*`), `pnpm-workspace.yaml`, `tsconfig.base.json`, config de eslint/prettier y `.env.example`. Entorno verificado: Node 24, npm 11, pnpm 12, Docker 29 y Supabase CLI vía `npx supabase` disponibles.

## Último avance
2026-12-05 — Fase 0 completa: preguntas resueltas (`docs/DECISIONS.md`), plan escrito (`docs/PLAN.md`), skill `fases` creada, repo inicializado.

## Fases
| # | Fase | Estado |
|---|------|--------|
| 0 | Descubrimiento y plan | COMPLETA |
| 1 | Fundaciones del monorepo | PENDIENTE |
| 2 | Base de datos multi-tenant | PENDIENTE |
| 3 | Auth y panel base | PENDIENTE |
| 4 | Importación masiva CSV/Excel | PENDIENTE |
| 5 | Tasa BCV y portal público de pago | PENDIENTE |
| 6 | Conciliación y notificaciones en tiempo real | PENDIENTE |
| 7 | Motor de cobranza y mensajería | PENDIENTE |
| 8 | Dashboard financiero | PENDIENTE |
| 9 | Simulador y demo | PENDIENTE |
| 10 | Pulido y entrega | PENDIENTE |

## Tareas de la fase actual
- [ ] 1.1 Workspace pnpm, tsconfig base, eslint/prettier, .gitignore, .env.example
- [ ] 1.2 apps/api: NestJS + schedule + /health
- [ ] 1.3 apps/web: Next.js + Tailwind + página base
- [ ] 1.4 packages/shared: tipos y zod
- [ ] 1.5 supabase init + docker-compose + scripts raíz
- [ ] 1.6 GitHub Actions (install, lint, build, test)

## Cómo correr el proyecto
(se completa en la Fase 1)

## Bloqueos / pendientes del usuario
Ninguno.
