"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPct, formatUsd } from "@smart-collections/shared";

// Serie única: slot 1 de la paleta categórica de dataviz (azul). Gris recesivo para rejilla y ejes.
const SERIES = "#257de0";
const GRID = "#e2e8f0";
const AXIS = "#64748b";

export type BarPoint = { key: string; label: string; amount: number; count: number; hint?: string };
export type RecoveryPoint = {
  key: string;
  label: string;
  rate: number | null;
  collected: number;
  due: number;
};

/** Monto compacto para ejes y etiquetas de barra: 1250 → "$1,3k", 26500 → "$26,5k", 2000000 → "$2M". */
function compactUsd(v: number): string {
  const abs = Math.abs(v);
  const fmt = (n: number) => new Intl.NumberFormat("es-VE", { maximumFractionDigits: 1 }).format(n);
  if (abs >= 1_000_000) return `$${fmt(v / 1_000_000)}M`;
  if (abs >= 1000) return `$${fmt(v / 1000)}k`;
  return `$${fmt(v)}`;
}

type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> };

function TooltipBox({ title, rows }: { title: string; rows: Array<[string, ReactNode]> }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-900">{title}</p>
      {rows.map(([k, v]) => (
        <p key={k} className="flex items-center justify-between gap-4">
          <span className="text-slate-500">{k}</span>
          <span className="font-semibold tabular-nums text-slate-900">{v}</span>
        </p>
      ))}
    </div>
  );
}

function ChartFrame({
  title,
  subtitle,
  summary,
  children,
  table,
  testId,
}: {
  title: string;
  subtitle: string;
  summary: string;
  children: ReactNode;
  table: ReactNode;
  testId: string;
}) {
  return (
    <section
      data-testid={testId}
      className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
      <figure role="img" aria-label={summary} className="mt-4 h-64 w-full">
        {children}
      </figure>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-indigo-700 hover:underline">Ver tabla</summary>
        <div className="mt-2 overflow-x-auto">{table}</div>
      </details>
    </section>
  );
}

const th = "py-1.5 pr-4 text-left font-medium text-slate-500";
const td = "py-1.5 pr-4 tabular-nums";

function BarTable({ data, head }: { data: BarPoint[]; head: string }) {
  return (
    <table className="w-full min-w-64">
      <thead>
        <tr className="border-b border-slate-200">
          <th className={th}>{head}</th>
          <th className={th}>Facturas</th>
          <th className={th}>Saldo</th>
        </tr>
      </thead>
      <tbody>
        {data.map((d) => (
          <tr key={d.key} className="border-b border-slate-100 last:border-0">
            <td className={td}>{d.label}</td>
            <td className={td}>{d.count}</td>
            <td className={td}>{formatUsd(d.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AmountBars({ data, empty }: { data: BarPoint[]; empty: boolean }) {
  if (empty)
    return (
      <p className="flex h-full items-center justify-center text-sm text-slate-500">
        Sin saldos en este período.
      </p>
    );
  return (
    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: 256 }}>
      <BarChart data={data} margin={{ top: 22, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={{ stroke: GRID }}
          tick={{ fill: AXIS, fontSize: 12 }}
        />
        <YAxis
          width={56}
          tickLine={false}
          axisLine={false}
          tick={{ fill: AXIS, fontSize: 12 }}
          tickFormatter={compactUsd}
        />
        <Tooltip
          cursor={{ fill: "#f1f5f9" }}
          content={({ active, payload }: TipProps) => {
            if (!active || !payload?.length) return null;
            const d = payload[0]!.payload as BarPoint;
            return (
              <TooltipBox
                title={d.label}
                rows={[
                  ["Saldo", formatUsd(d.amount)],
                  ["Facturas", String(d.count)],
                ]}
              />
            );
          }}
        />
        <Bar dataKey="amount" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={56}>
          <LabelList
            dataKey="amount"
            position="top"
            formatter={(v: unknown) => (Number(v) > 0 ? compactUsd(Number(v)) : "")}
            style={{ fill: "#0f172a", fontSize: 12, fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Antigüedad de saldos: una barra por tramo (al día + 4 tramos vencidos). */
export function AgingChart({ data }: { data: BarPoint[] }) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  return (
    <ChartFrame
      testId="chart-aging"
      title="Antigüedad de saldos"
      subtitle="Saldo por cobrar según los días transcurridos desde el vencimiento."
      summary={`Antigüedad de saldos: ${data.map((d) => `${d.label} ${formatUsd(d.amount)}`).join(", ")}`}
      table={<BarTable data={data} head="Tramo" />}
    >
      <AmountBars data={data} empty={total === 0} />
    </ChartFrame>
  );
}

/** Proyección de flujo de caja: saldo que vence en cada una de las próximas semanas. */
export function ProjectionChart({ data }: { data: BarPoint[] }) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  return (
    <ChartFrame
      testId="chart-projection"
      title="Proyección de cobros"
      subtitle="Saldo que vence en cada una de las próximas 8 semanas, si todo se cobra a tiempo."
      summary={`Proyección semanal: ${data.map((d) => `${d.label} ${formatUsd(d.amount)}`).join(", ")}`}
      table={<BarTable data={data} head="Semana" />}
    >
      <AmountBars data={data} empty={total === 0} />
    </ChartFrame>
  );
}

/** Tasa de recuperación mensual (% de lo exigible que se cobró en el mes). */
export function RecoveryChart({ data }: { data: RecoveryPoint[] }) {
  const hasData = data.some((d) => d.rate !== null);
  return (
    <ChartFrame
      testId="chart-recovery"
      title="Recuperación mensual"
      subtitle="Cobrado en el mes ÷ saldo exigible (vencido al inicio del mes + facturas que vencen en él)."
      summary={`Recuperación mensual: ${data.map((d) => `${d.label} ${formatPct(d.rate)}`).join(", ")}`}
      table={
        <table className="w-full min-w-80">
          <thead>
            <tr className="border-b border-slate-200">
              <th className={th}>Mes</th>
              <th className={th}>Cobrado</th>
              <th className={th}>Exigible</th>
              <th className={th}>Recuperación</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.key} className="border-b border-slate-100 last:border-0">
                <td className={td}>{d.label}</td>
                <td className={td}>{formatUsd(d.collected)}</td>
                <td className={td}>{formatUsd(d.due)}</td>
                <td className={td}>{formatPct(d.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {hasData ? (
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 480, height: 256 }}
        >
          <LineChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: GRID }}
              tick={{ fill: AXIS, fontSize: 12 }}
            />
            <YAxis
              width={44}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: AXIS, fontSize: 12 }}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
              content={({ active, payload }: TipProps) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]!.payload as RecoveryPoint;
                return (
                  <TooltipBox
                    title={d.label}
                    rows={[
                      ["Recuperación", formatPct(d.rate)],
                      ["Cobrado", formatUsd(d.collected)],
                      ["Exigible", formatUsd(d.due)],
                    ]}
                  />
                );
              }}
            />
            <Line
              type="linear"
              dataKey="rate"
              stroke={SERIES}
              strokeWidth={2}
              connectNulls={false}
              dot={{ r: 4, fill: SERIES, stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 5, fill: SERIES, stroke: "#ffffff", strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="flex h-full items-center justify-center text-sm text-slate-500">
          Aún no hay saldos exigibles en estos meses.
        </p>
      )}
    </ChartFrame>
  );
}
