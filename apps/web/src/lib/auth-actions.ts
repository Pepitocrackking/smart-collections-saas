"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseForm, type FormState } from "@/lib/forms";

const credentialsSchema = z.object({
  email: z.string({ error: "Requerido" }).trim().email("Correo inválido"),
  password: z.string({ error: "Requerido" }).min(8, "Mínimo 8 caracteres").max(72),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { message: "Correo o contraseña incorrectos.", values: { email: parsed.data.email } };
  }
  redirect("/dashboard");
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(credentialsSchema, formData);
  if (parsed.error) return { ...parsed.error, values: { email: parsed.error.values?.email ?? "" } };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    const msg = /already|registered/i.test(error.message)
      ? "Ese correo ya tiene una cuenta. Inicia sesión."
      : "No se pudo crear la cuenta. Inténtalo de nuevo.";
    return { message: msg, values: { email: parsed.data.email } };
  }
  // Con confirmación de correo activa (Supabase cloud) no hay sesión todavía
  if (!data.session) {
    return {
      ok: true,
      message: "Cuenta creada. Revisa tu correo para confirmarla e inicia sesión.",
    };
  }
  redirect("/onboarding");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
