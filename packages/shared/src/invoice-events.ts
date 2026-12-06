import { PAYMENT_METHOD_LABELS, type InvoiceStatus, type PaymentMethod } from "./enums";

export type InvoiceEventKind =
  | "invoice_created"
  | "status_changed"
  | "payment_reported"
  | "payment_approved"
  | "payment_rejected"
  | "token_rotated";

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  pending: "Pendiente",
  overdue: "Vencida",
  in_review: "En revisión",
  paid: "Pagada",
};

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (v: unknown) => usd.format(Number(v ?? 0));
const statusLabel = (v: unknown) => STATUS_LABEL[v as InvoiceStatus] ?? String(v ?? "—");
const methodLabel = (v: unknown) => PAYMENT_METHOD_LABELS[v as PaymentMethod] ?? String(v ?? "—");

/** Quién hizo el cambio, en lenguaje del usuario. */
function who(actorEmail: string | null | undefined) {
  return actorEmail ?? "El sistema";
}

/** Texto en español de un evento del historial de una factura. */
export function describeInvoiceEvent(
  kind: InvoiceEventKind,
  data: Record<string, unknown>,
  actorEmail?: string | null,
): { title: string; detail?: string } {
  switch (kind) {
    case "invoice_created":
      return {
        title: `${who(actorEmail)} creó la factura`,
        detail: `${money(data.amount_usd)} · estado inicial ${statusLabel(data.status)}`,
      };
    case "status_changed":
      return {
        title: `Estado: ${statusLabel(data.from)} → ${statusLabel(data.to)}`,
        detail: `Pagado hasta ahora: ${money(data.amount_paid_usd)}`,
      };
    case "payment_reported": {
      const bs =
        data.currency === "VES" && data.amount_original != null
          ? ` (Bs ${Number(data.amount_original).toLocaleString("es-VE", { minimumFractionDigits: 2 })})`
          : "";
      return {
        title: `El cliente reportó un pago de ${money(data.amount_usd)}${bs}`,
        detail: `${methodLabel(data.method)} · ref. ${String(data.reference)}${data.has_receipt ? " · con comprobante" : ""}`,
      };
    }
    case "payment_approved":
      return {
        title: `${who(actorEmail)} aprobó el pago ref. ${String(data.reference)}`,
        detail: `${money(data.amount_usd)} acreditados`,
      };
    case "payment_rejected":
      return {
        title: `${who(actorEmail)} rechazó el pago ref. ${String(data.reference)}`,
        detail: data.note ? `Motivo: ${String(data.note)}` : undefined,
      };
    case "token_rotated":
      return {
        title: `${who(actorEmail)} regeneró el enlace de pago`,
        detail: "El enlace anterior dejó de funcionar.",
      };
    default:
      return { title: String(kind) };
  }
}
