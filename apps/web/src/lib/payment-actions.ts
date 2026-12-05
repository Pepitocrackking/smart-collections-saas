"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pgError, sql } from "@smart-collections/db";
import { formToObject, type FormState } from "@/lib/forms";
import { canWrite, requireOrg } from "@/lib/org";

const reviewSchema = z.object({
  reportId: z.guid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
  amount: z.string().optional(),
});

const ERRORS: Record<string, string> = {
  forbidden: "Tu rol no permite revisar pagos.",
  report_not_found: "El reporte ya no existe.",
  already_reviewed: "Este reporte ya fue revisado por otra persona. Recarga la página.",
  invoice_paid: "La factura ya está pagada. Puedes rechazar este reporte.",
  invalid_amount: "El monto a acreditar debe ser mayor que 0.",
  note_required: "Indica el motivo del rechazo.",
};

/** "1.234,50" / "1234.5" → número; NaN si no es válido. */
function parseAmount(raw: string): number {
  let t = raw.trim().replace(/\s/g, "");
  if (t.includes(",") && t.includes(".")) {
    t =
      t.lastIndexOf(",") > t.lastIndexOf(".")
        ? t.replace(/\./g, "").replace(",", ".")
        : t.replace(/,/g, "");
  } else if (t.includes(",")) t = t.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

/** Aprueba o rechaza un reporte de pago (la autorización real la hace la función SQL). */
export async function reviewPaymentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = reviewSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { message: "Datos de revisión no válidos." };
  const { reportId, decision, note, amount } = parsed.data;

  const { run, role } = await requireOrg();
  if (!canWrite(role)) return { message: ERRORS.forbidden };

  const approve = decision === "approve";
  let amountUsd: number | null = null;
  if (approve && amount) {
    amountUsd = parseAmount(amount);
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) return { message: ERRORS.invalid_amount };
  }

  try {
    await run((tx) =>
      tx.execute(
        sql`select public.review_payment_report(
          ${reportId}::uuid, ${approve}::boolean, ${note ?? null}::text, ${amountUsd}::numeric)`,
      ),
    );
  } catch (e) {
    const message = pgError(e)?.message ?? "";
    const key = Object.keys(ERRORS).find((k) => message.includes(k));
    return { message: key ? ERRORS[key] : "No se pudo registrar la revisión. Intenta de nuevo." };
  }

  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: approve ? "Pago aprobado y aplicado a la factura." : "Reporte rechazado.",
  };
}
