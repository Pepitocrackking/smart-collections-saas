import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { eq, payment_reports } from "@smart-collections/db";
import { isUuid } from "@/lib/ids";
import { runAs } from "@/lib/org";
import { getSession } from "@/lib/session";
import { getStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Abre el comprobante de un reporte de pago. El archivo es privado: RLS garantiza que solo miembros
 * de la organización del reporte encuentren su ruta; con S3/R2 se redirige a una URL firmada de 60 s
 * y con disco local el propio servidor lo transmite.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return new NextResponse("No autenticado", { status: 401 });
  if (!isUuid(id)) return new NextResponse("Sin comprobante", { status: 404 });

  const [report] = await runAs(session.user.id)((tx) =>
    tx
      .select({ path: payment_reports.receipt_image_path })
      .from(payment_reports)
      .where(eq(payment_reports.id, id))
      .limit(1),
  );
  if (!report?.path) return new NextResponse("Sin comprobante", { status: 404 });

  let access;
  try {
    access = await getStorage().open(report.path, 60);
  } catch {
    return new NextResponse("No se pudo abrir el comprobante", { status: 502 });
  }
  if (!access) return new NextResponse("Sin comprobante", { status: 404 });

  if (access.kind === "redirect") {
    const res = NextResponse.redirect(access.url);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  return new NextResponse(Readable.toWeb(access.body as Readable) as ReadableStream, {
    headers: {
      "Content-Type": access.contentType,
      "Content-Length": String(access.size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
