"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { parseForm, type FormState } from "@/lib/forms";

const credentialsSchema = z.object({
  email: z.string({ error: "Requerido" }).trim().email("Correo inválido"),
  password: z.string({ error: "Requerido" }).min(8, "Mínimo 8 caracteres").max(72),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

  try {
    await getAuth().api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) {
      return { message: "Correo o contraseña incorrectos.", values: { email: parsed.data.email } };
    }
    throw e;
  }
  redirect("/dashboard");
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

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
  try {
    await getAuth().api.requestPasswordReset({
      body: { email: parsed.data.email, redirectTo: "/reset-password" },
      headers: await headers(),
    });
  } catch (e) {
    if (!(e instanceof APIError)) throw e;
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
