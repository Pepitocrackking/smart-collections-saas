# Guía de despliegue

Arquitectura de producción recomendada (todo tiene plan gratuito para empezar):

| Pieza                    | Servicio                                                               | Notas                                                                          |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Base de datos (Postgres) | **Neon**                                                               | Las migraciones del repo crean todo (tablas, RLS, roles, funciones)            |
| Comprobantes de pago     | **Cloudflare R2** (o cualquier S3: AWS S3, MinIO…)                     | Bucket **privado**; el panel entrega URLs firmadas de 60 s                     |
| API (NestJS + cron)      | **Railway** (o cualquier host de contenedores: Fly.io, Render, un VPS) | Debe estar **siempre encendida**: el cron corre dentro del proceso             |
| Web (Next.js) + sesiones | **Vercel**                                                             | Monorepo: raíz del proyecto = `apps/web`. Las sesiones (Better Auth) usan Neon |
| Mensajería               | **Evolution API** (WhatsApp) y **Resend** (correo), o el modo simulado | Opcionales: sin ellos todo funciona en modo simulado                           |

Orden: **1. Neon → 2. R2 → 3. API → 4. Web → 5. Verificación**. Necesitas el URL de cada pieza para configurar la siguiente.

> **Importante**: web y API comparten **la misma base de datos** (la API valida el token de sesión de Better Auth contra `auth.sessions`) y, si usan disco local para los comprobantes, **el mismo directorio**. En producción web (Vercel) y API (Railway) son máquinas distintas, así que **usa `STORAGE_DRIVER=s3`** (R2). El disco local es solo para desarrollo, tests y un único servidor/compose.

## 1. Neon (Postgres)

