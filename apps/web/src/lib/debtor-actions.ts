"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { debtorInputSchema } from "@smart-collections/shared";
import { debtors, eq, pgError } from "@smart-collections/db";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(e: unknown, values: Record<string, string>): FormState {
  if (pgError(e)?.code === "23505") {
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
  const { run, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  try {
    await run((tx) => tx.insert(debtors).values({ ...parsed.data, org_id: org.id }));
  } catch (e) {
    return dbError(e, Object.fromEntries(formData) as Record<string, string>);
  }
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
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  let updated: { id: string }[];
  try {
    updated = await run((tx) =>
      tx
        .update(debtors)
        .set({
          ...parsed.data,
          tax_id: parsed.data.tax_id ?? null,
          email: parsed.data.email ?? null,
          notes: parsed.data.notes ?? null,
        })
        .where(eq(debtors.id, id))
        .returning({ id: debtors.id }),
    );
  } catch (e) {
    return dbError(e, Object.fromEntries(formData) as Record<string, string>);
  }
  if (!updated.length) return { message: "No se encontró el deudor." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Deudor actualizado." };
}

export async function deleteDebtorAction(id: string) {
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return;
  await run((tx) => tx.delete(debtors).where(eq(debtors.id, id)));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/deudores");
}
