import type { PublicInvoiceView } from "@smart-collections/shared";

const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Pide al API la vista pública de una factura. `null` = el enlace no existe. */
export async function fetchPublicInvoice(token: string): Promise<PublicInvoiceView | null> {
  const res = await fetch(`${API_URL}/public/invoices/${encodeURIComponent(token)}`, {
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`El portal no pudo cargar la factura (${res.status}).`);
  return (await res.json()) as PublicInvoiceView;
}
