import type { InvoiceStatus } from "./enums";

/** Fecha local de hoy en formato YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toUtcDays(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Días transcurridos desde el vencimiento (negativo = faltan días). */
export function daysPastDue(dueDate: string, today: string = todayISO()): number {
  return toUtcDays(today) - toUtcDays(dueDate);
}

/**
 * Estado que ve el usuario: una factura pendiente cuya fecha ya pasó se muestra como vencida
 * aunque el cron diario aún no la haya marcado.
 */
export function effectiveInvoiceStatus(
  status: InvoiceStatus,
  dueDate: string,
  today: string = todayISO(),
): InvoiceStatus {
  if (status === "pending" && daysPastDue(dueDate, today) > 0) return "overdue";
  return status;
}

export type AgingBucket = "al_dia" | "0-30" | "31-60" | "61-90" | "+90";

/** Antigüedad de saldo según días vencidos. */
export function agingBucket(dueDate: string, today: string = todayISO()): AgingBucket {
  const days = daysPastDue(dueDate, today);
  if (days <= 0) return "al_dia";
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "+90";
}

/**
 * Normaliza un teléfono a formato internacional. Acepta "0412-555 0001" (Venezuela) o "+58 412 5550001".
 * Devuelve null si no tiene entre 7 y 15 dígitos.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");
  if (!hasPlus && digits.startsWith("00")) digits = digits.slice(2);
  else if (!hasPlus && digits.startsWith("0") && digits.length === 11)
    digits = `58${digits.slice(1)}`;
  if (digits.length < 7 || digits.length > 15) return null;
  return `+${digits}`;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const bs = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatUsd(amount: number): string {
  return usd.format(amount);
}

export function formatBs(amountUsd: number, rate: number): string {
  return `Bs. ${bs.format(Math.round(amountUsd * rate * 100) / 100)}`;
}
