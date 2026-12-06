# Smart Collections

**Cobranza inteligente y recordatorios de pago** — un micro-SaaS multi-organización para negocios que venden a crédito (en Venezuela: precios en USD, pago en bolívares). Importas tus cuentas por cobrar, el sistema **recuerda solo** a cada deudor por WhatsApp o correo con una cadencia escalonada, el cliente **paga desde un enlace** sin crear cuenta (con el monto en Bs. a tasa BCV), y tú **concilias el comprobante con un clic**.

![Dashboard financiero](docs/img/dashboard.png)

## Qué hace

| Módulo                     | Detalle                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Importación masiva**     | CSV/Excel (estilo Saint, Odoo o libre) con mapeo de columnas autodetectado, validación fila a fila, deduplicación y carga transaccional (todo o nada)                                                                    |
| **Portal de pago público** | `/pay/[token]`: desglose USD/Bs a tasa BCV, datos de Pago Móvil/Zelle/transferencia con botón «copiar» y reporte de pago con comprobante. Sin registro                                                                   |
| **Tasa BCV**               | Automática (API pública, caché diario, fallback a la última conocida) con _override_ manual del día                                                                                                                      |
| **Conciliación**           | Bandeja de comprobantes (URL firmada), aprobar/rechazar, pagos parciales, aviso y contador casi en tiempo real (sondeo cada 4 s) e historial de auditoría                                                                |
| **Motor de cobranza**      | Reglas escalonadas (−3, 0, +3, +7 días…), plantillas con variables, alerta al gerente, cola con reintentos y backoff, cron diario                                                                                        |
| **Mensajería**             | Proveedor **simulado** por defecto; **Evolution API** (WhatsApp), **Resend** (correo) o **webhook firmado** (adaptador n8n opcional). Sin depender de n8n                                                                |
| **Dashboard financiero**   | Total por cobrar, cartera vencida y antigüedad (0-30/31-60/61-90/+90), proyección de cobros por semana y tasa de recuperación mensual, con filtros de fecha                                                              |
| **Cuentas y seguridad**    | Recuperación de contraseña y verificación de correo, verificación en dos pasos (TOTP + códigos de respaldo), límite de intentos, enlaces de pago regenerables, CSP con nonce y rate limiting compartido (Redis opcional) |
| **Simulador**              | «Simular ejecución diaria»: ve los mensajes que saldrían hoy (o en otra fecha) sin enviar nada, y el portal tal como lo ve tu cliente                                                                                    |

|                                                         |                                                 |
| ------------------------------------------------------- | ----------------------------------------------- |
| ![Simulador de cobranza](docs/img/simulador.png)        | ![Portal del cliente](docs/img/portal.png)      |
| _Simulador: mensajes del día y vista previa del portal_ | _Portal público (móvil): desglose en USD y Bs._ |

## Arquitectura

```mermaid
flowchart LR
  subgraph Cliente
    B[Navegador del gerente]
    C[Navegador del deudor<br/>/pay/token]
  end
  subgraph Monorepo
    W[apps/web<br/>Next.js 16 · React 19 · Tailwind 4 · Better Auth]
    A[apps/api<br/>NestJS 11 · cron · colas]
    S[packages/shared<br/>zod · dominio · plantillas]
    D[packages/db<br/>Drizzle · withUser · RLS]
    ST[packages/storage<br/>disco local · S3/R2]
  end
  subgraph Datos
    DB[(Neon · Postgres<br/>RLS + auth.*)]
    R2[(R2 / S3<br/>comprobantes privados)]
  end
  B -->|sesión por cookie| W
  C --> W
  W -->|withUser: rol authenticated<br/>RLS por organización| DB
  W -->|route handlers + token de sesión| A
  A -->|conexión del propietario| DB
  A --> R2
  W -->|URL firmada 60 s| R2
  B -.sondeo 4 s.-> W
  A -->|WhatsApp / correo / webhook| M[(Evolution · Resend · n8n)]
  A -->|tasa| BCV[(DolarApi BCV)]
  W -.usa.-> S
  A -.usa.-> S
  W -.usa.-> D
  A -.usa.-> D
  W -.usa.-> ST
  A -.usa.-> ST
```

