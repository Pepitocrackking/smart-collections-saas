import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, type Page } from "@playwright/test";

export async function login(
  page: Page,
  email: string,
  password = "Demo1234!",
  { expectSuccess = true }: { expectSuccess?: boolean } = {},
) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  if (expectSuccess) await expect(page).toHaveURL(/\/dashboard$/);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** Último correo simulado enviado a `to` cuyo asunto contiene `subject` (bandeja de `MAIL_OUTBOX_DIR`). */
export async function waitForMail(
  to: string,
  subject: string,
  timeoutMs = 10_000,
): Promise<{ to: string; subject: string; text: string }> {
  const dir = resolve(__dirname, "../../../.storage/outbox-e2e");
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const files = existsSync(dir) ? (await readdir(dir)).sort().reverse() : [];
    for (const f of files) {
      const mail = JSON.parse(await readFile(join(dir, f), "utf8"));
      if (mail.to === to && mail.subject.includes(subject)) return mail;
    }
    if (Date.now() > deadline) throw new Error(`No llegó un correo «${subject}» para ${to}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Primer enlace http(s) del texto de un correo. */
export function firstLink(text: string): string {
  const m = text.match(/https?:\/\/\S+/);
  if (!m) throw new Error("El correo no trae enlace");
  return m[0];
}

/** Cuántos correos simulados se enviaron a `to` con ese asunto. */
export async function countMails(to: string, subject: string): Promise<number> {
  const dir = resolve(__dirname, "../../../.storage/outbox-e2e");
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const f of await readdir(dir)) {
    const mail = JSON.parse(await readFile(join(dir, f), "utf8"));
    if (mail.to === to && mail.subject.includes(subject)) n++;
  }
  return n;
}

/** Código TOTP (RFC 6238: HMAC-SHA1, 30 s, 6 dígitos) a partir de la clave en base32 que muestra la app. */
export function totp(secretBase32: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretBase32.replace(/=+$/, "").toUpperCase()) {
    const v = alphabet.indexOf(ch);
    if (v < 0) throw new Error(`Clave base32 inválida: ${ch}`);
    bits += v.toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const bin = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(bin % 1_000_000).padStart(6, "0");
}

/** Acepta el diálogo de confirmación propio de la app (sustituye al `confirm()` del navegador). */
export async function acceptConfirm(page: Page, expectedText?: string | RegExp) {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  if (expectedText) await expect(dialog).toContainText(expectedText);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(dialog).toBeHidden();
}
