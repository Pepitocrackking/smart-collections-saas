"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { debtorInputSchema } from "@smart-collections/shared";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(error: { code?: string }, values: Record<string, string>): FormState {
  if (error.code === "23505") {
    return {
      errors: { tax_id: "Ya existe un deudor con ese RIF/cédula." },
      values,
      message: "Revisa los campos marcados.",
    };
  }
  return { message: "No se pudo guardar el deudor.", values };
}

export async function createDebtorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(debtorInputSchema, formData);
  if (parsed.error) return parsed.error;
  const { supabase, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { error } = await supabase.from("debtors").insert({ ...parsed.data, org_id: org.id });
  if (error) return dbError(error, Object.fromEntries(formData) as Record<string, string>);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/deudores");
}

export async function updateDebtorAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(debtorInputSchema, formData);
  if (parsed.error) return parsed.error;
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { data, error } = await supabase
    .from("debtors")
    .update({
      ...parsed.data,
      tax_id: parsed.data.tax_id ?? null,
      email: parsed.data.email ?? null,
      notes: parsed.data.notes ?? null,
    })
    .eq("id", id)
    .select("id");
  if (error) return dbError(error, Object.fromEntries(formData) as Record<string, string>);
  if (!data?.length) return { message: "No se encontró el deudor." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Deudor actualizado." };
}

export async function deleteDebtorAction(id: string) {
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return;
  await supabase.from("debtors").delete().eq("id", id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/deudores");
}
