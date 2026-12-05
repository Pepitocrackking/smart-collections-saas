# Progreso — Smart Collections SaaS

> Léelo primero tras cualquier /clear (la skill `fases` lo indica). Se actualiza en cada tarea.

**Repo:** https://github.com/Pepitocrackking/smart-collections-saas · **Rama:** main
**Fase actual:** — (proyecto completo, release v1.0.0)
**Tarea actual:** ninguna · estado: HECHA

## Siguiente paso (concreto)

El plan de 10 fases está terminado y publicado como `v1.0.0`. Ideas para una v1.1 (ver «Mejoras conocidas» en `docs/SECURITY.md`): CSP con nonce, rate limiting compartido (Redis) para varias réplicas del API, rotación del token público de una factura, MFA para `owner`, selector de organización (hoy se usa la primera membresía) y envío real con Evolution/Resend probado con cuentas del usuario.

## Último avance

2026-12-05 — **Fase 10 COMPLETA y release `v1.0.0`**: README con arquitectura (diagrama Mermaid), capturas y guía rápida; `docs/DEPLOY.md` (Supabase Cloud + Railway + Vercel) y `docs/SECURITY.md`; revisión de seguridad con correcciones (funciones de trigger sin `EXECUTE` para anon/authenticated, `helmet`, cabeceras y `no-referrer` en el portal, rate limit en `/dunning/*`, override de `uuid`) vigiladas por `security.test.sql`; Docker Compose verificado de punta a punta (login, dashboard, simulador y portal dentro de contenedores) con `SUPABASE_INTERNAL_URL`; e2e del flujo completo importar → recordar → pagar → conciliar. Verificado: 153 tests api, 73 shared, 142 asserts pgTAP, 41 e2e, lint, prettier, build.

2026-12-05 — **Fase 9 COMPLETA** (tag `fase-9`): simulador de cobranza. API `POST /dunning/simulate` (dry-run: no marca vencidas, no encola, no envía; `date` opcional ±1 año), UI «Simular ejecución diaria» en `/dashboard/cobranza` con mensajes ya renderizados y vista previa del portal del cliente en un marco de teléfono (iframe de `/pay/[token]`), y datos demo realistas (`pnpm db:demo`: org «Ferretería Industrial El Ávila», 24 deudores, ~110 facturas con 4 meses de pagos aprobados, 267 recordatorios históricos y facturas que hoy disparan cada regla). Verificado: 152 tests api, 73 shared, 137 asserts pgTAP, 40 e2e Playwright, lint, prettier, build.

2026-12-05 — **Fase 8 COMPLETA** (tag `fase-8`): dashboard con datos reales. SQL `security invoker` (`dashboard_summary/aging/recovery/projection`, `caracas_today`), 6 KPIs, gráficas Recharts de antigüedad, proyección semanal (8 semanas) y recuperación mensual con «Ver tabla» accesible, filtros de fecha (presets + rango personalizado, helpers puros en `shared/dashboard.ts`). Verificado: 73 tests shared, 137 asserts pgTAP, 7 e2e nuevos (`00-dashboard.spec.ts`), lint, prettier, build.

2026-12-05 — **Fase 7 COMPLETA** (tag `fase-7`): CRUD de reglas con vista previa, motor puro (ventana de recuperación y sin duplicados), proveedores (simulado/Evolution/Resend/webhook firmado + `workflows/n8n-collection.json`), cola con reintentos y backoff, contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, «Ejecutar ahora» e historial de envíos. Verificado: 149 tests api, 64 shared, 108 asserts pgTAP, 30 e2e Playwright, lint, prettier, build. Detalle: CRUD de reglas con vista previa, motor puro, proveedores (simulado/Evolution/Resend/webhook firmado), cola con reintentos y backoff (`message_logs`, `claim_queued_messages`), contacto del gerente y secreto del webhook protegido por columna, cron `DUNNING_CRON` + `POST /dunning/run` y `/dunning/run-all`, botón «Ejecutar ahora» e historial de envíos. Verificado con Evolution simulado (503 → reintento → enviado), 147 tests api, 108 asserts pgTAP, 30 e2e.

2026-12-05 — **Fase 6 COMPLETA** (tag `fase-6`): bandeja `/dashboard/pagos` con comprobante por URL firmada, aprobar/rechazar (`review_payment_report`: abonos parciales, tope al saldo, estado `paid`/`in_review`/`overdue`/`pending`), Supabase Realtime (aviso + contador + refresco en vivo) e historial/auditoría por factura (`invoice_events` por triggers). Verificado: 66 tests api, 58 shared, 84 asserts pgTAP, 23 e2e Playwright, lint, prettier, build.

