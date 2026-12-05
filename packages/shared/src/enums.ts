import { z } from "zod";

export const INVOICE_STATUSES = ["pending", "in_review", "paid", "overdue"] as const;
export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;

export const PAYMENT_METHODS = ["pago_movil", "zelle", "transferencia", "efectivo"] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const PAYMENT_REPORT_STATUSES = ["pending_approval", "approved", "rejected"] as const;
export const paymentReportStatusSchema = z.enum(PAYMENT_REPORT_STATUSES);
export type PaymentReportStatus = z.infer<typeof paymentReportStatusSchema>;

export const MESSAGE_CHANNELS = ["whatsapp", "email"] as const;
export const messageChannelSchema = z.enum(MESSAGE_CHANNELS);
export type MessageChannel = z.infer<typeof messageChannelSchema>;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pago_movil: "Pago Móvil",
  zelle: "Zelle",
  transferencia: "Transferencia bancaria",
  efectivo: "Efectivo",
};

export const PAYMENT_REPORT_STATUS_LABELS: Record<PaymentReportStatus, string> = {
  pending_approval: "Pendiente",
  approved: "Aprobado",
  rejected: "Rechazado",
};
