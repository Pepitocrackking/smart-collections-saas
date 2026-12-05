import { notFound } from "next/navigation";
import { ImportWizard } from "@/components/import-wizard";
import { PageHeader } from "@/components/ui/misc";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Importar · Smart Collections" };

export default async function ImportPage() {
  const { role } = await requireOrg();
  if (!canWrite(role)) notFound();

  return (
    <>
      <PageHeader
        title="Importar facturas"
        description="Sube un CSV o Excel (Saint, Odoo, etc.), indica qué columna es cada dato y revisa antes de importar."
      />
      <ImportWizard />
    </>
  );
}
