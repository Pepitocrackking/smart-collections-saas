import "server-only";
import { debtors, sql, type Tx } from "@smart-collections/db";

export type SummaryRow = {
  total_open_usd: string | number | null;
  open_count: number | null;
  overdue_usd: string | number | null;
  overdue_count: number | null;
  overdue_over30_usd: string | number | null;
  overdue_over30_count: number | null;
  in_review_count: number | null;
};
export type AgingRow = {
  bucket: string;
  invoice_count: number;
  amount_usd: string | number;
};
export type RecoveryRow = {
  month: string;
  collected_usd: string | number;
  due_usd: string | number;
  rate_pct: string | number | null;
};
export type ProjectionRow = {
  week_index: number;
  week_start: string | null;
  invoice_count: number;
  amount_usd: string | number;
};

const rows = async <T>(tx: Tx, query: ReturnType<typeof sql>) =>
  (await tx.execute(query)).rows as unknown as T[];

/** Las 4 funciones SQL del dashboard + el conteo de deudores, en una sola transacción con RLS. */
export async function loadDashboard(
  tx: Tx,
  orgId: string,
  range: { from: string | null; to: string | null },
) {
  const from = range.from ?? null;
  const to = range.to ?? null;
  const summary = await rows<SummaryRow>(
    tx,
    sql`select * from public.dashboard_summary(${orgId}::uuid, ${from}::date, ${to}::date)`,
  );
  const aging = await rows<AgingRow>(
    tx,
    sql`select * from public.dashboard_aging(${orgId}::uuid, ${from}::date, ${to}::date)`,
  );
  const recovery = await rows<RecoveryRow>(
    tx,
    sql`select * from public.dashboard_recovery(${orgId}::uuid, ${from}::date, ${to}::date)`,
  );
  const projection = await rows<ProjectionRow>(
    tx,
    sql`select * from public.dashboard_projection(${orgId}::uuid, 8)`,
  );
  const [{ n }] = (await tx.select({ n: sql<number>`count(*)::int` }).from(debtors)) as [
    { n: number },
  ];
  return { summary: summary[0], aging, recovery, projection, debtorCount: n };
}
