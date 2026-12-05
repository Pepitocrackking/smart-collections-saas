import { z } from "zod";
import { messageChannelSchema } from "./enums";

/** Variables que puede usar una plantilla de recordatorio: `{{deudor}}`, `{{monto}}`… */
export const DUNNING_VARIABLES = [
  "deudor",
  "empresa",
  "factura",
  "monto",
  "monto_bs",
  "vencimiento",
  "dias_vencida",
  "link",
] as const;
export type DunningVariable = (typeof DUNNING_VARIABLES)[number];

export const DUNNING_VARIABLE_HELP: Record<DunningVariable, string> = {
  deudor: "Nombre del deudor",
  empresa: "Nombre de tu empresa",
  factura: "Número de la factura",
  monto: "Saldo pendiente en USD",
  monto_bs: "Saldo pendiente en bolívares a la tasa del día",
  vencimiento: "Fecha de vencimiento (DD/MM/AAAA)",
  dias_vencida: "Días de retraso (0 si aún no vence)",
  link: "Enlace de pago de la factura",
};

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;

/** Variables escritas en la plantilla que no existen (para avisar al usuario). */
export function findUnknownVariables(template: string): string[] {
  const unknown = new Set<string>();
  for (const m of template.matchAll(VARIABLE_PATTERN)) {
    if (!(DUNNING_VARIABLES as readonly string[]).includes(m[1]!)) unknown.add(m[1]!);
  }
  return [...unknown];
}

/**
 * Sustituye `{{variable}}`. Una variable conocida sin valor queda vacía (nunca "undefined"); un
 * nombre que no es variable se deja tal cual (y no se consulta `values`, evitando `constructor`).
 */
export function renderTemplate(
  template: string,
  values: Partial<Record<DunningVariable, string>>,
): string {
  return template.replace(VARIABLE_PATTERN, (all, name: string) =>
    (DUNNING_VARIABLES as readonly string[]).includes(name)
      ? (values[name as DunningVariable] ?? "")
      : all,
  );
}

export const DUNNING_LIMITS = { minOffset: -60, maxOffset: 365 } as const;

const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

/** Formulario de una regla escalonada. `days_offset`: negativo = antes del vencimiento. */
export const dunningRuleInputSchema = z.object({
  name: z.string({ error: "Requerido" }).trim().min(2, "Mínimo 2 caracteres").max(80),
  days_offset: z.coerce
    .number({ error: "Número de días inválido" })
    .int("Debe ser un número entero")
    .min(
      DUNNING_LIMITS.minOffset,
      `Mínimo ${DUNNING_LIMITS.minOffset} (días antes del vencimiento)`,
    )
    .max(DUNNING_LIMITS.maxOffset, `Máximo ${DUNNING_LIMITS.maxOffset}`),
  channel: messageChannelSchema,
  template: z
    .string({ error: "Requerido" })
    .trim()
    .min(10, "Escribe el mensaje (mínimo 10 caracteres)")
    .max(1000, "Máximo 1000 caracteres")
    .refine((t) => findUnknownVariables(t).length === 0, {
      error: (iss) => {
        const unknown = findUnknownVariables(String(iss.input));
        return `Variables desconocidas: ${unknown.map((u) => `{{${u}}}`).join(", ")}`;
      },
    }),
  notify_manager: checkbox,
  active: checkbox,
});
export type DunningRuleInput = z.infer<typeof dunningRuleInputSchema>;

/** Descripción corta de cuándo se envía una regla. */
export function describeOffset(daysOffset: number): string {
  if (daysOffset === 0) return "El día del vencimiento";
  const n = Math.abs(daysOffset);
  const unit = n === 1 ? "día" : "días";
  return daysOffset < 0
    ? `${n} ${unit} antes del vencimiento`
    : `${n} ${unit} después del vencimiento`;
}
