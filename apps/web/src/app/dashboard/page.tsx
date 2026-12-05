import {
  daysPastDue,
  effectiveInvoiceStatus,
  formatUsd,
  type InvoiceStatus,
} from "@smart-collections/shared";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireOrg } from "@/lib/org";

export const metadata = { title: "Resumen · Smart Collections" };

export default async function DashboardPage() {
  const { supabase, org } = await requireOrg();
  const [{ data: invoices }, { count: debtorCount }] = await Promise.all([
    supabase.from("invoices").select("amount_usd, amount_paid_usd, due_date, status"),
    supabase.from("debtors").select("id", { count: "exact", head: true }),
  ]);

  const rows = (invoices ?? []).map((i) => ({
    open: Number(i.amount_usd) - Number(i.amount_paid_usd),
    status: effectiveInvoiceStatus(i.status as InvoiceStatus, i.due_date),
    overdueDays: daysPastDue(i.due_date),
  }));
  const unpaid = rows.filter((r) => r.status !== "paid");
  const totalOpen = unpaid.reduce((s, r) => s + r.open, 0);
  const overdue = unpaid.filter((r) => r.status === "overdue");
  const overdueTotal = overdue.reduce((s, r) => s + r.open, 0);
  const inReview = rows.filter((r) => r.status === "in_review").length;

  const cards = [
    {
      label: "Total por cobrar",
      value: formatUsd(totalOpen),
      sub: `${unpaid.length} facturas abiertas`,
    },
    {
      label: "Cartera vencida",
      value: formatUsd(overdueTotal),
      sub: `${overdue.length} facturas vencidas`,
    },
    { label: "En revisión", value: String(inReview), sub: "pagos por conciliar" },
    { label: "Deudores", value: String(debtorCount ?? 0), sub: "registrados" },
  ];

  return (
    <>
      <PageHeader title={`Hola, ${org.name}`} description="Así va tu cobranza hoy." />
      {rows.length === 0 ? (
        <EmptyState
          title="Aún no tienes facturas"
          description="Registra a tus deudores y sus facturas pendientes para empezar a cobrar."
          href="/dashboard/deudores/nuevo"
          cta="Agregar el primer deudor"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c) => (
            <Card key={c.label}>
              <p className="text-sm text-slate-500">{c.label}</p>
              <p className="mt-1 text-2xl font-bold tracking-tight">{c.value}</p>
              <p className="mt-1 text-xs text-slate-500">{c.sub}</p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
