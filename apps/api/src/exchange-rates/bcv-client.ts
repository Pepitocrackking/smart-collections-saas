import { z } from "zod";

import { doFetch, type FetchResponse } from "../fetch-response";
/** Respuesta de DolarApi (`/v1/dolares/oficial`): solo usamos el promedio (o la venta). */
const bcvResponseSchema = z
  .object({
    promedio: z.number().positive().nullish(),
    venta: z.number().positive().nullish(),
  })
  .refine((v) => v.promedio != null || v.venta != null, "La respuesta no trae tasa.");

export class BcvRateError extends Error {}

/** Consulta la tasa oficial del BCV (Bs por USD). Lanza `BcvRateError` ante cualquier fallo. */
export async function fetchBcvRate(
  url: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<number> {
  let res: FetchResponse;
  try {
    res = await doFetch(fetchImpl, url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new BcvRateError(`No se pudo contactar la API de la tasa BCV: ${(e as Error).message}`);
  }
  if (!res.ok) throw new BcvRateError(`La API de la tasa BCV respondió ${res.status}.`);

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new BcvRateError("La API de la tasa BCV no devolvió JSON válido.");
  }
  const parsed = bcvResponseSchema.safeParse(json);
  if (!parsed.success)
    throw new BcvRateError("La API de la tasa BCV devolvió un formato inesperado.");

  const rate = (parsed.data.promedio ?? parsed.data.venta) as number;
  if (rate > 10_000_000) throw new BcvRateError("La tasa BCV recibida no es plausible.");
  return Math.round(rate * 10_000) / 10_000;
}

/** Día actual (YYYY-MM-DD) en hora de Caracas, que es el día al que pertenece la tasa. */
export function caracasToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(now);
}
