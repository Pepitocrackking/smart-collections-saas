import type { SendResult } from "../messaging/message-provider";

/** Intentos totales por mensaje (el primero cuenta). */
export const MAX_ATTEMPTS = 4;

/** Espera antes del siguiente intento, según cuántos van: 1 min, 5 min, 30 min. */
export const BACKOFF_MINUTES = [1, 5, 30] as const;

export function backoffMs(attempts: number): number {
  const idx = Math.min(Math.max(attempts, 1), BACKOFF_MINUTES.length) - 1;
  return BACKOFF_MINUTES[idx]! * 60_000;
}

export type QueueUpdate =
  | {
      status: "sent" | "simulated";
      sent_at: string;
      error: null;
      provider_message_id: string | null;
    }
  | { status: "queued"; next_attempt_at: string; error: string }
  | { status: "failed"; error: string };

/**
 * Decide qué hacer con un mensaje tras un intento. `attempts` ya incluye el intento actual
 * (la cola lo incrementa al reservar). Función pura: testeable sin BD ni red.
 */
export function decideOutcome(result: SendResult, attempts: number, now: Date): QueueUpdate {
  if (result.ok) {
    return {
      status: result.simulated ? "simulated" : "sent",
      sent_at: now.toISOString(),
      error: null,
      provider_message_id: result.providerMessageId ?? null,
    };
  }
  const error = result.error.slice(0, 500);
  if (result.retryable && attempts < MAX_ATTEMPTS) {
    return {
      status: "queued",
      next_attempt_at: new Date(now.getTime() + backoffMs(attempts)).toISOString(),
      error,
    };
  }
  return {
    status: "failed",
    error: result.retryable ? `${error} (se agotaron los ${MAX_ATTEMPTS} intentos)` : error,
  };
}
