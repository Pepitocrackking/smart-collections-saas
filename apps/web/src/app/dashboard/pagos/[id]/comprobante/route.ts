import { NextResponse } from "next/server";
import { toPublicSupabaseUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Abre el comprobante de un reporte de pago. El bucket es privado: se genera una URL firmada de
 * 60 segundos a pedido. RLS garantiza que solo miembros de la organización del reporte lo vean.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return new NextResponse("No autenticado", { status: 401 });

  const { data: report } = await supabase
    .from("payment_reports")
    .select("receipt_image_path")
    .eq("id", id)
    .maybeSingle();
  if (!report?.receipt_image_path) return new NextResponse("Sin comprobante", { status: 404 });

  const { data, error } = await supabase.storage
    .from("payment_receipts")
    .createSignedUrl(report.receipt_image_path, 60);
  if (error || !data) return new NextResponse("No se pudo abrir el comprobante", { status: 502 });

  const res = NextResponse.redirect(toPublicSupabaseUrl(data.signedUrl));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
