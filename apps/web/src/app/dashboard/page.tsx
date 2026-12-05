import {
  AGING_LABELS,
  caracasTodayISO,
  formatPct,
  formatUsd,
  monthLabel,
  resolveDashboardRange,
  shortDateLabel,
  type AgingBucket,
} from "@smart-collections/shared";
import {
  AgingChart,
  ProjectionChart,
  RecoveryChart,
  type BarPoint,
  type RecoveryPoint,
} from "@/components/dashboard-charts";
import { DashboardFilters } from "@/components/dashboard-filters";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireOrg } from "@/lib/org";

export const metadata = { title: "Resumen · Smart Collections" };

type SearchParams = Promise<{ rango?: string; desde?: string; hasta?: string }>;

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, org } = await requireOrg();
  const today = caracasTodayISO();
  const range = resolveDashboardRange(await searchParams, today);
  const args = { p_org: org.id, p_from: range.from ?? undefined, p_to: range.to ?? undefined };

  const [summaryRes, agingRes, recoveryRes, projectionRes, debtors] = await Promise.all([
    supabase.rpc("dashboard_summary", args),
    supabase.rpc("dashboard_aging", args),
    supabase.rpc("dashboard_recovery", args),
    supabase.rpc("dashboard_projection", { p_org: org.id, p_weeks: 8 }),
    supabase.from("debtors").select("id", { count: "exact", head: true }),
  ]);
  const failed = [summaryRes, agingRes, recoveryRes, projectionRes].find((r) => r.error);
  if (failed?.error) throw new Error(`No se pudo cargar el resumen: ${failed.error.message}`);

  const s = summaryRes.data?.[0];
  const num = (v: unknown) => Number(v ?? 0);

  const aging: BarPoint[] = (agingRes.data ?? []).map((r) => ({
    key: r.bucket,
    label: AGING_LABELS[r.bucket as AgingBucket] ?? r.bucket,
    amount: num(r.amount_usd),
    count: num(r.invoice_count),
  }));

  const projectionRows = projectionRes.data ?? [];
  const alreadyOverdue = projectionRows.find((r) => r.week_index === 0);
  const projection: BarPoint[] = projectionRows
    .filter((r) => r.week_index > 0 && r.week_start)
    .map((r) => ({
      key: `w${r.week_index}`,
      label: shortDateLabel(r.week_start as string),
      amount: num(r.amount_usd),
      count: num(r.invoice_count),
    }));

  const recovery: RecoveryPoint[] = (recoveryRes.data ?? []).map((r) => ({
    key: r.month,
    label: monthLabel(r.month),
    rate: r.rate_pct === null ? null : num(r.rate_pct),
    collected: num(r.collected_usd),
    due: num(r.due_usd),
  }));
  const current = recovery.at(-1);

  const hasInvoices =
    num(s?.open_count) > 0 || aging.some((a) => a.amount > 0) || range.preset !== "todo";
  const filtered = range.preset !== "todo";

  const cards = [
    {
      id: "total",
      label: "Total por cobrar",
      value: formatUsd(num(s?.total_open_usd)),
      sub: `${num(s?.open_count)} facturas abiertas`,
    },
    {
      id: "vencida",
      label: "Cartera vencida",
      value: formatUsd(num(s?.overdue_usd)),
      sub: `${num(s?.overdue_count)} facturas vencidas`,
    },
    {
      id: "mas30",
      label: "Vencida +30 días",
      value: formatUsd(num(s?.overdue_over30_usd)),
      sub: `${num(s?.overdue_over30_count)} facturas · prioridad de cobro`,
    },
    {
      id: "recuperacion",
      label: "Recuperación del mes",
      value: formatPct(current?.rate ?? null),
      sub: current ? `${formatUsd(current.collected)} cobrados de ${formatUsd(current.due)}` : "—",
    },
    {
      id: "revision",
      label: "En revisión",
      value: String(num(s?.in_review_count)),
      sub: "pagos por conciliar",
    },
    { id: "deudores", label: "Deudores", value: String(debtors.count ?? 0), sub: "registrados" },
  ];

  return (
    <>
      <PageHeader title={`Hola, ${org.name}`} description="Así va tu cobranza hoy." />
      {!hasInvoices && (debtors.count ?? 0) === 0 ? (
        <EmptyState
          title="Aún no tienes facturas"
          description="Registra a tus deudores y sus facturas pendientes para empezar a cobrar."
          href="/dashboard/deudores/nuevo"
          cta="Agregar el primer deudor"
        />
      ) : (
        <>
          <DashboardFilters range={range} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="kpis">
            {cards.map((c) => (
              <Card key={c.id} data-testid={`kpi-${c.id}`}>
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight">{c.value}</p>
                <p className="mt-1 text-xs text-slate-500">{c.sub}</p>
              </Card>
            ))}
          </div>
          {filtered && (
            <p className="mt-3 text-xs text-slate-500" data-testid="range-note">
              Totales y antigüedad: facturas que vencen {range.from ? `desde el ${range.from}` : ""}
              {range.from && range.to ? " " : ""}
              {range.to ? `hasta el ${range.to}` : ""}. La proyección siempre mira hacia adelante.
            </p>
          )}
          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <AgingChart data={aging} />
            <ProjectionChart data={projection} />
          </div>
          {num(alreadyOverdue?.amount_usd) > 0 && (
            <p className="mt-2 text-xs text-slate-500" data-testid="projection-overdue">
              Además hay {formatUsd(num(alreadyOverdue?.amount_usd))} ya vencidos que no aparecen en
              las barras de arriba.
            </p>
          )}
          <div className="mt-6">
            <RecoveryChart data={recovery} />
          </div>
        </>
      )}
    </>
  );
}
