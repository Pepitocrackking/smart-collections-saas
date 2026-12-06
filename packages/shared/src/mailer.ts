/**
 * Correo transaccional de la web (recuperación de contraseña, verificación de correo).
 *
 * Es independiente de la mensajería de cobranza del API: aquí solo salen correos de cuenta.
 * `MAIL_PROVIDER=simulated` (por defecto) no envía nada a terceros: entrega el mensaje a `deps.outbox`
 * (bandeja de desarrollo) y a la consola. `resend` hace `POST /emails` con `RESEND_API_KEY` y `RESEND_FROM`.
 */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export type MailResult = { ok: true; id?: string } | { ok: false; error: string };

export type MailSender = (message: MailMessage) => Promise<MailResult>;

export interface MailEnv {
  MAIL_PROVIDER?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  [key: string]: string | undefined;
}

export interface MailDeps {
  fetch?: typeof fetch;
  /** Solo para el modo simulado: dónde queda el mensaje (p. ej. un archivo que leen los e2e). */
  outbox?: (message: MailMessage) => void | Promise<void>;
  log?: (line: string) => void;
  timeoutMs?: number;
}

export function createMailSender(env: MailEnv, deps: MailDeps = {}): MailSender {
  const provider = (env.MAIL_PROVIDER || "simulated").toLowerCase();

  if (provider === "simulated") {
    const log = deps.log ?? ((line: string) => console.info(line));
    return async (message) => {
      await deps.outbox?.(message);
      log(`[mail simulado] para ${message.to}: ${message.subject}`);
      return { ok: true, id: "simulated" };
    };
  }

  if (provider === "resend") {
    const apiKey = env.RESEND_API_KEY;
    const from = env.RESEND_FROM;
    if (!apiKey || !from) {
      // una configuración incompleta falla al arrancar: no cae en silencio al modo simulado
      throw new Error("MAIL_PROVIDER=resend requiere RESEND_API_KEY y RESEND_FROM.");
    }
    const doFetch = deps.fetch ?? fetch;
    const timeoutMs = deps.timeoutMs ?? 15_000;
    return async (message) => {
      try {
        const res = await doFetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            text: message.text,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return { ok: false, error: `Resend respondió ${res.status}` };
        const json = (await res.json().catch(() => ({}))) as { id?: string };
        return { ok: true, id: json.id };
      } catch (e) {
        return { ok: false, error: `Resend no respondió: ${e instanceof Error ? e.message : e}` };
      }
    };
  }

  throw new Error(`MAIL_PROVIDER desconocido: «${provider}» (usa simulated o resend).`);
}

/** Textos de los correos de cuenta (en español, sin HTML: llegan igual a cualquier cliente). */
export function resetPasswordMail(to: string, url: string): MailMessage {
  return {
    to,
    subject: "Restablece tu contraseña · Smart Collections",
    text: [
      "Recibimos una solicitud para restablecer la contraseña de tu cuenta.",
      "",
      `Abre este enlace (vence en 1 hora): ${url}`,
      "",
      "Si no fuiste tú, ignora este mensaje: tu contraseña no cambia.",
    ].join("\n"),
  };
}

export function verifyEmailMail(to: string, url: string): MailMessage {
  return {
    to,
    subject: "Confirma tu correo · Smart Collections",
    text: [
      "Confirma que este correo es tuyo abriendo el enlace:",
      "",
      url,
      "",
      "Si no creaste una cuenta, ignora este mensaje.",
    ].join("\n"),
  };
}
