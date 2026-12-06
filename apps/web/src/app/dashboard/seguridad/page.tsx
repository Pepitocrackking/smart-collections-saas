import { headers } from "next/headers";
import { TwoFactorPanel } from "@/components/two-factor-panel";
import { PageHeader } from "@/components/ui/misc";
import { getAuth } from "@/lib/auth";
import { requireOrg } from "@/lib/org";

export const metadata = { title: "Seguridad · Smart Collections" };

export default async function SecurityPage() {
  const { role } = await requireOrg();
  const session = await getAuth().api.getSession({ headers: await headers() });
  const enabled = Boolean(session?.user.twoFactorEnabled);
  return (
    <>
      <PageHeader
        title="Seguridad de tu cuenta"
        description="Verificación en dos pasos con una app de autenticación."
      />
      <div className="max-w-xl">
        {!enabled && role === "owner" && (
          <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Como propietario de la organización, te recomendamos activarla: protege los datos de tus
            clientes aunque alguien conozca tu contraseña.
          </p>
        )}
        <TwoFactorPanel enabled={enabled} />
      </div>
    </>
  );
}