- **`apps/web`** — panel y portal. Server Components y Server Actions; las páginas consultan Postgres con `withUser` (la transacción corre con el rol `authenticated` y el usuario de la sesión, así que RLS aísla por organización). La sesión (Better Auth) vive en una cookie y en `auth.sessions`; el navegador no recibe credenciales de base de datos.
- **`apps/api`** — todo lo que necesita privilegios o trabajo en segundo plano: importación, tasa BCV, portal público (conexión del propietario), motor de cobranza, cola de mensajes y crons.
- **`packages/shared`** — tipos, esquemas zod, lógica pura (antigüedad de saldos, plantillas, rangos del dashboard, normalización de teléfonos) usada por web y API y cubierta con tests.
- **`packages/db`** — esquema Drizzle, `createDb` (`admin` = propietario, `withUser` = usuario con RLS) y `pgError`. **`packages/storage`** — comprobantes en disco local o S3/R2.
- **`db/`** — migraciones SQL (plataforma/roles, esquema, RLS, funciones transaccionales, vistas del dashboard), seed de pruebas, tests pgTAP, datos demo y el contenedor Postgres 17 + pgTAP.

**Decisiones de diseño que importan** (todas razonadas en [`docs/DECISIONS.md`](docs/DECISIONS.md)):

- **Multi-tenant a prueba de errores**: RLS en todas las tablas _y_ llaves foráneas compuestas `(id, org_id)` que hacen imposible mezclar organizaciones aunque una política fallara.
- **El portal no abre RLS**: el acceso por token pasa por el API con la conexión del propietario; el token (64 hex) es inmutable y se limita por IP y por token.
- **La lógica de negocio crítica vive en SQL transaccional** (`import_invoices`, `submit_payment_report`, `review_payment_report`, `enqueue_messages`) para que no haya estados a medias ni condiciones de carrera.
- **Un solo motor, dos usos**: la ejecución real y el simulador usan la misma evaluación pura; el simulador no escribe nada.

## Flujo principal

```
Importar facturas ─▶ Motor de cobranza (cron 8:00 Caracas) ─▶ Mensaje con enlace /pay/token
                                                                         │
Dashboard ◀─ Conciliar (aprobar/rechazar) ◀─ Cliente reporta pago + comprobante
```

## Inicio rápido

Requisitos: **Node 20+**, **pnpm 12** (`npm i -g pnpm`), **Docker** (para el Postgres local) y, opcional, `gh`. En producción: una base **Neon** (ver [`docs/DEPLOY.md`](docs/DEPLOY.md)).

```bash
git clone https://github.com/Pepitocrackking/smart-collections-saas.git
cd smart-collections-saas
pnpm install

pnpm pg:start        # Postgres 17 + pgTAP en Docker (puerto 55432)
pnpm pg:reset        # migraciones + seed de pruebas
pnpm setup:env       # genera apps/web/.env.local, apps/api/.env y .env (DATABASE_URL y secreto de sesión)
pnpm dev             # web en http://localhost:3000 y API en http://localhost:4000
```

Entra en <http://localhost:3000/login> con **`demo@smartcollections.test` / `Demo1234!`**.

### Datos demo realistas (recomendado para probar y presentar)

```bash
pnpm pg:demo         # re-ejecutable
```

Crea la organización «Ferretería Industrial El Ávila» con 24 deudores, ~110 facturas, 4 meses de pagos aprobados (para que el dashboard tenga historia), reportes pendientes de conciliar y facturas que **hoy** disparan cada regla. Usuario: **`presentacion@smartcollections.test` / `Demo1234!`**. Ve a **Cobranza → Simular ejecución diaria**.

### Usuarios del seed de pruebas

| Usuario                        | Rol                   | Organización         |
| ------------------------------ | --------------------- | -------------------- |
| `demo@smartcollections.test`   | owner                 | Distribuidora Andina |
| `viewer@smartcollections.test` | viewer (solo lectura) | Distribuidora Andina |
| `otro@smartcollections.test`   | owner                 | Agencia Delta        |

Contraseña de todos: `Demo1234!`. **No cargues el seed ni los datos demo en producción.**

### Con Docker (web + API)

```bash
pnpm pg:start && pnpm pg:reset && pnpm setup:env
docker compose up --build        # web :3000 · api :4000 (comprobantes en el volumen `receipts`)
```

