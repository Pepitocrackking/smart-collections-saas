# Adaptador opcional por webhook (n8n)

Smart Collections **no depende de n8n**: por defecto envía los mensajes él mismo (proveedor simulado,
Evolution API o Resend). Este flujo es un **adaptador opcional** para quien prefiera que n8n (u otra
herramienta: Make, Zapier, un servidor propio…) haga el envío.

## Cómo activarlo

1. En `apps/api/.env`: `MESSAGING_WHATSAPP_PROVIDER=webhook` y/o `MESSAGING_EMAIL_PROVIDER=webhook`.
2. En el panel → **Configuración → URL de webhook**: la URL del _Production URL_ de tu nodo Webhook
   (p. ej. `https://n8n.tudominio.com/webhook/cobranza`). Al guardar se genera el **secreto** y aparece
   debajo (cópialo).
3. En n8n: **Import from file → `workflows/n8n-collection.json`** y define estas variables de entorno:

   | Variable                                                       | Para qué                                                 |
   | -------------------------------------------------------------- | -------------------------------------------------------- |
   | `COBRANZA_WEBHOOK_SECRET`                                      | El secreto copiado del panel                             |
   | `NODE_FUNCTION_ALLOW_BUILTIN=crypto`                           | Permite `crypto` en el nodo Code (verificación de firma) |
   | `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE` | Si envías WhatsApp con Evolution API                     |
   | `COBRANZA_FROM_EMAIL` + credencial SMTP                        | Si envías correos                                        |

4. Activa el flujo. Si tu n8n corre en `localhost` o en una red privada, la API bloquea esa URL por
   seguridad (anti-SSRF): usa `ALLOW_PRIVATE_WEBHOOKS=true` solo en desarrollo.

## Contrato del webhook

`POST <tu URL>` con `Content-Type: application/json`.

| Cabecera      | Valor                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| `X-Timestamp` | Segundos Unix en que se firmó                                               |
| `X-Signature` | `sha256=` + HMAC-SHA256 en hex de `"{X-Timestamp}.{cuerpo}"` con el secreto |

Cuerpo:

```json
{
  "event": "reminder.send",
  "id": "uuid del mensaje (úsalo como idempotency key)",
  "channel": "whatsapp | email",
  "to": "+584125550001 | correo@cliente.com",
  "subject": "Factura F-0001 · Mi Empresa",
  "body": "texto ya personalizado",
  "isManagerAlert": false,
  "orgId": "…",
  "invoiceId": "…",
  "ruleId": "…"
}
```

Responde **2xx** cuando aceptaste el mensaje. Con 408/425/429/5xx o si no contestas, Smart Collections
reintenta (1 → 5 → 30 min, máx. 4 intentos); con otro 4xx lo da por fallido. **Verifica siempre la firma
y descarta timestamps con más de 5 minutos** (el flujo incluido ya lo hace).

## Probarlo

```bash
SECRET=<tu secreto>; URL=https://n8n.tudominio.com/webhook/cobranza
BODY='{"event":"reminder.send","id":"test-1","channel":"whatsapp","to":"+584125550001","subject":"Prueba","body":"Hola","isManagerAlert":false}'
TS=$(date +%s)
SIG="sha256=$(printf '%s' "$TS.$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"
curl -i -X POST "$URL" -H "Content-Type: application/json" -H "X-Timestamp: $TS" -H "X-Signature: $SIG" -d "$BODY"
```

Con una firma incorrecta el flujo responde `401`.
