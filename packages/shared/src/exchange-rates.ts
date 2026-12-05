import { z } from "zod";

/** Override manual de la tasa Bs/USD de hoy para una organización. */
export const rateOverrideSchema = z.object({
  rateBs: z
    .number("La tasa debe ser un número.")
    .positive("La tasa debe ser mayor que 0.")
    .max(10_000_000, "La tasa es demasiado alta."),
});
export type RateOverrideInput = z.infer<typeof rateOverrideSchema>;

export type ExchangeRateSource = "bcv" | "manual";

/** Tasa vigente para una organización. */
export interface CurrentRate {
  /** Bolívares por 1 USD. */
  rateBs: number;
  /** Día (YYYY-MM-DD, hora de Caracas) al que corresponde la tasa. */
  rateDate: string;
  source: ExchangeRateSource;
  /** true si no hay tasa de hoy y se usa la última conocida. */
  stale: boolean;
}

/** Convierte USD a Bs con 2 decimales. */
export function usdToBs(amountUsd: number, rateBs: number): number {
  return Math.round(amountUsd * rateBs * 100) / 100;
}

/** Token público de una factura: 64 hex (244 bits aleatorios). */
export const PUBLIC_TOKEN_REGEX = /^[0-9a-f]{64}$/;

/**
 * Lo único que el portal público `/pay/:token` ve de una factura. Nunca incluye ids internos,
 * teléfono/correo del deudor ni notas.
 */
export interface PublicInvoiceView {
  organizationName: string;
  debtorName: string;
  invoiceNumber: string;
  amountUsd: number;
  amountPaidUsd: number;
  balanceUsd: number;
  dueDate: string;
  /** Estado efectivo: una pendiente ya vencida se muestra `overdue`. */
  status: "pending" | "in_review" | "paid" | "overdue";
  daysPastDue: number;
  paymentMethods: {
    zelle?: { email?: string; titular?: string };
    pago_movil?: { banco?: string; telefono?: string; cedula_rif?: string };
    transferencia?: { banco?: string; cuenta?: string; titular?: string; rif?: string };
  };
  /** Tasa Bs/USD vigente; null si no hay ninguna disponible. */
  rate: CurrentRate | null;
  /** Saldo en Bs a la tasa vigente (null si no hay tasa). */
  balanceBs: number | null;
}
