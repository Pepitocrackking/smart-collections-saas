import {
  describeInvoiceEvent,
  type InvoiceEventKind,
  type MessageChannel,
} from "@smart-collections/shared";
import { Card } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";

const when = new Intl.DateTimeFormat("es-VE", { dateStyle: "medium", timeStyle: "short" });

const DOT: Record<string, string> = {
  invoice_created: "bg-slate-400",
  status_changed: "bg-sky-500",
  payment_reported: "bg-amber-500",
  payment_approved: "bg-emerald-500",
  payment_rejected: "bg-red-500",
  message: "bg-indigo-500",
};

type Entry = { id: string; at: string; kind: string; title: string; detail?: string };

/** Línea de tiempo de una factura: cambios, pagos reportados/revisados y recordatorios enviados. */
export async function InvoiceHistory({ invoiceId }: { invoiceId: string }) {
  const supabase = await createClient();
  const [{ data: events }, { data: messages }] = await Promise.all([
    supabase
      .from("invoice_events")
      .select("id, kind, actor_email, data, created_at")
      .eq("invoice_id", invoiceId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("message_logs")
      .select("id, channel, provider, status, recipient, created_at, sent_at, error")
      .eq("invoice_id", invoiceId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const entries: Entry[] = [
    ...(events ?? []).map((e) => {
      const d = describeInvoiceEvent(
        e.kind as InvoiceEventKind,
        (e.data ?? {}) as Record<string, unknown>,
        e.actor_email,
      );
      return { id: e.id, at: e.created_at, kind: e.kind, ...d };
    }),
    ...(messages ?? []).map((m) => {
      const channel = (m.channel as MessageChannel) === "email" ? "correo" : "WhatsApp";
      const title =
        m.status === "failed"
          ? `Falló el recordatorio por ${channel}`
          : m.status === "queued"
            ? `Recordatorio por ${channel} en cola`
            : `Recordatorio enviado por ${channel}${m.status === "simulated" ? " (simulado)" : ""}`;
      return {
        id: m.id,
        at: m.sent_at ?? m.created_at,
        kind: "message",
        title,
        detail: m.error ? `Error: ${m.error}` : `A ${m.recipient} · ${m.provider}`,
      };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Card aria-label="Historial de la factura">
      <h2 className="mb-3 font-semibold">Historial</h2>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-500">Aún no hay actividad.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {entries.map((e) => (
            <li key={`${e.kind}-${e.id}`} className="flex gap-3" data-kind={e.kind}>
              <span
                aria-hidden="true"
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[e.kind] ?? "bg-slate-400"}`}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800">{e.title}</p>
                {e.detail && <p className="text-xs text-slate-600">{e.detail}</p>}
                <p className="text-xs text-slate-400">{when.format(new Date(e.at))}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
