import Link from "next/link";
import { describeOffset } from "@smart-collections/shared";
import { DunningSimulator } from "@/components/dunning-simulator";
import { RunDunningButton } from "@/components/run-dunning-button";
import { EmptyState, PageHeader, linkButton } from "@/components/ui/misc";
import { toggleRuleAction } from "@/lib/dunning-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Cobranza · Smart Collections" };

const CHANNEL = { whatsapp: "WhatsApp", email: "Correo" } as const;
const when = new Intl.DateTimeFormat("es-VE", { dateStyle: "short", timeStyle: "short" });
const LOG_LABEL: Record<string, string> = {
  queued: "En cola",
  sent: "Enviado",
  simulated: "Simulado",
  failed: "Fallido",
};
const LOG_BADGE: Record<string, string> = {
  queued: "bg-amber-100 text-amber-800",
  sent: "bg-emerald-100 text-emerald-800",
  simulated: "bg-sky-100 text-sky-800",
  failed: "bg-red-100 text-red-800",
};

export default async function DunningPage() {
  const { supabase, role } = await requireOrg();
  const { data: rules } = await supabase
    .from("dunning_rules")
    .select("id, name, days_offset, channel, template, notify_manager, active")
    .order("days_offset", { ascending: true });
  const writable = canWrite(role);
  const { data: logs } = await supabase
    .from("message_logs")
    .select(
      "id, channel, provider, recipient, status, attempts, error, is_manager_alert, created_at, sent_at, invoices(id, invoice_number, debtors(name))",
    )
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <>
      <PageHeader
        title="Cobranza automática"
        description="Reglas escalonadas: cuándo y por qué canal se recuerda cada factura."
        action={
          writable && (
            <div className="flex items-start gap-3">
              <RunDunningButton />
              <Link href="/dashboard/cobranza/nuevo" className={linkButton}>
                Nueva regla
              </Link>
            </div>
          )
        }
      />

      {writable && !!rules?.length && <DunningSimulator />}

      {!rules?.length ? (
        <EmptyState
          title="Aún no tienes reglas"
          description="Crea tu primera regla, por ejemplo un recordatorio 3 días antes del vencimiento."
          href={writable ? "/dashboard/cobranza/nuevo" : undefined}
          cta="Nueva regla"
        />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Reglas de cobranza">
          {rules.map((r) => (
            <li
              key={r.id}
              data-testid="rule"
              className={`rounded-lg border bg-white p-4 shadow-sm ${r.active ? "border-slate-200" : "border-slate-200 opacity-60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/cobranza/${r.id}`}
                    className="font-semibold text-indigo-700 hover:underline"
                  >
                    {r.name}
                  </Link>
                  <p className="text-sm text-slate-600">
                    {describeOffset(r.days_offset)} ·{" "}
                    {CHANNEL[r.channel as keyof typeof CHANNEL] ?? r.channel}
                    {r.notify_manager && " · alerta al gerente"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${r.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                  >
                    {r.active ? "Activa" : "Pausada"}
                  </span>
                  {writable && (
                    <form action={toggleRuleAction.bind(null, r.id, !r.active)}>
                      <button
                        type="submit"
                        className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {r.active ? "Pausar" : "Activar"}
                      </button>
                    </form>
                  )}
                </div>
              </div>
              <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-sm text-slate-500">
                {r.template}
              </p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-3 mt-10 text-lg font-semibold">Historial de envíos</h2>
      {!logs?.length ? (
        <p className="text-sm text-slate-600">
          Aún no se ha enviado ningún recordatorio. Pulsa «Ejecutar ahora» o espera al proceso
          diario.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm" aria-label="Historial de envíos">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Factura</th>
                <th className="px-4 py-3">Destinatario</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((m) => (
                <tr key={m.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {when.format(new Date(m.sent_at ?? m.created_at))}
                  </td>
                  <td className="px-4 py-3">
                    {m.invoices ? (
                      <>
                        <Link
                          href={`/dashboard/facturas/${m.invoices.id}`}
                          className="font-medium text-indigo-700 hover:underline"
                        >
                          {m.invoices.invoice_number}
                        </Link>
                        <p className="text-xs text-slate-500">{m.invoices.debtors?.name}</p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {m.recipient}
                    {m.is_manager_alert && (
                      <span className="ml-2 rounded bg-violet-100 px-1.5 py-0.5 text-xs text-violet-700">
                        alerta interna
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {CHANNEL[m.channel as keyof typeof CHANNEL] ?? m.channel}
                    <p className="text-xs text-slate-500">{m.provider}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${LOG_BADGE[m.status] ?? ""}`}
                    >
                      {LOG_LABEL[m.status] ?? m.status}
                    </span>
                    {m.attempts > 1 && (
                      <p className="text-xs text-slate-500">{m.attempts} intentos</p>
                    )}
                    {m.error && <p className="max-w-56 text-xs text-red-600">{m.error}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
