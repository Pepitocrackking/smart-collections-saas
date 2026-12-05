import {
  daysPastDue,
  formatBs,
  formatUsd,
  renderTemplate,
  type InvoiceStatus,
  type MessageChannel,
} from "@smart-collections/shared";

/**
 * Motor de cobranza: función PURA (sin BD, red ni reloj) que decide qué recordatorios salen hoy.
 * Todo lo que necesita entra por parámetros, así es 100 % testeable y reutilizable por el
 * simulador de la Fase 9.
 */

/** Días de gracia: si el cron no corrió el día exacto, una regla aún se envía hasta N días tarde. */
export const CATCH_UP_DAYS = 2;

export interface EngineInvoice {
  id: string;
  invoiceNumber: string;
  amountUsd: number;
  amountPaidUsd: number;
  dueDate: string;
  status: InvoiceStatus;
  publicToken: string;
  debtor: { name: string; whatsappPhone: string; email: string | null };
}

export interface EngineRule {
  id: string;
  name: string;
  daysOffset: number;
  channel: MessageChannel;
  template: string;
  notifyManager: boolean;
}

export interface EngineContext {
  /** Día de hoy (YYYY-MM-DD, hora de Caracas). */
  today: string;
  orgName: string;
  appUrl: string;
  /** Tasa Bs/USD vigente; null = `{{monto_bs}}` queda vacío. */
  rateBs: number | null;
  /** Contacto para las alertas internas (reglas con `notifyManager`). */
  manager: { email: string | null; phone: string | null };
  /** Claves `${invoiceId}:${ruleId}` de mensajes que ya existen (cualquier estado). */
  alreadySent: ReadonlySet<string>;
}

export interface PlannedMessage {
  invoiceId: string;
  ruleId: string;
  channel: MessageChannel;
  recipient: string;
  /** true = alerta interna al gerente, no va al deudor. */
  isManagerAlert: boolean;
  subject: string;
  body: string;
  daysPastDue: number;
}

export type SkipReason = "already_sent" | "no_recipient";

export interface SkippedMessage {
  invoiceId: string;
  ruleId: string;
  reason: SkipReason;
}

export interface EngineResult {
  planned: PlannedMessage[];
  skipped: SkippedMessage[];
}

export const sentKey = (invoiceId: string, ruleId: string) => `${invoiceId}:${ruleId}`;

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function recipientFor(
  rule: EngineRule,
  invoice: EngineInvoice,
  manager: EngineContext["manager"],
): string | null {
  const raw = rule.notifyManager
    ? rule.channel === "email"
      ? manager.email
      : manager.phone
    : rule.channel === "email"
      ? invoice.debtor.email
      : invoice.debtor.whatsappPhone;
  const value = raw?.trim();
  return value ? value : null;
}

export function evaluateDunning(
  invoices: readonly EngineInvoice[],
  rules: readonly EngineRule[],
  ctx: EngineContext,
): EngineResult {
  const planned: PlannedMessage[] = [];
  const skipped: SkippedMessage[] = [];

  for (const invoice of invoices) {
    // pagada o con un pago ya reportado en revisión: no se molesta al cliente
    if (invoice.status === "paid" || invoice.status === "in_review") continue;
    const balance = Math.round((invoice.amountUsd - invoice.amountPaidUsd) * 100) / 100;
    if (balance <= 0) continue;

    const days = daysPastDue(invoice.dueDate, ctx.today);

    // Por (canal, audiencia) solo cuenta la regla ya alcanzada de mayor desfase: las anteriores
    // quedan superadas y no se envían tarde si el cron se saltó días.
    const reached = rules.filter((r) => r.daysOffset <= days);
    const groups = new Map<string, EngineRule>();
    for (const r of reached) {
      const key = `${r.channel}:${r.notifyManager}`;
      const best = groups.get(key);
      if (!best || r.daysOffset > best.daysOffset) groups.set(key, r);
    }

    for (const rule of groups.values()) {
      if (days - rule.daysOffset > CATCH_UP_DAYS) continue; // fuera de la ventana de recuperación
      if (ctx.alreadySent.has(sentKey(invoice.id, rule.id))) {
        skipped.push({ invoiceId: invoice.id, ruleId: rule.id, reason: "already_sent" });
        continue;
      }
      const recipient = recipientFor(rule, invoice, ctx.manager);
      if (!recipient) {
        skipped.push({ invoiceId: invoice.id, ruleId: rule.id, reason: "no_recipient" });
        continue;
      }

      const body = renderTemplate(rule.template, {
        deudor: invoice.debtor.name,
        empresa: ctx.orgName,
        factura: invoice.invoiceNumber,
        monto: formatUsd(balance),
        monto_bs: ctx.rateBs ? formatBs(balance, ctx.rateBs) : "",
        vencimiento: formatDate(invoice.dueDate),
        dias_vencida: String(Math.max(0, days)),
        link: `${ctx.appUrl.replace(/\/$/, "")}/pay/${invoice.publicToken}`,
      });

      planned.push({
        invoiceId: invoice.id,
        ruleId: rule.id,
        channel: rule.channel,
        recipient,
        isManagerAlert: rule.notifyManager,
        subject: rule.notifyManager
          ? `[Alerta de cobranza] Factura ${invoice.invoiceNumber} · ${invoice.debtor.name}`
          : `Factura ${invoice.invoiceNumber} · ${ctx.orgName}`,
        body,
        daysPastDue: days,
      });
    }
  }

  return { planned, skipped };
}
