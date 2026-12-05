"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dunningRuleInputSchema } from "@smart-collections/shared";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(error: { code?: string }, values: Record<string, string>): FormState {
  if (error.code === "23505") {
    return {
      errors: { days_offset: "Ya existe una regla para ese día y canal." },
      values,
      message: "Revisa los campos marcados.",
    };
  }
  return { message: "No se pudo guardar la regla.", values };
}

/** Los checkboxes desmarcados no viajan en el FormData: se devuelven al formulario como "". */
function rawValues(formData: FormData) {
  const values = Object.fromEntries(
    [...formData.entries()].filter(([, v]) => typeof v === "string"),
  ) as Record<string, string>;
  return { ...values, active: values.active ?? "", notify_manager: values.notify_manager ?? "" };
}

export async function createRuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(dunningRuleInputSchema, formData);
  if (parsed.error) return { ...parsed.error, values: rawValues(formData) };
  const { supabase, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { error } = await supabase.from("dunning_rules").insert({ ...parsed.data, org_id: org.id });
  if (error) return dbError(error, rawValues(formData));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/cobranza");
}

export async function updateRuleAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(dunningRuleInputSchema, formData);
  if (parsed.error) return { ...parsed.error, values: rawValues(formData) };
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { data, error } = await supabase
    .from("dunning_rules")
    .update(parsed.data)
    .eq("id", id)
    .select("id");
  if (error) return dbError(error, rawValues(formData));
  if (!data?.length) return { message: "No se encontró la regla." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Regla actualizada." };
}

export async function toggleRuleAction(id: string, active: boolean) {
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return;
  await supabase.from("dunning_rules").update({ active }).eq("id", id);
  revalidatePath("/dashboard/cobranza");
}

export async function deleteRuleAction(id: string) {
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return;
  await supabase.from("dunning_rules").delete().eq("id", id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/cobranza");
}
