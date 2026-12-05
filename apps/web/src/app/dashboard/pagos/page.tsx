import Link from "next/link";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_REPORT_STATUS_LABELS,
  formatUsd,
  paymentReportStatusSchema,
  type PaymentMethod,
  type PaymentReportStatus,
} from "@smart-collections/shared";
import {
  debtors as debtorsTable,
  desc,
  eq,
  invoices as invoicesTable,
  payment_reports,
} from "@smart-collections/db";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ReviewControls } from "@/components/review-controls";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Pagos reportados · Smart Collections" };

const FILTERS: { value: PaymentReportStatus | "todos"; label: string }[] = [
  { value: "pending_approval", label: "Pendientes" },
  { value: "approved", label: "Aprobados" },
  { value: "rejected", label: "Rechazados" },
  { value: "todos", label: "Todos" },
];

const BADGE: Record<PaymentReportStatus, string> = {
  pending_approval: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

const bs = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = new Intl.DateTimeFormat("es-VE", { dateStyle: "short", timeStyle: "short" });

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const { estado } = await searchParams;
  const parsed = paymentReportStatusSchema.safeParse(estado);
  const filter: PaymentReportStatus | "todos" = parsed.success
    ? parsed.data
    : estado === "todos"
      ? "todos"
      : "pending_approval";

  const { run, role } = await requireOrg();
  const canReview = canWrite(role);
  const rows = await run((tx) =>
    tx
      .select({
        id: payment_reports.id,
        method: payment_reports.method,
        reference_number: payment_reports.reference_number,
        amount_reported: payment_reports.amount_reported,
        currency: payment_reports.currency,
        amount_original: payment_reports.amount_original,
        rate_bs: payment_reports.rate_bs,
        receipt_image_path: payment_reports.receipt_image_path,
        status: payment_reports.status,
        review_note: payment_reports.review_note,
        reviewed_at: payment_reports.reviewed_at,
        created_at: payment_reports.created_at,
        inv_id: invoicesTable.id,
        inv_number: invoicesTable.invoice_number,
        inv_amount: invoicesTable.amount_usd,
        inv_paid: invoicesTable.amount_paid_usd,
        debtor_name: debtorsTable.name,
      })
      .from(payment_reports)
      .leftJoin(invoicesTable, eq(invoicesTable.id, payment_reports.invoice_id))
      .leftJoin(debtorsTable, eq(debtorsTable.id, invoicesTable.debtor_id))
      .where(filter === "todos" ? undefined : eq(payment_reports.status, filter))
      .orderBy(desc(payment_reports.created_at))
      .limit(200),
  );
  const reports = rows.map(({ inv_id, inv_number, inv_amount, inv_paid, debtor_name, ...r }) => ({
    ...r,
    invoices:
      inv_id === null
        ? null
        : {
            id: inv_id,
            invoice_number: inv_number as string,
            amount_usd: inv_amount as number,
            amount_paid_usd: inv_paid as number,
            debtors: { name: debtor_name },
          },
  }));

  return (
    <>
      <PageHeader
        title="Pagos reportados"
        description="Comprobantes que tus clientes envían desde el enlace de pago."
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {FILTERS.map((f) => {
          const active = f.value === filter;
          return (
            <Link
              key={f.value}
              href={f.value === "pending_approval" ? "/dashboard/pagos" : `?estado=${f.value}`}
              aria-current={active ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${
                active
                  ? "border-indigo-600 bg-indigo-50 font-medium text-indigo-700"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {!reports.length ? (
        <EmptyState
          title={filter === "pending_approval" ? "No hay pagos por revisar" : "Sin resultados"}
          description="Cuando un cliente reporte un pago desde su enlace, aparecerá aquí al instante."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Recibido</th>
                <th className="px-4 py-3">Factura</th>
                <th className="px-4 py-3">Método y referencia</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3">Comprobante</th>
                <th className="px-4 py-3">Estado</th>
                {canReview && <th className="px-4 py-3">Revisión</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((r) => {
                const status = r.status as PaymentReportStatus;
                const inv = r.invoices;
                return (
                  <tr key={r.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {when.format(new Date(r.created_at))}
                    </td>
                    <td className="px-4 py-3">
                      {inv ? (
                        <>
                          <Link
                            href={`/dashboard/facturas/${inv.id}`}
                            className="font-medium text-indigo-700 hover:underline"
                          >
                            {inv.invoice_number}
                          </Link>
                          <p className="text-xs text-slate-500">{inv.debtors?.name}</p>
                          <p className="text-xs text-slate-500">
                            Saldo {formatUsd(Number(inv.amount_usd) - Number(inv.amount_paid_usd))}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        {PAYMENT_METHOD_LABELS[r.method as PaymentMethod] ?? r.method}
                      </p>
                      <p className="font-mono text-xs text-slate-600">{r.reference_number}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <p className="font-semibold">{formatUsd(Number(r.amount_reported))}</p>
                      {r.currency === "VES" && r.amount_original != null && (
                        <p className="text-xs text-slate-500">
                          Bs {bs.format(Number(r.amount_original))}
                          {r.rate_bs != null && ` @ ${bs.format(Number(r.rate_bs))}`}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.receipt_image_path ? (
                        <a
                          href={`/dashboard/pagos/${r.id}/comprobante`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-700 hover:underline"
                        >
                          Ver comprobante
                        </a>
                      ) : (
                        <span className="text-slate-400">Sin comprobante</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[status]}`}
                      >
                        {PAYMENT_REPORT_STATUS_LABELS[status]}
                      </span>
                      {r.review_note && (
                        <p className="mt-1 max-w-48 text-xs text-slate-500">{r.review_note}</p>
                      )}
                    </td>
                    {canReview && (
                      <td className="px-4 py-3">
                        {status === "pending_approval" && inv ? (
                          <ReviewControls
                            reportId={r.id}
                            amountUsd={Number(r.amount_reported)}
                            maxUsd={Number(inv.amount_usd) - Number(inv.amount_paid_usd)}
                          />
                        ) : r.reviewed_at ? (
                          <span className="text-xs text-slate-500">
                            {when.format(new Date(r.reviewed_at))}
                          </span>
                        ) : null}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
