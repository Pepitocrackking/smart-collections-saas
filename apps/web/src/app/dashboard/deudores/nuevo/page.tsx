import { notFound } from "next/navigation";
import { DebtorForm } from "@/components/debtor-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { createDebtorAction } from "@/lib/debtor-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Nuevo deudor · Smart Collections" };

export default async function NewDebtorPage() {
  const { role } = await requireOrg();
  if (!canWrite(role)) notFound();
  return (
    <>
      <PageHeader title="Nuevo deudor" />
      <Card>
        <DebtorForm action={createDebtorAction} />
      </Card>
    </>
  );
}
