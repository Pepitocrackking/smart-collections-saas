import { NextResponse } from "next/server";
import { count, debtors, desc, eq, invoices, payment_reports, sql } from "@smart-collections/db";
import { runAs } from "@/lib/org";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Sustituye a Supabase Realtime: el panel consulta esto cada pocos segundos. Responde con el número
 * de pagos pendientes, los pendientes más recientes (para avisar de los nuevos) y una «huella» del
 * estado de facturas y pagos: si cambia, la página se refresca. Va con la sesión del usuario, así que
 * RLS decide qué organización ve.
 */
export async function GET() {
  const session = await getSession();
  if (!session) return new NextResponse("No autenticado", { status: 401 });

  const data = await runAs(session.user.id)(async (tx) => {
    const [pending] = await tx
      .select({ n: count() })
      .from(payment_reports)
      .where(eq(payment_reports.status, "pending_approval"));
    const latest = await tx
      .select({
        id: payment_reports.id,
        amount_reported: payment_reports.amount_reported,
        reference_number: payment_reports.reference_number,
        invoice_number: invoices.invoice_number,
        debtor_name: debtors.name,
      })
      .from(payment_reports)
      .leftJoin(invoices, eq(invoices.id, payment_reports.invoice_id))
      .leftJoin(debtors, eq(debtors.id, invoices.debtor_id))
      .where(eq(payment_reports.status, "pending_approval"))
      .orderBy(desc(payment_reports.created_at))
      .limit(5);
    const stamp = await tx.execute(sql`
      select concat_ws('|',
        (select count(*) from public.invoices),
        (select coalesce(max(updated_at)::text, '') from public.invoices),
        (select count(*) from public.payment_reports),
        (select coalesce(max(reviewed_at)::text, '') from public.payment_reports)
      ) as stamp`);
    return {
      pending: pending?.n ?? 0,
      latest,
      stamp: String(stamp.rows[0]?.stamp ?? ""),
    };
  });

  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
