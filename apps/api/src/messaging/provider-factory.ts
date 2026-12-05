import type { MessageChannel } from "@smart-collections/shared";
import { EvolutionApiProvider } from "./evolution.provider";
import type { MessageProvider } from "./message-provider";
import { ResendProvider } from "./resend.provider";
import { SimulatedProvider } from "./simulated.provider";
import { WebhookProvider } from "./webhook.provider";

type Env = Record<string, string | undefined>;

const ENV_KEY: Record<MessageChannel, string> = {
  whatsapp: "MESSAGING_WHATSAPP_PROVIDER",
  email: "MESSAGING_EMAIL_PROVIDER",
};

const ALLOWED: Record<MessageChannel, readonly string[]> = {
  whatsapp: ["simulated", "evolution", "webhook"],
  email: ["simulated", "resend", "webhook"],
};

function required(env: Env, key: string, why: string): string {
  const v = env[key]?.trim();
  if (!v) throw new Error(`Falta ${key}: ${why}.`);
  return v;
}

/**
 * Crea el proveedor de un canal según las variables de entorno. Una configuración incompleta
 * falla al arrancar con un mensaje claro (nunca cae en silencio al modo simulado, que haría creer
 * que los mensajes se enviaron).
 */
export function buildProvider(
  channel: MessageChannel,
  env: Env,
  fetchImpl: typeof fetch = fetch,
): MessageProvider {
  const kind = (env[ENV_KEY[channel]]?.trim().toLowerCase() || "simulated") as string;
  if (!ALLOWED[channel].includes(kind)) {
    throw new Error(
      `${ENV_KEY[channel]}="${kind}" no es válido para ${channel}. Opciones: ${ALLOWED[channel].join(", ")}.`,
    );
  }

  switch (kind) {
    case "evolution":
      return new EvolutionApiProvider(
        {
          baseUrl: required(env, "EVOLUTION_API_URL", "URL de tu servidor Evolution API"),
          apiKey: required(env, "EVOLUTION_API_KEY", "apikey de Evolution API"),
          instance: required(env, "EVOLUTION_INSTANCE", "nombre de la instancia de WhatsApp"),
        },
        fetchImpl,
      );
    case "resend":
      return new ResendProvider(
        {
          apiKey: required(env, "RESEND_API_KEY", "API key de Resend"),
          from: required(env, "RESEND_FROM", "remitente verificado en Resend"),
        },
        fetchImpl,
      );
    case "webhook":
      return new WebhookProvider(
        { allowPrivate: env.ALLOW_PRIVATE_WEBHOOKS === "true" },
        fetchImpl,
      );
    default:
      return new SimulatedProvider();
  }
}
