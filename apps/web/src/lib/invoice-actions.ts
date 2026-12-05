"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { invoiceInputSchema } from "@smart-collections/shared";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(error: { code?: string }, values: Record<string, string>): FormState {
  if (error.code === "23505") {
    return {
      errors: { invoice_number: "Ya existe una factura con ese número." },
      values,
      message: "Revisa los campos marcados.",
    };
  }
  if (error.code === "23503") {
    return {
      errors: { debtor_id: "Deudor no válido." },
      values,
      message: "Revisa los campos marcados.",
    };
  }
  return { message: "No se pudo guardar la factura.", values };
}

export async function createInvoiceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(invoiceInputSchema, formData);
  if (parsed.error) return parsed.error;
  const { supabase, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { status = "pending", ...rest } = parsed.data;
  const { error } = await supabase.from("invoices").insert({
    ...rest,
    status,
    amount_paid_usd: status === "paid" ? rest.amount_usd : 0,
    org_id: org.id,
  });
  if (error) return dbError(error, Object.fromEntries(formData) as Record<string, string>);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/facturas");
}

export async function updateInvoiceAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(invoiceInputSchema, formData);
  if (parsed.error) return parsed.error;
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { status, ...rest } = parsed.data;
  const { data, error } = await supabase
    .from("invoices")
    .update({
      ...rest,
      exchange_rate_bs: rest.exchange_rate_bs ?? null,
      ...(status && {
        status,
        amount_paid_usd: status === "paid" ? rest.amount_usd : undefined,
      }),
    })
    .eq("id", id)
    .select("id");
  if (error) return dbError(error, Object.fromEntries(formData) as Record<string, string>);
  if (!data?.length) return { message: "No se encontró la factura." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Factura actualizada." };
}

export async function markInvoicePaidAction(id: string) {
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return;
  const { data } = await supabase.from("invoices").select("amount_usd").eq("id", id).maybeSingle();
  if (!data) return;
  await supabase
    .from("invoices")
    .update({ status: "paid", amount_paid_usd: data.amount_usd })
    .eq("id", id);
  revalidatePath("/dashboard", "layout");
}

export async function deleteInvoiceAction(id: string) {
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) return;
  await supabase.from("invoices").delete().eq("id", id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/facturas");
}
