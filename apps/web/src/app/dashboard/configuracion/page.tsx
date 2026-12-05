import { sql } from "@smart-collections/db";
import { CopyButton } from "@/components/copy-button";
import { ConfirmButton } from "@/components/confirm-button";
import { OrgForm } from "@/components/org-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { regenerateWebhookSecretAction, updateOrganizationAction } from "@/lib/org-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Configuración · Smart Collections" };

export default async function SettingsPage() {
  const { run, org, role } = await requireOrg();
  // el secreto solo lo entrega la función a owner/admin
  const secret =
    canWrite(role) && org.webhook_url
      ? await run(async (tx) => {
          const r = await tx.execute(
            sql`select public.get_webhook_secret(${org.id}::uuid) as secret`,
          );
          return (r.rows[0]?.secret as string | null | undefined) ?? null;
        })
      : null;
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
      {secret && (
        <Card className="mt-6 max-w-3xl" aria-label="Secreto del webhook">
          <h2 className="mb-1 font-semibold">Secreto del webhook</h2>
          <p className="mb-3 text-sm text-slate-600">
            Cada envío lleva la cabecera <code>X-Signature: sha256=…</code> (HMAC-SHA256 de{" "}
            <code>{"{X-Timestamp}.{cuerpo}"}</code> con este secreto). Verifícala en tu flujo antes
            de actuar.
          </p>
          <p
            data-testid="webhook-secret"
            className="mb-3 break-all rounded bg-slate-50 p-2 font-mono text-xs text-slate-700"
          >
            {secret}
          </p>
          <div className="flex items-center gap-2">
            <CopyButton text={secret} label="Copiar secreto" />
            <form action={regenerateWebhookSecretAction}>
              <ConfirmButton
                message="¿Generar un secreto nuevo? El actual dejará de funcionar en tu flujo."
                className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Regenerar
              </ConfirmButton>
            </form>
          </div>
        </Card>
      )}
    </>
  );
}
