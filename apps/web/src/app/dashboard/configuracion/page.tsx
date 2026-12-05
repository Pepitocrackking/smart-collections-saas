import { OrgForm } from "@/components/org-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { updateOrganizationAction } from "@/lib/org-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Configuración · Smart Collections" };

export default async function SettingsPage() {
  const { org, role } = await requireOrg();
  return (
    <>
      <PageHeader
        title="Configuración"
        description={
          canWrite(role)
            ? "Datos de tu empresa y métodos de pago que verán tus clientes."
            : "Solo lectura: tu rol no permite editar la configuración."
        }
      />
      <Card className="max-w-3xl">
        <OrgForm
          action={updateOrganizationAction}
          initial={org}
          submitLabel="Guardar cambios"
          showWebhook
          readOnly={!canWrite(role)}
        />
      </Card>
    </>
  );
}
