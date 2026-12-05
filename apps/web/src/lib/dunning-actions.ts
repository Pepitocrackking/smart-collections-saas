"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dunningRuleInputSchema } from "@smart-collections/shared";
import { dunning_rules, eq, pgError } from "@smart-collections/db";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(e: unknown, values: Record<string, string>): FormState {
  if (pgError(e)?.code === "23505") {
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
  const { run, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  try {
    await run((tx) => tx.insert(dunning_rules).values({ ...parsed.data, org_id: org.id }));
  } catch (e) {
    return dbError(e, rawValues(formData));
  }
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
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  let updated: { id: string }[];
  try {
    updated = await run((tx) =>
      tx
        .update(dunning_rules)
        .set(parsed.data)
        .where(eq(dunning_rules.id, id))
        .returning({ id: dunning_rules.id }),
    );
  } catch (e) {
    return dbError(e, rawValues(formData));
  }
  if (!updated.length) return { message: "No se encontró la regla." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Regla actualizada." };
}

export async function toggleRuleAction(id: string, active: boolean) {
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return;
  await run((tx) => tx.update(dunning_rules).set({ active }).where(eq(dunning_rules.id, id)));
  revalidatePath("/dashboard/cobranza");
}

export async function deleteRuleAction(id: string) {
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return;
  await run((tx) => tx.delete(dunning_rules).where(eq(dunning_rules.id, id)));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/cobranza");
}
