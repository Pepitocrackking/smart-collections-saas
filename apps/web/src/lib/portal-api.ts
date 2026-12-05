import { headers } from "next/headers";
import type { PublicInvoiceView } from "@smart-collections/shared";

const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Pide al API la vista pública de una factura. `null` = el enlace no existe. */
export async function fetchPublicInvoice(token: string): Promise<PublicInvoiceView | null> {
  // el API limita por IP: le pasamos la del visitante, no la de este servidor
  const forwarded = (await headers()).get("x-forwarded-for");
  const res = await fetch(`${API_URL}/public/invoices/${encodeURIComponent(token)}`, {
    cache: "no-store",
    headers: forwarded ? { "x-forwarded-for": forwarded } : {},
  });
  if (res.status === 429)
    throw new Error("Demasiadas solicitudes. Intenta de nuevo en unos minutos.");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`El portal no pudo cargar la factura (${res.status}).`);
  return (await res.json()) as PublicInvoiceView;
}
