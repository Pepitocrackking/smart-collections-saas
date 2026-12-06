import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createMailSender, type MailMessage, type MailSender } from "@smart-collections/shared";

const g = globalThis as unknown as { __scMailer?: MailSender };

/**
 * Correo de cuenta. `MAIL_PROVIDER=simulated` (por defecto) no envía nada: deja el mensaje en
 * `MAIL_OUTBOX_DIR` (lo leen los e2e) y, fuera de producción, lo imprime en consola para poder
 * abrir el enlace en desarrollo.
 */
export function getMailer(): MailSender {
  return (g.__scMailer ??= createMailSender(process.env, {
    outbox: async (message: MailMessage) => {
      const dir = process.env.MAIL_OUTBOX_DIR;
      if (dir) {
        await mkdir(dir, { recursive: true });
        await writeFile(
          join(dir, `${Date.now()}-${randomUUID()}.json`),
          JSON.stringify(message, null, 2),
        );
      }
      if (process.env.NODE_ENV !== "production") console.info(`\n${message.text}\n`);
    },
  }));
}

/** Envío que nunca rompe el flujo de auth ni revela si el correo existe: el fallo solo se registra. */
export async function sendMailSafely(message: MailMessage): Promise<void> {
  try {
    const result = await getMailer()(message);
    if (!result.ok) console.error(`[mail] no se pudo enviar a ${message.to}: ${result.error}`);
  } catch (e) {
    console.error(`[mail] error enviando a ${message.to}:`, e);
  }
}
