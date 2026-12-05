# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** 1 — Fundaciones del monorepo
**Tarea actual:** 1.2 — apps/api: NestJS + schedule + /health · estado: PENDIENTE

## Siguiente paso (concreto)

Tarea 1.2: crear `apps/api` (NestJS + `@nestjs/schedule`, puerto `API_PORT`=4000, CORS a `WEB_ORIGIN`) con endpoint `GET /health`, scripts `build`/`test`/`typecheck`, un test del health, y que extienda `tsconfig.base.json`. Ojo: pnpm 12 puede pedir aprobar scripts de build (`pnpm approve-builds`) y Nest usa CommonJS (ajustar `module`/`moduleResolution` en su tsconfig).

## Último avance

2026-12-05 — Tarea 1.1 hecha: workspace pnpm, tsconfig.base, eslint (flat) + prettier, editorconfig, `.env.example`. `pnpm lint` y `pnpm format:check` pasan.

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
- [ ] 1.2 apps/api: NestJS + schedule + /health
- [ ] 1.3 apps/web: Next.js + Tailwind + página base
- [ ] 1.4 packages/shared: tipos y zod
- [ ] 1.5 supabase init + docker-compose + scripts raíz
- [ ] 1.6 GitHub Actions (install, lint, build, test)

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
