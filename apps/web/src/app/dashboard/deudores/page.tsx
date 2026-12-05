import Link from "next/link";
import { asc, debtors as debtorsTable, ilike, or } from "@smart-collections/db";
import { EmptyState, PageHeader, linkButton } from "@/components/ui/misc";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Deudores · Smart Collections" };

export default async function DebtorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { run, role } = await requireOrg();

  // se quitan comodines de LIKE para que el texto buscado se tome literal
  const term = q?.trim().replace(/[%_\\,()]/g, "");
  const debtors = await run((tx) =>
    tx
      .select({
        id: debtorsTable.id,
        name: debtorsTable.name,
        tax_id: debtorsTable.tax_id,
        email: debtorsTable.email,
        whatsapp_phone: debtorsTable.whatsapp_phone,
      })
      .from(debtorsTable)
      .where(
        term
          ? or(ilike(debtorsTable.name, `%${term}%`), ilike(debtorsTable.tax_id, `%${term}%`))
          : undefined,
      )
      .orderBy(asc(debtorsTable.name)),
  );

  return (
    <>
      <PageHeader
        title="Deudores"
        description="Clientes a los que les cobras."
        action={
          canWrite(role) && (
            <Link href="/dashboard/deudores/nuevo" className={linkButton}>
              Nuevo deudor
            </Link>
          )
        }
      />
      <form className="mb-4" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o RIF…"
          aria-label="Buscar deudores"
          className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
        />
      </form>
      {!debtors.length ? (
        <EmptyState
          title={term ? "Sin resultados" : "Aún no tienes deudores"}
          description={
            term
              ? "Prueba con otro nombre o RIF."
              : "Agrega tu primer deudor para poder registrarle facturas."
          }
          href={term || !canWrite(role) ? undefined : "/dashboard/deudores/nuevo"}
          cta="Nuevo deudor"
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">RIF</th>
                <th className="px-4 py-3">WhatsApp</th>
                <th className="px-4 py-3">Correo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {debtors.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/dashboard/deudores/${d.id}`}
                      className="text-indigo-700 hover:underline"
                    >
                      {d.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{d.tax_id ?? "—"}</td>
                  <td className="px-4 py-3">{d.whatsapp_phone}</td>
                  <td className="px-4 py-3">{d.email ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
