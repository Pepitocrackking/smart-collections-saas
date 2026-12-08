import Link from "next/link";
import {
  effectiveInvoiceStatus,
  formatUsd,
  invoiceStatusSchema,
  type InvoiceStatus,
} from "@smart-collections/shared";
import { asc, debtors as debtorsTable, eq, invoices as invoicesTable } from "@smart-collections/db";
import { CopyButton } from "@/components/copy-button";
import { EmptyState, PageHeader, StatusBadge, linkButton } from "@/components/ui/misc";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Facturas · Smart Collections" };

const FILTERS: { value: "todas" | InvoiceStatus; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "pending", label: "Pendientes" },
  { value: "overdue", label: "Vencidas" },
  { value: "in_review", label: "En revisión" },
  { value: "paid", label: "Pagadas" },
];

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const { estado } = await searchParams;
  const filter = invoiceStatusSchema.safeParse(estado);
  const { run, role } = await requireOrg();

  const data = await run((tx) =>
    tx
      .select({
        id: invoicesTable.id,
        invoice_number: invoicesTable.invoice_number,
        amount_usd: invoicesTable.amount_usd,
        due_date: invoicesTable.due_date,
        status: invoicesTable.status,
        public_token: invoicesTable.public_token,
        debtor_name: debtorsTable.name,
      })
      .from(invoicesTable)
      .leftJoin(debtorsTable, eq(debtorsTable.id, invoicesTable.debtor_id))
      .orderBy(asc(invoicesTable.due_date)),
  );

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const invoices = data
    .map((i) => ({ ...i, shown: effectiveInvoiceStatus(i.status as InvoiceStatus, i.due_date) }))
    .filter((i) => !filter.success || i.shown === filter.data);

  return (
    <>
      <PageHeader
        title="Facturas"
        description="Cuentas por cobrar de tu empresa."
        action={
          canWrite(role) && (
            <Link href="/dashboard/facturas/nuevo" className={linkButton}>
              Nueva factura
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {FILTERS.map((f) => {
          const active =
            f.value === "todas" ? !filter.success : filter.success && filter.data === f.value;
          return (
            <Link
              key={f.value}
              href={
                f.value === "todas"
                  ? "/dashboard/facturas"
                  : `/dashboard/facturas?estado=${f.value}`
              }
              aria-current={active ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${
                active
                  ? "border-transparent bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30"
                  : "border-indigo-200 bg-white/80 text-slate-700 transition hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>
      {!invoices.length ? (
        <EmptyState
          title="No hay facturas"
          description={
            filter.success
              ? "No hay facturas con ese estado."
              : "Registra tu primera factura pendiente para empezar a cobrar."
          }
          href={filter.success || !canWrite(role) ? undefined : "/dashboard/facturas/nuevo"}
          cta="Nueva factura"
        />
      ) : (
        <div className="table-shell">
          <table className="data-table w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Factura</th>
                <th className="px-4 py-3">Deudor</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3">Vence</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Enlace de pago</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((i) => (
                <tr key={i.id} className="">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/dashboard/facturas/${i.id}`}
                      className="text-indigo-700 hover:underline"
                    >
                      {i.invoice_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{i.debtor_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatUsd(Number(i.amount_usd))}
                  </td>
                  <td className="px-4 py-3">{i.due_date}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={i.shown} />
                  </td>
                  <td className="px-4 py-3">
                    <CopyButton text={`${appUrl}/pay/${i.public_token}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