1. Crea un proyecto en [neon.tech](https://neon.tech) (Postgres 17 recomendado) y una base de datos (por defecto `neondb`, propietario `neondb_owner`).
2. Copia la cadena de conexión **pooled** (el host lleva `-pooler`): es la que usarán web y API. Termina en `?sslmode=require`.
3. Desde el repo, aplica las migraciones con **esa misma cadena** (la ejecuta el rol propietario; no carga datos de prueba):

   ```bash
   DATABASE_URL='postgresql://neondb_owner:...@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require' pnpm pg:migrate
   ```

   La primera migración (`00000000000000_platform.sql`) crea los roles `anon`, `authenticated` y `service_role`, el esquema `auth` (tablas de Better Auth) y las funciones `auth.uid()/jwt()/role()` que usan las políticas RLS. `neondb_owner` tiene `CREATEROLE`, que es lo que necesita; no hace falta ser superusuario. Si Neon no deja otorgar `BYPASSRLS` a `service_role`, la migración lo avisa y continúa: la app usa la conexión del propietario, no ese rol.

4. Cómo funciona RLS sin Supabase: cada consulta de un usuario corre en una transacción con `set local role authenticated` y las claims del usuario en `request.jwt.claims` (`packages/db`, `withUser`). El pooler de Neon en modo transacción lo soporta porque todo ocurre dentro de una misma transacción.

> **No ejecutes** `pnpm pg:seed` ni `pnpm pg:demo` contra producción: crean usuarios con contraseña conocida (`Demo1234!`). `pnpm pg:reset` (que borra la base) se niega a correr contra un host que no sea local; `seed` y `demo` sí aceptan cualquier `DATABASE_URL`, así que revisa a qué base apuntas antes de ejecutarlos.

## 2. Cloudflare R2 (comprobantes)

1. Crea un bucket (p. ej. `comprobantes`) **sin acceso público**.
2. _R2 → Manage API tokens_: token con permiso de **lectura y escritura de objetos** sobre ese bucket. Guarda _Access Key ID_ y _Secret Access Key_.
3. Anota el endpoint S3: `https://<account-id>.r2.cloudflarestorage.com`.

Variables (las mismas en API **y** web): `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. El API sube; la web solo genera URLs firmadas de 60 s tras comprobar que el usuario es miembro de la organización del reporte. Con AWS S3 deja `S3_ENDPOINT` vacío y pon tu región.

## 3. API en Railway

1. **New Project → Deploy from GitHub repo** y elige este repositorio.
2. Configuración del servicio: _Builder_ = **Dockerfile** (`./Dockerfile`). El Dockerfile es único para api y web; la app se elige con el argumento `APP`: define la variable `APP=api` (Railway pasa las variables como _build args_).
3. Variables de entorno:

   | Variable                                                       | Valor                                                                            |
   | -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
   | `APP`                                                          | `api`                                                                            |
   | `API_PORT`                                                     | `4000` (o `PORT` de Railway: ajusta `API_PORT` al mismo valor)                   |
   | `DATABASE_URL`                                                 | La cadena **pooled** de Neon                                                     |
   | `STORAGE_DRIVER` y `S3_*`                                      | Ver paso 2                                                                       |
   | `WEB_ORIGIN`                                                   | `https://cobranza.tudominio.com` (CORS)                                          |
   | `APP_URL`                                                      | La misma URL de la web: se usa para el enlace de pago `{{link}}` de los mensajes |
   | `CRON_SECRET`                                                  | Una cadena larga aleatoria (`openssl rand -hex 32`)                              |
   | `DUNNING_CRON`                                                 | `0 8 * * *` (hora de Caracas) o `off` si usarás un scheduler externo             |
   | `TRUST_PROXY`                                                  | Ver la nota de abajo                                                             |
   | `REDIS_URL`                                                    | Opcional: `redis://…` para compartir el rate limiting entre réplicas (ver abajo) |
   | `MESSAGING_WHATSAPP_PROVIDER` / `MESSAGING_EMAIL_PROVIDER`     | `simulated` (por defecto), `evolution`/`resend` o `webhook`                      |
   | `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE` | Solo con `evolution`                                                             |
   | `RESEND_API_KEY`, `RESEND_FROM`                                | Solo con `resend` (el dominio del remitente debe estar verificado en Resend)     |

4. Genera un dominio público (_Settings → Networking_) y comprueba `https://<api>/health`.

**Sobre `TRUST_PROXY` y el rate limiting del portal.** El portal limita por IP del cliente. La web reenvía el `X-Forwarded-For` original al API, pero el API solo se fía de él si quien conecta es un proxy privado (valor por defecto). Detrás de Railway la conexión llega desde su proxy de borde, así que:

- Si el API **no** es público (red privada de Railway entre web y API): déjalo por defecto.
- Si el API es público y la web (Vercel) la llama por Internet: usa `TRUST_PROXY=2` (borde de Railway + Vercel). Un atacante que llame **directo** al API podría falsear su IP, pero seguirá limitado por token (30/min por factura y 10 reportes/hora), que es la protección que no depende de la IP.

**Rate limiting compartido (opcional, `REDIS_URL`).** Por defecto los contadores del portal y de `/dunning/*` viven en la memoria de cada proceso: con **una** réplica no hace falta nada, pero con N réplicas el límite real sería N veces mayor. Si escalas, añade un Redis (Railway Redis, Upstash…) y pon su URL en `REDIS_URL`: todas las réplicas pasan a compartir el mismo contador (ventana fija, un script Lua atómico; las claves van hasheadas, no contienen el token). Si Redis se cae, el API **no se detiene**: avisa en el log y vuelve a la memoria local hasta que Redis responda. Para probarlo en local, `pnpm pg:start` ya levanta uno en el puerto 56379.

**Scheduler externo (opcional).** Si tu host duerme los contenedores inactivos, pon `DUNNING_CRON=off` y programa una llamada diaria (GitHub Actions `schedule`, cron-job.org, Railway Cron):

```bash
curl -fsS -X POST https://<api>/dunning/run-all -H "X-Cron-Secret: $CRON_SECRET"
```

## 2 bis. Vercel Blob (comprobantes sin cuenta aparte)

Si ya usas Vercel, **no necesitas R2**: `STORAGE_DRIVER=blob` guarda los comprobantes en una tienda de Vercel Blob **privada** (gratis en Hobby).

1. `vercel blob create-store comprobantes --access private --region iad1 --yes --environment production --environment preview` (o _Storage → Create → Blob → Private_ en el panel). Se enlaza a un proyecto y crea `BLOB_READ_WRITE_TOKEN`.
2. Pon el **mismo** `BLOB_READ_WRITE_TOKEN` y `STORAGE_DRIVER=blob` en el proyecto de la web **y** en el del API.
3. Los blobs privados no tienen URL firmada: la web (tras comprobar con RLS que el usuario es miembro de la organización) transmite el archivo con `Cache-Control: no-store`.

## 3 bis. API gratis en Vercel (recomendada si no quieres Railway ni tarjeta)

El API (NestJS) corre como función de Vercel: gratis en el plan Hobby, sin tarjeta y **sin dormirse** (solo un arranque en frío de ~1 s). Es un segundo proyecto de Vercel, aparte de la web.

1. Proyecto nuevo con **Root Directory = `apps/api`**, _Framework Preset_ = **NestJS**, y los mismos _Install/Build Command_ de la web pero con `@smart-collections/api` (`cd ../.. && pnpm --filter "./packages/*" build && pnpm --filter @smart-collections/api build`).
2. Variables: las de la sección 3 (`DATABASE_URL`, `WEB_ORIGIN`, `APP_URL`, `CRON_SECRET`, `TRUST_PROXY=2`, proveedores de mensajería y el almacenamiento: `STORAGE_DRIVER=blob` + `BLOB_READ_WRITE_TOKEN`, o `s3` + `S3_*`), con **`DUNNING_CRON=off`**: no hay proceso permanente, así que el cron interno no corre.
3. La cobranza diaria la dispara **Vercel Cron** (`apps/api/vercel.json`: `GET /dunning/cron` a las 12:00 UTC = 08:00 Caracas). Vercel envía `Authorization: Bearer $CRON_SECRET`: el proyecto necesita la variable `CRON_SECRET`. El plan Hobby permite cron una vez al día como máximo.
4. Con la URL del API (`https://<api>.vercel.app`) rellena `NEXT_PUBLIC_API_URL` y `API_INTERNAL_URL` en el proyecto de la web y **redespliega** la web.
5. Límites de Vercel que condicionan al proyecto: **cuerpo de petición máx. 4,5 MB** (por eso los comprobantes y los CSV tienen tope de **4 MB**) y rate limiting por instancia (con varias instancias en caliente el límite real es mayor; añade `REDIS_URL` si importa).

Despliegue desde tu máquina (sin enlazar GitHub): `VERCEL_ORG_ID=<equipo> VERCEL_PROJECT_ID=<id del proyecto api> vercel deploy --prod` desde la raíz del repo.

## 3 ter. API gratis en Render (alternativa)

Railway ya no tiene plan gratuito permanente. En Render el API corre gratis, pero **se duerme a los 15 minutos sin tráfico** (despertar tarda hasta ~1 min), su disco es efímero (los comprobantes van a R2) y pide tarjeta para verificar la cuenta. Usa el `render.yaml` de la raíz (o _New → Web Service → Public Git Repository_ con Docker, región **Virginia**, health check `/health`). Para que no se duerma y corra la cobranza, programa fuera una llamada a `/health` cada ≤10 min y a `POST /dunning/run-all` (con `X-Cron-Secret`) a diario (cron-job.org, GitHub Actions…). Render inyecta `PORT` y el API lo respeta.

## 4. Web en Vercel

1. **Add New → Project**, importa el repositorio y fija **Root Directory = `apps/web`**.
2. _Install Command_: `cd ../.. && pnpm install --frozen-lockfile`
   _Build Command_: `cd ../.. && pnpm --filter "./packages/*" build && pnpm --filter @smart-collections/web build`
3. Variables de entorno (las `NEXT_PUBLIC_*` se incrustan **al compilar**: si las cambias, vuelve a desplegar):

   | Variable                        | Valor                                                                                                                   |
   | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`                  | La cadena **pooled** de Neon (cada función serverless abre pocas conexiones)                                            |
   | `DATABASE_POOL_MAX`             | `3` (opcional: en serverless conviene un pool pequeño; el pooler multiplexa)                                            |
   | `BETTER_AUTH_SECRET`            | `openssl rand -base64 32` (firma las sesiones; **no la cambies** sin necesidad)                                         |
   | `BETTER_AUTH_URL`               | `https://cobranza.tudominio.com`                                                                                        |
   | `NEXT_PUBLIC_API_URL`           | `https://<api>` (URL pública del API)                                                                                   |
   | `API_INTERNAL_URL`              | `https://<api>` (en Vercel no hay red interna: el mismo URL público)                                                    |
   | `NEXT_PUBLIC_APP_URL`           | `https://cobranza.tudominio.com`                                                                                        |
   | `STORAGE_DRIVER` y `S3_*`       | Ver paso 2 (la web solo firma URLs de lectura)                                                                          |
   | `MAIL_PROVIDER`                 | `resend` para enviar de verdad la recuperación de contraseña y la verificación (por defecto `simulated`: no envía nada) |
   | `RESEND_API_KEY`, `RESEND_FROM` | Con `MAIL_PROVIDER=resend` (el dominio del remitente debe estar verificado)                                             |
   | `WEB_TRUST_PROXY`               | `true` en Vercel: usa la IP de `X-Forwarded-For` para limitar los intentos de login                                     |
   | `REQUIRE_EMAIL_VERIFICATION`    | `true` para exigir el correo verificado antes de entrar (por defecto `false`; requiere `MAIL_PROVIDER=resend`)          |

4. Despliega y asigna tu dominio. Actualiza `WEB_ORIGIN`/`APP_URL` del API y `BETTER_AUTH_URL` si el dominio cambió.

## 5. Verificación posterior al despliegue

- [ ] `https://<api>/health` responde `ok`.
- [ ] Registro de una cuenta real (`/register`), onboarding y creación de la organización.
- [ ] Importa `examples/odoo-invoices.csv` (Importar) y revisa el dashboard.
- [ ] En **Cobranza → Simular ejecución diaria** aparecen mensajes con el enlace de **tu dominio** (`APP_URL`).
- [ ] Abre un enlace `/pay/<token>`, reporta un pago con comprobante y apruébalo en **Pagos** (prueba R2 y las URLs firmadas).
- [ ] Con el panel abierto, el aviso de un pago nuevo llega en unos 4 segundos (sondeo; no hay Realtime).
- [ ] **Ejecutar ahora** deja los envíos en el historial (modo simulado) y, con proveedores reales, llegan de verdad.
- [ ] «¿Olvidaste tu contraseña?» te llega por correo (con `MAIL_PROVIDER=resend`) y el enlace permite elegir una nueva.
- [ ] En **Seguridad** activas la verificación en dos pasos, cierras sesión y entras con el código de tu app.
- [ ] Revisa la lista de [SECURITY.md](SECURITY.md): secretos no expuestos, `Demo1234!` inexistente en producción.

## Docker Compose (alternativa autoalojada)

`docker compose` levanta **web + API** en contenedores; la base de datos es la que indique `DATABASE_URL` (Neon, o el Postgres local de `pnpm pg:start`) y los comprobantes van a un volumen compartido (`receipts`):

```bash
pnpm pg:start && pnpm pg:reset && pnpm setup:env   # Postgres local + .env con DATABASE_URL y BETTER_AUTH_SECRET
docker compose up --build                          # web :3000, api :4000
```

Para apuntar a Neon, define en `.env` (raíz): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `APP_URL`, `NEXT_PUBLIC_API_URL` y `CRON_SECRET` (y `STORAGE_DRIVER=s3` + `S3_*` si prefieres R2 al volumen).
