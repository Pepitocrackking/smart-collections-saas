"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { Field, FormMessage, Input, SubmitButton, Textarea } from "@/components/ui/form";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: {
    name: string;
    tax_id: string | null;
    email: string | null;
    whatsapp_phone: string;
    notes: string | null;
  };
  readOnly?: boolean;
};

export function DebtorForm({ action, initial, readOnly }: Props) {
  const [state, formAction] = useActionState(action, {});
  const v = {
    name: initial?.name ?? "",
    tax_id: initial?.tax_id ?? "",
    email: initial?.email ?? "",
    whatsapp_phone: initial?.whatsapp_phone ?? "",
    notes: initial?.notes ?? "",
    ...state.values,
  };
  const err = state.errors ?? {};

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <FormMessage state={state} />
      <Field label="Nombre o razón social" name="name" error={err.name}>
        <Input name="name" required defaultValue={v.name} error={err.name} disabled={readOnly} />
      </Field>
      <Field label="RIF / Cédula" name="tax_id" error={err.tax_id}>
        <Input name="tax_id" defaultValue={v.tax_id} error={err.tax_id} disabled={readOnly} />
      </Field>
      <Field
        label="WhatsApp"
        name="whatsapp_phone"
        error={err.whatsapp_phone}
        hint="Ej: 0412-5550001 o +58 412 5550001"
      >
        <Input
          name="whatsapp_phone"
          type="tel"
          required
          defaultValue={v.whatsapp_phone}
          error={err.whatsapp_phone}
          disabled={readOnly}
        />
      </Field>
      <Field label="Correo electrónico" name="email" error={err.email}>
        <Input
          name="email"
          type="email"
          defaultValue={v.email}
          error={err.email}
          disabled={readOnly}
        />
      </Field>
      <Field label="Notas" name="notes" error={err.notes}>
        <Textarea name="notes" defaultValue={v.notes} error={err.notes} disabled={readOnly} />
      </Field>
      {!readOnly && (
        <div>
          <SubmitButton>Guardar deudor</SubmitButton>
        </div>
      )}
    </form>
  );
}
