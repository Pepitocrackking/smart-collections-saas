"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { Field, FormMessage, Input, Select, SubmitButton } from "@/components/ui/form";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  debtors: { id: string; name: string }[];
  initial?: {
    debtor_id: string;
    invoice_number: string;
    amount_usd: number;
    due_date: string;
    exchange_rate_bs: number | null;
    status: string;
  };
  defaultDebtorId?: string;
  showStatus?: boolean;
  readOnly?: boolean;
};

export function InvoiceForm({
  action,
  debtors,
  initial,
  defaultDebtorId,
  showStatus,
  readOnly,
}: Props) {
  const [state, formAction] = useActionState(action, {});
  const v = {
    debtor_id: initial?.debtor_id ?? defaultDebtorId ?? "",
    invoice_number: initial?.invoice_number ?? "",
    amount_usd: initial ? String(initial.amount_usd) : "",
    due_date: initial?.due_date ?? "",
    exchange_rate_bs: initial?.exchange_rate_bs != null ? String(initial.exchange_rate_bs) : "",
    status: initial?.status ?? "pending",
    ...state.values,
  };
  const err = state.errors ?? {};

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <FormMessage state={state} />
      <Field label="Deudor" name="debtor_id" error={err.debtor_id}>
        <Select
          name="debtor_id"
          required
          defaultValue={v.debtor_id}
          error={err.debtor_id}
          disabled={readOnly}
        >
          <option value="">Selecciona un deudor…</option>
          {debtors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Número de factura" name="invoice_number" error={err.invoice_number}>
        <Input
          name="invoice_number"
          required
          defaultValue={v.invoice_number}
          error={err.invoice_number}
          disabled={readOnly}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monto (USD)" name="amount_usd" error={err.amount_usd}>
          <Input
            name="amount_usd"
            type="number"
            step="0.01"
            min="0.01"
            required
            defaultValue={v.amount_usd}
            error={err.amount_usd}
            disabled={readOnly}
          />
        </Field>
        <Field label="Fecha de vencimiento" name="due_date" error={err.due_date}>
          <Input
            name="due_date"
            type="date"
            required
            defaultValue={v.due_date}
            error={err.due_date}
            disabled={readOnly}
          />
        </Field>
      </div>
      <Field
        label="Tasa Bs/USD (opcional)"
        name="exchange_rate_bs"
        error={err.exchange_rate_bs}
        hint="Si la dejas vacía, el portal usará la tasa BCV del día."
      >
        <Input
          name="exchange_rate_bs"
          type="number"
          step="0.0001"
          min="0"
          defaultValue={v.exchange_rate_bs}
          error={err.exchange_rate_bs}
          disabled={readOnly}
        />
      </Field>
      {showStatus && (
        <Field label="Estado" name="status" error={err.status}>
          <Select name="status" defaultValue={v.status} disabled={readOnly}>
            <option value="pending">Pendiente</option>
            <option value="in_review">En revisión</option>
            <option value="overdue">Vencida</option>
            <option value="paid">Pagada</option>
          </Select>
        </Field>
      )}
      {!readOnly && (
        <div>
          <SubmitButton>Guardar factura</SubmitButton>
        </div>
      )}
    </form>
  );
}
