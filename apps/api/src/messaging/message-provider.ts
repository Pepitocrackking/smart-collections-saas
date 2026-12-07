import type { MessageChannel } from "@smart-collections/shared";

import type { FetchResponse } from "../fetch-response";
/** Lo que el motor de cobranza entrega a un proveedor para que lo envíe. */
export interface OutboundMessage {
  /** Id del registro en `message_logs` (sirve de idempotency key en proveedores que la soportan). */
  id: string;
  channel: MessageChannel;
  /** Teléfono internacional (+58…) o correo. */
  to: string;
  subject: string;
  body: string;
  context: {
    orgId: string;
    invoiceId: string;
    ruleId: string | null;
    isManagerAlert: boolean;
    /** Webhook de la organización (solo lo usa el proveedor `webhook`). */
    webhookUrl: string | null;
    webhookSecret: string | null;
  };
}

export type SendResult =
  | { ok: true; providerMessageId?: string; simulated?: boolean }
  /** `retryable`: fallo transitorio (red, 429, 5xx) → se reintenta con backoff. */
  | { ok: false; error: string; retryable: boolean };

/** Adaptador de un canal de mensajería. Cambiar de proveedor no toca el motor ni la cola. */
export interface MessageProvider {
  /** Nombre que se guarda en `message_logs.provider`. */
  readonly name: string;
  send(message: OutboundMessage): Promise<SendResult>;
}

/** Clasifica una respuesta HTTP fallida: 408/425/429/5xx son transitorias, el resto definitivas. */
export function httpFailure(service: string, status: number, detail?: string): SendResult {
  const retryable = status === 408 || status === 425 || status === 429 || status >= 500;
  const extra = detail ? `: ${detail.slice(0, 200)}` : "";
  return { ok: false, retryable, error: `${service} respondió ${status}${extra}` };
}

export function networkFailure(service: string, e: unknown): SendResult {
  const msg = e instanceof Error ? e.message : String(e);
  return { ok: false, retryable: true, error: `No se pudo contactar a ${service}: ${msg}` };
}

/** Texto de error de una respuesta (sin romper si no es JSON). */
export async function readDetail(res: FetchResponse): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}
