"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { invoiceInputSchema } from "@smart-collections/shared";
import { eq, invoices, pgError, sql } from "@smart-collections/db";
import { parseForm, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const READ_ONLY = { message: "Tu rol es de solo lectura." } satisfies FormState;

function dbError(e: unknown, values: Record<string, string>): FormState {
  const code = pgError(e)?.code;
  if (code === "23505") {
    return {
      errors: { invoice_number: "Ya existe una factura con ese número." },
      values,
      message: "Revisa los campos marcados.",
    };
  }
  if (code === "23503") {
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
  const { run, org, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { status = "pending", ...rest } = parsed.data;
  try {
    await run((tx) =>
      tx.insert(invoices).values({
        ...rest,
        status,
        amount_paid_usd: status === "paid" ? rest.amount_usd : 0,
        org_id: org.id,
      }),
    );
  } catch (e) {
    return dbError(e, Object.fromEntries(formData) as Record<string, string>);
  }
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
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return READ_ONLY;

  const { status, ...rest } = parsed.data;
  let updated: { id: string }[];
  try {
    updated = await run((tx) =>
      tx
        .update(invoices)
        .set({
          ...rest,
          exchange_rate_bs: rest.exchange_rate_bs ?? null,
          ...(status && {
            status,
            amount_paid_usd: status === "paid" ? rest.amount_usd : undefined,
          }),
        })
        .where(eq(invoices.id, id))
        .returning({ id: invoices.id }),
    );
  } catch (e) {
    return dbError(e, Object.fromEntries(formData) as Record<string, string>);
  }
  if (!updated.length) return { message: "No se encontró la factura." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Factura actualizada." };
}

export async function markInvoicePaidAction(id: string) {
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return;
  await run(async (tx) => {
    const [inv] = await tx
      .select({ amount_usd: invoices.amount_usd })
      .from(invoices)
      .where(eq(invoices.id, id))
      .limit(1);
    if (!inv) return;
    await tx
      .update(invoices)
      .set({ status: "paid", amount_paid_usd: inv.amount_usd })
      .where(eq(invoices.id, id));
  });
  revalidatePath("/dashboard", "layout");
}

export async function deleteInvoiceAction(id: string) {
  const { run, role } = await requireOrg();
  if (!canWrite(role)) return;
  await run((tx) => tx.delete(invoices).where(eq(invoices.id, id)));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/facturas");
}

/** Genera un enlace de pago nuevo: el anterior (también los ya enviados por WhatsApp o correo) deja de funcionar. */
export async function rotateInvoiceTokenAction(id: string) {
  const { run, role } = await requireOrg();
  // la base lo exige también (owner/admin); aquí solo se evita la llamada inútil de un viewer
  if (!canWrite(role)) return;
  await run((tx) => tx.execute(sql`select public.rotate_invoice_token(${id}::uuid)`));
  revalidatePath("/dashboard", "layout");
}
