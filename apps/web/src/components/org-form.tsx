"use client";

import { useActionState } from "react";
import {
  VE_BANK_LABELS,
  flattenPaymentMethods,
  resolveBank,
  type PaymentMethodsInfo,
} from "@smart-collections/shared";
import type { FormState } from "@/lib/forms";
import { Field, FormMessage, Input, Select, SubmitButton } from "@/components/ui/form";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: {
    name: string;
    webhook_url: string | null;
    manager_email?: string | null;
    manager_phone?: string | null;
    payment_methods_info: PaymentMethodsInfo;
  };
  submitLabel: string;
  showWebhook?: boolean;
  readOnly?: boolean;
};

export function OrgForm({ action, initial, submitLabel, showWebhook, readOnly }: Props) {
  const [state, formAction] = useActionState(action, {});
  const defaults = {
    name: initial?.name ?? "",
    webhook_url: initial?.webhook_url ?? "",
    manager_email: initial?.manager_email ?? "",
    manager_phone: initial?.manager_phone ?? "",
    ...flattenPaymentMethods(initial?.payment_methods_info),
    ...state.values,
  } as Record<string, string>;
  const err = state.errors ?? {};

  const text = (name: string, label: string, props: { type?: string; hint?: string } = {}) => (
    <Field label={label} name={name} error={err[name]} hint={props.hint}>
      <Input
        name={name}
        type={props.type ?? "text"}
        defaultValue={defaults[name]}
        error={err[name]}
        disabled={readOnly}
      />
    </Field>
  );

  // El banco se elige de una lista cerrada (también se valida en el servidor). Un valor anterior escrito
  // a mano se traduce a su banco de la lista si coincide; si no, queda sin elegir.
  const bank = (name: "pm_banco" | "tr_banco") => (
    <Field label="Banco" name={name} error={err[name]} hint="Elige de la lista.">
      <Select
        name={name}
        defaultValue={resolveBank(defaults[name])}
        error={err[name]}
        disabled={readOnly}
      >
        <option value="">Selecciona un banco…</option>
        {VE_BANK_LABELS.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <FormMessage state={state} />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Empresa
        </legend>
        <Field label="Nombre de la empresa" name="name" error={err.name}>
          <Input
            name="name"
            required
            defaultValue={defaults.name}
            error={err.name}
            disabled={readOnly}
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Zelle
        </legend>
        {text("zelle_email", "Correo Zelle", { type: "email" })}
        {text("zelle_titular", "Titular")}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Pago Móvil
        </legend>
        {bank("pm_banco")}
        {text("pm_telefono", "Teléfono")}
        {text("pm_cedula_rif", "Cédula / RIF")}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Transferencia bancaria
        </legend>
        {bank("tr_banco")}
        {text("tr_cuenta", "Número de cuenta")}
        {text("tr_titular", "Titular")}
        {text("tr_rif", "RIF")}
      </fieldset>

      {showWebhook && (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Alertas internas
          </legend>
          {text("manager_email", "Correo del gerente", {
            type: "email",
            hint: "Recibe las reglas marcadas «alerta al gerente». Si lo dejas vacío se usa el correo del propietario.",
          })}
          {text("manager_phone", "WhatsApp del gerente", {
            type: "tel",
            hint: "Ej: 0412-5550001. Solo para reglas de alerta por WhatsApp.",
          })}
        </fieldset>
      )}

      {showWebhook && (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Integración opcional
          </legend>
          {text("webhook_url", "URL de webhook (n8n u otro)", {
            type: "url",
            hint: "Se enviará cada mensaje de cobranza firmado con HMAC-SHA256. Déjalo vacío si no lo usas.",
          })}
        </fieldset>
      )}

      {!readOnly && (
        <div>
          <SubmitButton>{submitLabel}</SubmitButton>
        </div>
      )}
    </form>
  );
}
