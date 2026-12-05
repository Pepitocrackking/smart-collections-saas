# Guía de despliegue

Arquitectura de producción recomendada (todo tiene plan gratuito para empezar):

| Pieza                                     | Servicio                                                               | Notas                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Base de datos + Auth + Storage + Realtime | **Supabase Cloud**                                                     | Las migraciones del repo crean todo (tablas, RLS, bucket, funciones) |
| API (NestJS + cron)                       | **Railway** (o cualquier host de contenedores: Fly.io, Render, un VPS) | Debe estar **siempre encendida**: el cron corre dentro del proceso   |
| Web (Next.js)                             | **Vercel**                                                             | Monorepo: raíz del proyecto = `apps/web`                             |
| Mensajería                                | **Evolution API** (WhatsApp) y **Resend** (correo), o el modo simulado | Opcionales: sin ellos todo funciona en modo simulado                 |

Orden: **1. Supabase → 2. API → 3. Web → 4. Verificación**. Necesitas el URL de cada pieza para configurar la siguiente.

## 1. Supabase Cloud

1. Crea un proyecto en [supabase.com](https://supabase.com) y guarda la contraseña de la base de datos.
2. Desde el repo (con la CLI: `npx supabase`):

   ```bash
   npx supabase login
   npx supabase link --project-ref <tu-project-ref>
   npx supabase db push        # aplica supabase/migrations/* (NO carga el seed de pruebas)
   ```

3. **Authentication → URL Configuration**: _Site URL_ = el dominio de tu web (p. ej. `https://cobranza.tudominio.com`) y agrégalo a _Redirect URLs_.
4. **Authentication → Providers → Email**: decide si exiges confirmar el correo. Para producción, **sí**, y configura un SMTP propio en _Authentication → SMTP Settings_ (el SMTP de prueba de Supabase tiene límites muy bajos).
5. Anota (Project Settings → API): **Project URL**, **anon key** y **service_role key**. La `service_role` es secreta: solo va en el API.
6. Verifica que el bucket `payment_receipts` existe (Storage) y es **privado**; lo crea la migración `…000004_storage.sql`.

> No cargues `supabase/seed.sql` ni `supabase/demo/seed-demo.sql` en producción: crean usuarios con contraseña conocida (`Demo1234!`).

## 2. API en Railway

1. **New Project → Deploy from GitHub repo** y elige este repositorio.
2. Configuración del servicio: _Builder_ = **Dockerfile** (`./Dockerfile`). El Dockerfile es único para api y web; la app se elige con el argumento `APP`: define la variable `APP=api` (Railway pasa las variables como _build args_).
3. Variables de entorno:

   | Variable                                                       | Valor                                                                            |
   | -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
   | `APP`                                                          | `api`                                                                            |
   | `API_PORT`                                                     | `4000` (o `PORT` de Railway: ajusta `API_PORT` al mismo valor)                   |
   | `SUPABASE_URL`                                                 | Project URL                                                                      |
   | `SUPABASE_SERVICE_ROLE_KEY`                                    | service_role key                                                                 |
   | `WEB_ORIGIN`                                                   | `https://cobranza.tudominio.com` (CORS)                                          |
   | `APP_URL`                                                      | La misma URL de la web: se usa para el enlace de pago `{{link}}` de los mensajes |
   | `CRON_SECRET`                                                  | Una cadena larga aleatoria (`openssl rand -hex 32`)                              |
   | `DUNNING_CRON`                                                 | `0 8 * * *` (hora de Caracas) o `off` si usarás un scheduler externo             |
   | `TRUST_PROXY`                                                  | Ver la nota de abajo                                                             |
   | `MESSAGING_WHATSAPP_PROVIDER` / `MESSAGING_EMAIL_PROVIDER`     | `simulated` (por defecto), `evolution`/`resend` o `webhook`                      |
   | `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE` | Solo con `evolution`                                                             |
   | `RESEND_API_KEY`, `RESEND_FROM`                                | Solo con `resend` (el dominio del remitente debe estar verificado en Resend)     |

4. Genera un dominio público (_Settings → Networking_) y comprueba `https://<api>/health`.

**Sobre `TRUST_PROXY` y el rate limiting del portal.** El portal limita por IP del cliente. La web reenvía el `X-Forwarded-For` original al API, pero el API solo se fía de él si quien conecta es un proxy privado (valor por defecto). Detrás de Railway la conexión llega desde su proxy de borde, así que:

- Si el API **no** es público (red privada de Railway entre web y API): déjalo por defecto.
- Si el API es público y la web (Vercel) la llama por Internet: usa `TRUST_PROXY=2` (borde de Railway + Vercel). Un atacante que llame **directo** al API podría falsear su IP, pero seguirá limitado por token (30/min por factura y 10 reportes/hora), que es la protección que no depende de la IP.

**Scheduler externo (opcional).** Si tu host duerme los contenedores inactivos, pon `DUNNING_CRON=off` y programa una llamada diaria (GitHub Actions `schedule`, cron-job.org, Railway Cron):

```bash
curl -fsS -X POST https://<api>/dunning/run-all -H "X-Cron-Secret: $CRON_SECRET"
```

## 3. Web en Vercel

1. **Add New → Project**, importa el repositorio y fija **Root Directory = `apps/web`**.
2. _Install Command_: `cd ../.. && pnpm install --frozen-lockfile`
   _Build Command_: `cd ../.. && pnpm --filter @smart-collections/shared build && pnpm --filter @smart-collections/web build`
3. Variables de entorno (las `NEXT_PUBLIC_*` se incrustan **al compilar**: si las cambias, vuelve a desplegar):

   | Variable                        | Valor                                                                |
   | ------------------------------- | -------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Project URL                                                          |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key                                                             |
   | `NEXT_PUBLIC_API_URL`           | `https://<api>` (URL pública del API)                                |
   | `API_INTERNAL_URL`              | `https://<api>` (en Vercel no hay red interna: el mismo URL público) |
   | `NEXT_PUBLIC_APP_URL`           | `https://cobranza.tudominio.com`                                     |

   No definas `SUPABASE_INTERNAL_URL` (solo es para Docker local).

4. Despliega y asigna tu dominio. Actualiza `WEB_ORIGIN`/`APP_URL` del API y el _Site URL_ de Supabase si el dominio cambió.

## 4. Verificación posterior al despliegue

- [ ] `https://<api>/health` responde `ok`.
- [ ] Registro de una cuenta real, onboarding y creación de la organización.
- [ ] Importa `examples/odoo-invoices.csv` (Importar) y revisa el dashboard.
- [ ] En **Cobranza → Simular ejecución diaria** aparecen mensajes con el enlace de **tu dominio** (`APP_URL`).
- [ ] Abre un enlace `/pay/<token>`, reporta un pago con comprobante y apruébalo en **Pagos** (prueba el bucket privado y las URLs firmadas).
- [ ] **Ejecutar ahora** deja los envíos en el historial (modo simulado) y, con proveedores reales, llegan de verdad.
- [ ] Revisa la lista de [SECURITY.md](SECURITY.md): claves no expuestas, `Demo1234!` inexistente en producción.

## Docker Compose (alternativa autoalojada)

`docker compose` levanta **web + API** en contenedores; la base de datos sigue siendo Supabase (local con su CLI o cloud):

```bash
pnpm db:start && pnpm setup:env      # Supabase local + .env con sus claves
docker compose up --build            # web :3000, api :4000
```

Para apuntar a Supabase Cloud, define en `.env` (raíz): `SUPABASE_URL`, `SUPABASE_INTERNAL_URL` (el mismo), `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`, `APP_URL` y `CRON_SECRET`.
