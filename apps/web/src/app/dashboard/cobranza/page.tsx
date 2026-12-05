import Link from "next/link";
import { describeOffset } from "@smart-collections/shared";
import { EmptyState, PageHeader, linkButton } from "@/components/ui/misc";
import { toggleRuleAction } from "@/lib/dunning-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Cobranza · Smart Collections" };

const CHANNEL = { whatsapp: "WhatsApp", email: "Correo" } as const;

export default async function DunningPage() {
  const { supabase, role } = await requireOrg();
  const { data: rules } = await supabase
    .from("dunning_rules")
    .select("id, name, days_offset, channel, template, notify_manager, active")
    .order("days_offset", { ascending: true });
  const writable = canWrite(role);

  return (
    <>
      <PageHeader
        title="Cobranza automática"
        description="Reglas escalonadas: cuándo y por qué canal se recuerda cada factura."
        action={
          writable && (
            <Link href="/dashboard/cobranza/nuevo" className={linkButton}>
              Nueva regla
            </Link>
          )
        }
      />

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
    </>
  );
}
