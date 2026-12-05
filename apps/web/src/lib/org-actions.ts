"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { buildPaymentMethodsInfo, organizationInputSchema } from "@smart-collections/shared";
import { eq, organization_members, organizations, sql } from "@smart-collections/db";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, findOrg, runAs } from "@/lib/org";
import { requireUser } from "@/lib/session";

export async function createOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(organizationInputSchema, formData);
  if (parsed.error) return parsed.error;

  const { user } = await requireUser();
  const run = runAs(user.id);
  const existing = await run((tx) =>
    tx.select({ org_id: organization_members.org_id }).from(organization_members).limit(1),
  );
  if (existing.length > 0) redirect("/dashboard");

  const { name, webhook_url, manager_email, manager_phone } = parsed.data;
  try {
    // un trigger fija created_by = auth.uid() y agrega al creador como owner
    await run((tx) =>
      tx.insert(organizations).values({
        name,
        webhook_url: webhook_url ?? null,
        manager_email: manager_email ?? null,
        manager_phone: manager_phone ?? null,
        payment_methods_info: buildPaymentMethodsInfo(parsed.data),
      }),
    );
  } catch {
    return {
      message: "No se pudo crear la organización.",
      values: parsed.data as Record<string, string>,
    };
  }
  redirect("/dashboard");
}

export async function updateOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(organizationInputSchema, formData);
  if (parsed.error) return parsed.error;

  const { run, org, role } = await findOrg();
  if (!org || !role) redirect("/onboarding");
  if (!canWrite(role)) return { message: "Tu rol es de solo lectura." };

  const { name, webhook_url, manager_email, manager_phone } = parsed.data;
  try {
    const updated = await run((tx) =>
      tx
        .update(organizations)
        .set({
          name,
          webhook_url: webhook_url ?? null,
          manager_email: manager_email ?? null,
          manager_phone: manager_phone ?? null,
          payment_methods_info: buildPaymentMethodsInfo(parsed.data),
        })
        .where(eq(organizations.id, org.id))
        .returning({ id: organizations.id }),
    );
    if (!updated.length) return { message: "No se pudo guardar la configuración." };

    // con webhook configurado siempre hay un secreto para firmar (se crea la primera vez)
    if (webhook_url) {
      await run((tx) => tx.execute(sql`select public.ensure_webhook_secret(${org.id}::uuid)`));
    }
  } catch {
    return { message: "No se pudo guardar la configuración." };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Configuración guardada." };
}

/** Genera un secreto nuevo para firmar el webhook (el anterior deja de valer). */
export async function regenerateWebhookSecretAction() {
  const { run, org, role } = await findOrg();
  if (!org || !role || !canWrite(role)) return;
  await run((tx) => tx.execute(sql`select public.ensure_webhook_secret(${org.id}::uuid, true)`));
  revalidatePath("/dashboard/configuracion");
}
