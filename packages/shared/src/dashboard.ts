import type { AgingBucket } from "./domain";

/** Día actual (YYYY-MM-DD) en hora de Caracas. */
export function caracasTodayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(now);
}

export const DASHBOARD_PRESETS = [
  { id: "todo", label: "Todo" },
  { id: "30d", label: "Últimos 30 días" },
  { id: "90d", label: "Últimos 90 días" },
  { id: "anio", label: "Este año" },
] as const;
export type DashboardPreset = (typeof DASHBOARD_PRESETS)[number]["id"];

export type DashboardRange = {
  /** Preset activo, o "custom" si el usuario eligió fechas, o "todo" sin filtro. */
  preset: DashboardPreset | "custom";
  from: string | null;
  to: string | null;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(s: string): boolean {
  if (!ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Suma (o resta) días a una fecha YYYY-MM-DD. */
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Traduce los parámetros de la URL (`rango`, `desde`, `hasta`) al rango que se pasa a las
 * funciones SQL. Valores inválidos se ignoran (nunca llegan a la BD); si desde > hasta se intercambian.
 */
export function resolveDashboardRange(
  params: { rango?: string; desde?: string; hasta?: string },
  today: string,
): DashboardRange {
  const desde = params.desde && isRealDate(params.desde) ? params.desde : null;
  const hasta = params.hasta && isRealDate(params.hasta) ? params.hasta : null;
  if (desde || hasta) {
    const [from, to] = desde && hasta && desde > hasta ? [hasta, desde] : [desde, hasta];
    return { preset: "custom", from, to };
  }
  switch (params.rango) {
    case "30d":
      return { preset: "30d", from: addDaysISO(today, -30), to: today };
    case "90d":
      return { preset: "90d", from: addDaysISO(today, -90), to: today };
    case "anio":
      return { preset: "anio", from: `${today.slice(0, 4)}-01-01`, to: today };
    default:
      return { preset: "todo", from: null, to: null };
  }
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-12-01" → "dic 2026". */
export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2026-12-07" → "7 dic". */
export function shortDateLabel(iso: string): string {
  const [, m, d] = iso.split("-").map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]}`;
}

export const AGING_LABELS: Record<AgingBucket, string> = {
  al_dia: "Al día",
  "0-30": "1-30 días",
  "31-60": "31-60 días",
  "61-90": "61-90 días",
  "+90": "+90 días",
};

/** Porcentaje legible: 62.5 → "62,5 %"; null → "—". */
export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 1 }).format(value)} %`;
}
