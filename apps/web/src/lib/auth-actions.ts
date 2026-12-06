"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import {
  clearLoginLimit,
  forgotEmailExceeded,
  limitForgot,
  limitLogin,
  limitRegister,
  limitReset,
} from "@/lib/auth-limits";
import { parseForm, type FormState } from "@/lib/forms";

const credentialsSchema = z.object({
  email: z.string({ error: "Requerido" }).trim().email("Correo inválido"),
  password: z.string({ error: "Requerido" }).min(8, "Mínimo 8 caracteres").max(72),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

  const blocked = await limitLogin(parsed.data.email);
  if (blocked) return { message: blocked, values: { email: parsed.data.email } };

  let twoFactor = false;
  try {
    const res = await getAuth().api.signInEmail({ body: parsed.data, headers: await headers() });
    // con 2FA activo no hay sesión todavía: Better Auth deja una cookie de desafío y pide el código
    twoFactor = "twoFactorRedirect" in res && Boolean(res.twoFactorRedirect);
  } catch (e) {
    if (e instanceof APIError) {
      return { message: "Correo o contraseña incorrectos.", values: { email: parsed.data.email } };
    }
    throw e;
  }
  if (twoFactor) redirect("/login/2fa");
  await clearLoginLimit(parsed.data.email);
  redirect("/dashboard");
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

  const blocked = await limitRegister();
  if (blocked) return { message: blocked, values: { email: parsed.data.email } };

  try {
    await getAuth().api.signUpEmail({
      // el nombre es obligatorio en Better Auth; aún no se pide en el formulario
      body: { ...parsed.data, name: parsed.data.email.split("@")[0] ?? "usuario" },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) {
      const exists = /exist|already/i.test(`${e.body?.code ?? ""} ${e.message}`);
      return {
        message: exists
          ? "Ese correo ya tiene una cuenta. Inicia sesión."
          : "No se pudo crear la cuenta. Inténtalo de nuevo.",
        values: { email: parsed.data.email },
      };
    }
    throw e;
  }
  redirect("/onboarding");
}

export async function logoutAction() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/login");
}

const emailSchema = z.object({
  email: z.string({ error: "Requerido" }).trim().email("Correo inválido"),
});

/** Siempre responde lo mismo exista o no la cuenta, para no revelar qué correos están registrados. */
export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(emailSchema, formData);
  if (parsed.error) return parsed.error;
  const blocked = await limitForgot();
  if (blocked) return { message: blocked, values: { email: parsed.data.email } };
  // Superado el límite por correo se responde igual que siempre, pero no se envía nada: así no se
  // puede usar el formulario para inundar de correos a alguien ni saber si la cuenta existe.
  if (!(await forgotEmailExceeded(parsed.data.email))) {
    try {
      await getAuth().api.requestPasswordReset({
        body: { email: parsed.data.email, redirectTo: "/reset-password" },
        headers: await headers(),
      });
    } catch (e) {
      if (!(e instanceof APIError)) throw e;
    }
  }
  return {
    ok: true,
    message: "Si el correo tiene una cuenta, te enviamos un enlace para restablecer la contraseña.",
  };
}

const resetSchema = z
  .object({
    token: z.string({ error: "El enlace no es válido" }).min(1, "El enlace no es válido"),
    password: z.string({ error: "Requerido" }).min(8, "Mínimo 8 caracteres").max(72),
    confirm: z.string({ error: "Repite la contraseña" }),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden",
  });

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(resetSchema, formData);
  if (parsed.error) return { ...parsed.error, values: {} };
  const blocked = await limitReset();
  if (blocked) return { message: blocked };
  try {
    await getAuth().api.resetPassword({
      body: { newPassword: parsed.data.password, token: parsed.data.token },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) {
      return { message: "El enlace venció o ya se usó. Pide uno nuevo." };
    }
    throw e;
  }
  redirect("/login?reset=ok");
}
