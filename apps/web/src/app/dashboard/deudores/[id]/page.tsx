import Link from "next/link";
import { notFound } from "next/navigation";
import {
  debtors as debtorsTable,
  desc,
  eq,
  invoices as invoicesTable,
} from "@smart-collections/db";
import { effectiveInvoiceStatus, formatUsd, type InvoiceStatus } from "@smart-collections/shared";
import { ConfirmButton } from "@/components/confirm-button";
import { DebtorForm } from "@/components/debtor-form";
import { Card, PageHeader, StatusBadge, linkButtonSecondary } from "@/components/ui/misc";
import { deleteDebtorAction, updateDebtorAction } from "@/lib/debtor-actions";
import { isUuid } from "@/lib/ids";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Deudor · Smart Collections" };

export default async function DebtorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { run, role } = await requireOrg();
  const { debtor, invoices } = await run(async (tx) => {
    const [debtor] = await tx.select().from(debtorsTable).where(eq(debtorsTable.id, id)).limit(1);
    if (!debtor) return { debtor: undefined, invoices: [] };
    const invoices = await tx
      .select({
        id: invoicesTable.id,
        invoice_number: invoicesTable.invoice_number,
        amount_usd: invoicesTable.amount_usd,
        due_date: invoicesTable.due_date,
        status: invoicesTable.status,
      })
      .from(invoicesTable)
      .where(eq(invoicesTable.debtor_id, id))
      .orderBy(desc(invoicesTable.due_date));
    return { debtor, invoices };
  });
  if (!debtor) notFound();
  const writable = canWrite(role);

  return (
    <>
      <PageHeader
        title={debtor.name}
        description={writable ? "Edita los datos del deudor." : "Solo lectura."}
        action={
          writable && (
            <Link href={`/dashboard/facturas/nuevo?deudor=${id}`} className={linkButtonSecondary}>
              Nueva factura
            </Link>
          )
        }
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <DebtorForm
            action={updateDebtorAction.bind(null, id)}
            initial={debtor}
            readOnly={!writable}
          />
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="mb-3 font-semibold">Facturas</h2>
            {!invoices.length ? (
              <p className="text-sm text-slate-600">Este deudor no tiene facturas.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {invoices.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link
                      href={`/dashboard/facturas/${i.id}`}
                      className="font-medium text-indigo-700 hover:underline"
                    >
                      {i.invoice_number}
                    </Link>
                    <span className="text-slate-600">
                      {formatUsd(Number(i.amount_usd))} · vence {i.due_date}
                    </span>
                    <StatusBadge
                      status={effectiveInvoiceStatus(i.status as InvoiceStatus, i.due_date)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {writable && (
            <Card>
              <h2 className="mb-1 font-semibold text-red-700">Eliminar deudor</h2>
              <p className="mb-3 text-sm text-slate-600">
                También se eliminarán todas sus facturas. Esta acción no se puede deshacer.
              </p>
              <form action={deleteDebtorAction.bind(null, id)}>
                <ConfirmButton
                  message="¿Eliminar este deudor y todas sus facturas?"
                  className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Eliminar deudor
                </ConfirmButton>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
