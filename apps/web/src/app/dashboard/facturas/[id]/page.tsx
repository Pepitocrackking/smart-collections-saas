import { notFound } from "next/navigation";
import { effectiveInvoiceStatus, formatUsd, type InvoiceStatus } from "@smart-collections/shared";
import { asc, debtors as debtorsTable, eq, invoices as invoicesTable } from "@smart-collections/db";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { InvoiceForm } from "@/components/invoice-form";
import { InvoiceHistory } from "@/components/invoice-history";
import { Card, PageHeader, StatusBadge } from "@/components/ui/misc";
import {
  deleteInvoiceAction,
  markInvoicePaidAction,
  rotateInvoiceTokenAction,
  updateInvoiceAction,
} from "@/lib/invoice-actions";
import { isUuid } from "@/lib/ids";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Factura · Smart Collections" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { run, role } = await requireOrg();
  const { invoice, debtors } = await run(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoicesTable)
      .where(eq(invoicesTable.id, id))
      .limit(1);
    if (!invoice) return { invoice: undefined, debtors: [] };
    const debtors = await tx
      .select({ id: debtorsTable.id, name: debtorsTable.name })
      .from(debtorsTable)
      .orderBy(asc(debtorsTable.name));
    return { invoice, debtors };
  });
  if (!invoice) notFound();

  const writable = canWrite(role);
  const shown = effectiveInvoiceStatus(invoice.status as InvoiceStatus, invoice.due_date);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const link = `${appUrl}/pay/${invoice.public_token}`;

  return (
    <>
      <PageHeader
        title={`Factura ${invoice.invoice_number}`}
        description={`${formatUsd(Number(invoice.amount_usd))} · vence ${invoice.due_date}`}
        action={<StatusBadge status={shown} />}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <InvoiceForm
            action={updateInvoiceAction.bind(null, id)}
            debtors={debtors}
            initial={{
              debtor_id: invoice.debtor_id,
              invoice_number: invoice.invoice_number,
              amount_usd: Number(invoice.amount_usd),
              due_date: invoice.due_date,
              exchange_rate_bs:
                invoice.exchange_rate_bs != null ? Number(invoice.exchange_rate_bs) : null,
              status: invoice.status,
            }}
            showStatus
            readOnly={!writable}
          />
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="mb-1 font-semibold">Enlace de pago</h2>
            <p className="mb-3 text-sm text-slate-600">
              El cliente verá su factura y podrá reportar el pago sin crear cuenta.
            </p>
            <p className="mb-3 break-all rounded bg-slate-50 p-2 text-xs text-slate-700">{link}</p>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton text={link} />
              {writable && (
                <form action={rotateInvoiceTokenAction.bind(null, id)}>
                  <ConfirmButton
                    message="¿Generar un enlace nuevo? El actual y los que ya enviaste dejarán de funcionar."
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Regenerar enlace
                  </ConfirmButton>
                </form>
              )}
            </div>
          </Card>
          <InvoiceHistory invoiceId={id} />
          {writable && invoice.status !== "paid" && (
            <Card>
              <h2 className="mb-1 font-semibold">Registrar pago</h2>
              <p className="mb-3 text-sm text-slate-600">
                Marca la factura como pagada por el total ({formatUsd(Number(invoice.amount_usd))}).
              </p>
              <form action={markInvoicePaidAction.bind(null, id)}>
                <ConfirmButton
                  message="¿Marcar esta factura como pagada?"
                  className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Marcar como pagada
                </ConfirmButton>
              </form>
            </Card>
          )}
          {writable && (
            <Card>
              <h2 className="mb-1 font-semibold text-red-700">Eliminar factura</h2>
              <form action={deleteInvoiceAction.bind(null, id)}>
                <ConfirmButton
                  message="¿Eliminar esta factura?"
                  className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Eliminar factura
                </ConfirmButton>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
