"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { getAuth } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import type { BackupCodesState, TwoFactorSetupState } from "@/lib/security-types";
import type { FormState } from "@/lib/forms";

const passwordSchema = z.string().min(1, "Escribe tu contraseña").max(72);
const codeSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().min(6, "Escribe el código").max(32));

function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof APIError) {
    const code = String(e.body?.code ?? "");
    if (code === "INVALID_PASSWORD") return "Contraseña incorrecta.";
    if (code.includes("INVALID_CODE") || code.includes("INVALID_BACKUP_CODE"))
      return "Código incorrecto.";
    if (code.includes("TOO_MANY") || code.includes("LOCKED"))
      return "Demasiados intentos. Espera unos minutos y vuelve a probar.";
  }
  return fallback;
}

/** Paso 1: genera el secreto y los códigos de respaldo (aún sin activar) y devuelve el QR. */
export async function startTwoFactorAction(
  _prev: TwoFactorSetupState,
  formData: FormData,
): Promise<TwoFactorSetupState> {
  await requireUser();
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { message: password.error.issues[0]?.message };
  try {
    const res = await getAuth().api.enableTwoFactor({
      body: { password: password.data, method: "totp" },
      headers: await headers(),
    });
    if (res.method !== "totp") return { message: "No se pudo iniciar la activación." };
    const uri = res.totpURI;
    const secret = new URL(uri).searchParams.get("secret") ?? "";
    return {
      setup: {
        qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }),
        secret,
        backupCodes: res.backupCodes,
      },
    };
  } catch (e) {
    return { message: errorMessage(e, "No se pudo iniciar la activación.") };
  }
}

export async function regenerateBackupCodesAction(
  _prev: BackupCodesState,
  formData: FormData,
): Promise<BackupCodesState> {
  await requireUser();
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { message: password.error.issues[0]?.message };
  try {
    const res = await getAuth().api.generateBackupCodes({
      body: { password: password.data },
      headers: await headers(),
    });
    return { backupCodes: res.backupCodes };
  } catch (e) {
    return { message: errorMessage(e, "No se pudieron generar los códigos.") };
  }
}

/** Segundo paso del login: código de la app o código de respaldo. */
export async function verifyLoginTwoFactorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = codeSchema.safeParse(formData.get("code"));
  if (!code.success) return { message: code.error.issues[0]?.message };
  const backup = formData.get("backup") === "1";
  try {
    const api = getAuth().api;
    if (backup) await api.verifyBackupCode({ body: { code: code.data }, headers: await headers() });
    else await api.verifyTOTP({ body: { code: code.data }, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) {
      const c = String(e.body?.code ?? "");
      if (c.includes("INVALID_TWO_FACTOR_COOKIE") || c.includes("COOKIE")) {
        return {
          message: "Tu inicio de sesión venció. Vuelve a empezar.",
          errors: { expired: "1" },
        };
      }
    }
    return { message: errorMessage(e, "No se pudo verificar el código.") };
  }
  redirect("/dashboard");
}
