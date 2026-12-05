import { notFound } from "next/navigation";
import { InvoiceForm } from "@/components/invoice-form";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { createInvoiceAction } from "@/lib/invoice-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Nueva factura · Smart Collections" };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ deudor?: string }>;
}) {
  const { deudor } = await searchParams;
  const { supabase, role } = await requireOrg();
  if (!canWrite(role)) notFound();
  const { data: debtors } = await supabase.from("debtors").select("id, name").order("name");

  return (
    <>
      <PageHeader title="Nueva factura" />
      {!debtors?.length ? (
        <EmptyState
          title="Primero crea un deudor"
          description="Cada factura se asocia a un deudor."
          href="/dashboard/deudores/nuevo"
          cta="Nuevo deudor"
        />
      ) : (
        <Card>
          <InvoiceForm action={createInvoiceAction} debtors={debtors} defaultDebtorId={deudor} />
        </Card>
      )}
    </>
  );
}