2026-12-05 — **Fase 5 COMPLETA** (tag `fase-5`): tasa BCV (cliente DolarApi, caché diario, fallback, override manual, cron), `GET /public/invoices/:token`, página `/pay/[token]` (desglose USD/Bs, copiar datos bancarios), reporte de pago con comprobante a Storage privado (`submit_payment_report` transaccional), rate limiting por IP y por token (`@nestjs/throttler`), honeypot. Verificado: 66 tests api, 55 shared, 52 asserts pgTAP, 17 e2e Playwright, lint, prettier, build.

2026-12-05 — Tarea 5.1: módulo `exchange-rates` (cliente DolarApi con zod + timeout, caché diario en `exchange_rates`, fallback a la última tasa, override manual del día por org, `@Cron` 06:00/13:00 Caracas, `GET /exchange-rates/current`, `PUT|DELETE /exchange-rates/override`). 43 tests api verificados y probado contra Supabase local y la API real.

2026-12-05 — **Fase 4 COMPLETA** (tag `fase-4`): importación masiva CSV/Excel. API: `AuthGuard` (JWT Supabase), parser CSV/XLSX con límites (5 MB/5000 filas/50 columnas), `POST /imports/preview|validate|run`; SQL: `import_invoices` transaccional (todo o nada); web: `/dashboard/importar` (subida, mapeo autodetectado, validación por fila, importación y resumen); `examples/` con archivos estilo Saint, Odoo y Excel. Verificado: 53 tests shared, 29 api, 38 asserts pgTAP, 14 e2e Playwright, lint, prettier, build.

## Fases

| #   | Fase                                         | Estado   |
| --- | -------------------------------------------- | -------- |
| 0   | Descubrimiento y plan                        | COMPLETA |
| 1   | Fundaciones del monorepo                     | COMPLETA |
| 2   | Base de datos multi-tenant                   | COMPLETA |
| 3   | Auth y panel base                            | COMPLETA |
| 4   | Importación masiva CSV/Excel                 | COMPLETA |
| 5   | Tasa BCV y portal público de pago            | COMPLETA |
| 6   | Conciliación y notificaciones en tiempo real | COMPLETA |
| 7   | Motor de cobranza y mensajería               | COMPLETA |
| 8   | Dashboard financiero                         | COMPLETA |
| 9   | Simulador y demo                             | COMPLETA |
| 10  | Pulido y entrega                             | EN CURSO |

## Tareas de la fase actual

- [x] 10.1 README con arquitectura, capturas y guía rápida
- [x] 10.2 Docker Compose completo y `.env.example` documentados
- [x] 10.3 Tests e2e del flujo principal (importar → recordar → pagar → conciliar)
- [x] 10.4 Revisión de seguridad (secretos, RLS, rate limits, validaciones)
- [x] 10.5 Guía de despliegue y release `v1.0.0`

## Cómo correr el proyecto

```
pnpm install
pnpm lint          # eslint
pnpm format:check  # prettier
pnpm --filter @smart-collections/api dev   # API en :4000
pnpm --filter @smart-collections/api test   # 153 tests
pnpm --filter @smart-collections/shared test   # 73 tests
pnpm --filter @smart-collections/api examples:xlsx   # regenera examples/facturas-excel.xlsx
pnpm --filter @smart-collections/web dev   # web en :3000
pnpm dev           # shared build + api y web en paralelo
pnpm db:start      # Supabase local (API :55321, DB :55322, Studio :55323)
pnpm db:reset      # aplica migraciones + seed
pnpm db:demo       # (opcional) carga datos demo realistas: presentacion@smartcollections.test / Demo1234!
pnpm db:test       # tests pgTAP (RLS, importación, pagos, historial)
pnpm setup:env     # genera apps/web/.env.local, apps/api/.env y .env (docker compose) desde Supabase local
pnpm db:types      # regenera apps/web/src/lib/database.types.ts
pnpm --filter @smart-collections/shared build && pnpm --filter @smart-collections/api build && pnpm --filter @smart-collections/web build && pnpm db:reset && pnpm --filter @smart-collections/web e2e   # e2e (necesita BD recién sembrada) (web :3100 + api :4000; requiere db:start + seed)
pnpm docker:up     # web + api en Docker
```

(se amplía en la Fase 1)

## Bloqueos / pendientes del usuario

Ninguno.