La base la pone `DATABASE_URL` (el Postgres local o Neon); ver [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Configuración

Copia [`.env.example`](.env.example) (todas las variables están comentadas). Lo esencial:

| Variable                                                    | Para qué                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`                                              | Postgres (Neon: cadena _pooled_ del rol propietario; local: contenedor)    |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`                     | Firma de las sesiones y URL pública de la web                              |
| `STORAGE_DRIVER` (`local` \| `s3`) y `S3_*`                 | Dónde se guardan los comprobantes (R2/S3 en producción)                    |
| `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`                   | Dónde está el API (público y desde el servidor de Next)                    |
| `APP_URL`                                                   | URL pública de la web: el `{{link}}` de los mensajes                       |
| `MESSAGING_WHATSAPP_PROVIDER` / `MESSAGING_EMAIL_PROVIDER`  | `simulated` (defecto), `evolution`/`resend` o `webhook`                    |
| `DUNNING_CRON`, `CRON_SECRET`                               | Hora del cron diario (`off` para scheduler externo) y secreto de `run-all` |
| `MAIL_PROVIDER` (`simulated` \| `resend`)                   | Correo de cuenta (recuperar contraseña, verificar correo); usa `RESEND_*`  |
| `REDIS_URL`                                                 | Opcional: rate limiting compartido entre réplicas del API                  |
| `WEB_TRUST_PROXY`, `CSP_MODE`, `REQUIRE_EMAIL_VERIFICATION` | Seguridad de la web (ver `.env.example` y `docs/SECURITY.md`)              |

**Pasar del modo simulado a envíos reales**: define `MESSAGING_WHATSAPP_PROVIDER=evolution` con `EVOLUTION_API_URL/KEY/INSTANCE`, y/o `MESSAGING_EMAIL_PROVIDER=resend` con `RESEND_API_KEY/FROM`. Si prefieres que n8n envíe, usa `webhook` e importa [`workflows/n8n-collection.json`](workflows/README.md).

## Comandos

| Comando                                              | Qué hace                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm dev`                                           | Web y API en paralelo (compila `packages/*` primero)             |
| `pnpm build` · `pnpm lint` · `pnpm format:check`     | Build, ESLint y Prettier de todo el monorepo                     |
| `pnpm test`                                          | Jest: `shared`, `db`, `storage` y `api` (db y api usan Postgres) |
| `pnpm pg:start` · `pnpm pg:stop`                     | Levanta / apaga Postgres y Redis locales (Docker)                |
| `pnpm pg:test`                                       | Tests pgTAP: RLS, importación, pagos, cola, dashboard, seguridad |
| `pnpm pg:reset` · `pnpm pg:demo` · `pnpm pg:migrate` | Reiniciar BD con seed · cargar demo · aplicar migraciones (Neon) |
| `pnpm --filter @smart-collections/web e2e`           | Playwright (requiere build previo y BD recién sembrada)          |

**Calidad**: 170 tests de API (incluye integración contra Postgres y Redis), 85 de `shared`, 16 de `db`, 8 de `storage`, 10 suites pgTAP (150 aserciones) y 57 pruebas e2e de Playwright que recorren el flujo completo (`apps/web/e2e/principal.spec.ts`: importar → recordar → pagar → conciliar) y fallan ante cualquier violación de CSP. Todo corre en GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

Para correr los e2e en local:

```bash
pnpm pg:start && pnpm setup:env && pnpm build && pnpm pg:reset \
  && pnpm --filter @smart-collections/web e2e
```

## Estructura

```
apps/
  web/        Next.js: panel (/dashboard), portal (/pay/[token]), e2e/ (Playwright)
  api/        NestJS: imports · portal · exchange-rates · dunning · messaging
packages/
  shared/     zod, dominio puro, plantillas, helpers del dashboard (Jest)
  db/         Drizzle: esquema, createDb (admin / withUser), pgError
  storage/    comprobantes: disco local o S3/R2
db/
  migrations/ plataforma, esquema, RLS, funciones SQL   tests/  pgTAP
  seed.sql    datos de prueba   demo/seed-demo.sql  datos demo   docker/  Postgres 17 + pgTAP
examples/     CSV/Excel de ejemplo (Saint, Odoo, Excel)
workflows/    adaptador opcional n8n (webhook firmado)
docs/         PLAN · PROGRESS · DECISIONS · SECURITY · DEPLOY
```

## Documentación

- [`docs/DEPLOY.md`](docs/DEPLOY.md) — Neon + R2 + Railway + Vercel, paso a paso, con lista de verificación.
- [`docs/SECURITY.md`](docs/SECURITY.md) — revisión de seguridad: qué se comprobó, qué se corrigió y mejoras pendientes.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — el «por qué» de cada decisión técnica.
- [`docs/PLAN.md`](docs/PLAN.md) y [`docs/PROGRESS.md`](docs/PROGRESS.md) — plan por fases y estado del proyecto.
- [`examples/README.md`](examples/README.md) — archivos de ejemplo para importar.

## Licencia

MIT — ver [`LICENSE`](LICENSE).
