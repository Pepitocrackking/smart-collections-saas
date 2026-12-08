import { z } from "zod";
import { invoiceStatusSchema } from "./enums";
import { normalizePhone } from "./domain";
import { VE_BANK_LABELS } from "./banks";

const optionalText = (max = 200) => z.string().trim().max(max).optional();

/** El banco solo puede ser uno de la lista (VE_BANKS): nada de texto libre. */
const optionalBank = z
  .string()
  .trim()
  .refine((v) => VE_BANK_LABELS.includes(v), "Elige un banco de la lista")
  .optional();

export const phoneSchema = z.string({ error: "Requerido" }).transform((v, ctx) => {
  const phone = normalizePhone(v);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Teléfono inválido (7 a 15 dígitos)" });
    return z.NEVER;
  }
  return phone;
});

export const debtorInputSchema = z.object({
  name: z.string({ error: "Requerido" }).trim().min(2, "Mínimo 2 caracteres").max(160),
  tax_id: optionalText(40),
  email: z.string().trim().email("Correo inválido").max(200).optional(),
  whatsapp_phone: phoneSchema,
  notes: optionalText(500),
});
export type DebtorInput = z.infer<typeof debtorInputSchema>;

const isoDate = z
  .string({ error: "Requerido" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Fecha inválida");

export const invoiceInputSchema = z.object({
  debtor_id: z.guid("Selecciona un deudor"),
  invoice_number: z.string({ error: "Requerido" }).trim().min(1, "Requerido").max(60),
  amount_usd: z.coerce
    .number({ error: "Monto inválido" })
    .positive("Debe ser mayor que 0")
    .max(100_000_000, "Monto demasiado alto"),
  due_date: isoDate,
  exchange_rate_bs: z.coerce.number().positive("Debe ser mayor que 0").max(100_000).optional(),
  status: invoiceStatusSchema.optional(),
});
export type InvoiceInput = z.infer<typeof invoiceInputSchema>;

/** Campos planos del formulario de organización → JSON `payment_methods_info`. */
export const organizationInputSchema = z.object({
  name: z.string({ error: "Requerido" }).trim().min(2, "Mínimo 2 caracteres").max(120),
  zelle_email: z.string().trim().email("Correo inválido").optional(),
  zelle_titular: optionalText(120),
  pm_banco: optionalBank,
  pm_telefono: optionalText(30),
  pm_cedula_rif: optionalText(30),
  tr_banco: optionalBank,
  tr_cuenta: optionalText(40),
  tr_titular: optionalText(120),
  tr_rif: optionalText(30),
  webhook_url: z.string().trim().url("URL inválida").max(500).optional(),
  manager_email: z.string().trim().email("Correo inválido").max(200).optional(),
  manager_phone: phoneSchema.optional(),
});
export type OrganizationInput = z.infer<typeof organizationInputSchema>;

export type PaymentMethodsInfo = {
  zelle?: { email?: string; titular?: string };
  pago_movil?: { banco?: string; telefono?: string; cedula_rif?: string };
  transferencia?: { banco?: string; cuenta?: string; titular?: string; rif?: string };
};

function compact<T extends Record<string, string | undefined>>(obj: T): Partial<T> | undefined {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined && v !== "");
  return entries.length ? (Object.fromEntries(entries) as Partial<T>) : undefined;
}

export function buildPaymentMethodsInfo(input: OrganizationInput): PaymentMethodsInfo {
  const zelle = compact({ email: input.zelle_email, titular: input.zelle_titular });
  const pago_movil = compact({
    banco: input.pm_banco,
    telefono: input.pm_telefono,
    cedula_rif: input.pm_cedula_rif,
  });
  const transferencia = compact({
    banco: input.tr_banco,
    cuenta: input.tr_cuenta,
    titular: input.tr_titular,
    rif: input.tr_rif,
  });
  return {
    ...(zelle && { zelle }),
    ...(pago_movil && { pago_movil }),
    ...(transferencia && { transferencia }),
  };
}

/** Inverso de buildPaymentMethodsInfo: valores por defecto del formulario. */
export function flattenPaymentMethods(info: PaymentMethodsInfo | null | undefined) {
  return {
    zelle_email: info?.zelle?.email ?? "",
    zelle_titular: info?.zelle?.titular ?? "",
    pm_banco: info?.pago_movil?.banco ?? "",
    pm_telefono: info?.pago_movil?.telefono ?? "",
    pm_cedula_rif: info?.pago_movil?.cedula_rif ?? "",
    tr_banco: info?.transferencia?.banco ?? "",
    tr_cuenta: info?.transferencia?.cuenta ?? "",
    tr_titular: info?.transferencia?.titular ?? "",
    tr_rif: info?.transferencia?.rif ?? "",
  };
}
