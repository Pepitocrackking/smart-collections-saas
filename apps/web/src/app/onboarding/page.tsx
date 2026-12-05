import { redirect } from "next/navigation";
import { OrgForm } from "@/components/org-form";
import { createOrganizationAction } from "@/lib/org-actions";
import { findOrg } from "@/lib/org";

export const metadata = { title: "Crea tu organización · Smart Collections" };

export default async function OnboardingPage() {
  const { org } = await findOrg();
  if (org) redirect("/dashboard");

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Configura tu empresa</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Estos datos de pago se mostrarán a tus clientes en el portal. Podrás cambiarlos después.
      </p>
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <OrgForm action={createOrganizationAction} submitLabel="Crear organización" />
      </div>
    </main>
  );
}
