import { z } from "zod";
import { paymentMethodSchema } from "./enums";

export const PAYMENT_CURRENCIES = ["USD", "VES"] as const;
export const paymentCurrencySchema = z.enum(PAYMENT_CURRENCIES);
export type PaymentCurrency = z.infer<typeof paymentCurrencySchema>;

/** Límites del comprobante que sube el cliente desde el portal. */
export const RECEIPT_LIMITS = {
  maxBytes: 4 * 1024 * 1024,
  mimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
} as const;

/** Reporte de pago enviado desde el portal público (sin cuenta). */
export const createPaymentReportSchema = z.object({
  method: paymentMethodSchema,
  referenceNumber: z.string().trim().min(3).max(64),
  /** Monto pagado, expresado en `currency`. */
  amountReported: z.number().positive().max(1_000_000_000),
  currency: paymentCurrencySchema.default("USD"),
});
export type CreatePaymentReportInput = z.infer<typeof createPaymentReportSchema>;

export interface PaymentReportResponse {
  id: string;
  /** Equivalente en USD con el que quedó registrado. */
  amountUsd: number;
  receiptUploaded: boolean;
}
