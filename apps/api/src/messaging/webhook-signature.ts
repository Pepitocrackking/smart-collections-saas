import { createHmac, timingSafeEqual } from "node:crypto";

/** Firma `HMAC-SHA256(secret, "{timestamp}.{cuerpo}")` en hex, con prefijo `sha256=`. */
export function signWebhook(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

/** Verificación en tiempo constante (para quien recibe el webhook). */
export function verifyWebhook(
  secret: string,
  timestamp: string,
  body: string,
  signature: string,
): boolean {
  const expected = Buffer.from(signWebhook(secret, timestamp, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
