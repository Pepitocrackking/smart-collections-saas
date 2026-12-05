import { z } from "zod";
import { paymentMethodSchema } from "./enums";

/** Reporte de pago enviado desde el portal público (sin cuenta). */
export const createPaymentReportSchema = z.object({
  method: paymentMethodSchema,
  referenceNumber: z.string().trim().min(3).max(64),
  amountReported: z.number().positive().max(1_000_000),
});
export type CreatePaymentReportInput = z.infer<typeof createPaymentReportSchema>;
