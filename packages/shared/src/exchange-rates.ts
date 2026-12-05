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
