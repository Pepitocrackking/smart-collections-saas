"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { buildPaymentMethodsInfo, organizationInputSchema } from "@smart-collections/shared";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, findOrg, requireUser } from "@/lib/org";

export async function createOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(organizationInputSchema, formData);
  if (parsed.error) return parsed.error;

  const { supabase } = await requireUser();
  const { data: existing } = await supabase.from("organization_members").select("org_id").limit(1);
  if (existing && existing.length > 0) redirect("/dashboard");

  const { name, webhook_url, manager_email, manager_phone } = parsed.data;
  const { error } = await supabase.from("organizations").insert({
    name,
    webhook_url: webhook_url ?? null,
    manager_email: manager_email ?? null,
    manager_phone: manager_phone ?? null,
    payment_methods_info: buildPaymentMethodsInfo(parsed.data),
  });
  if (error)
    return {
      message: "No se pudo crear la organización.",
      values: parsed.data as Record<string, string>,
    };
  redirect("/dashboard");
}

export async function updateOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(organizationInputSchema, formData);
  if (parsed.error) return parsed.error;

  const { supabase, org, role } = await findOrg();
  if (!org || !role) redirect("/onboarding");
  if (!canWrite(role)) return { message: "Tu rol es de solo lectura." };

  const { name, webhook_url, manager_email, manager_phone } = parsed.data;
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name,
      webhook_url: webhook_url ?? null,
      manager_email: manager_email ?? null,
      manager_phone: manager_phone ?? null,
      payment_methods_info: buildPaymentMethodsInfo(parsed.data),
    })
    .eq("id", org.id)
    .select("id");
  if (error || !data?.length) return { message: "No se pudo guardar la configuración." };

  // con webhook configurado siempre hay un secreto para firmar (se crea la primera vez)
  if (webhook_url) await supabase.rpc("ensure_webhook_secret", { p_org: org.id });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Configuración guardada." };
}

/** Genera un secreto nuevo para firmar el webhook (el anterior deja de valer). */
export async function regenerateWebhookSecretAction() {
  const { supabase, org, role } = await findOrg();
  if (!org || !role || !canWrite(role)) return;
  await supabase.rpc("ensure_webhook_secret", { p_org: org.id, p_regenerate: true });
  revalidatePath("/dashboard/configuracion");
}
