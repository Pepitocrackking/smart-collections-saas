"use client";

import { useActionState, useState } from "react";
import {
  DUNNING_VARIABLES,
  DUNNING_VARIABLE_HELP,
  renderTemplate,
  type DunningVariable,
} from "@smart-collections/shared";
import type { FormState } from "@/lib/forms";
import { Field, FormMessage, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: {
    name: string;
    days_offset: number;
    channel: string;
    template: string;
    notify_manager: boolean;
    active: boolean;
  };
  readOnly?: boolean;
};

const SAMPLE: Record<DunningVariable, string> = {
  deudor: "Abastos El Sol C.A.",
  empresa: "Distribuidora Andina",
  factura: "F-0001",
  monto: "$1,250.00",
  monto_bs: "Bs. 60.625,00",
  vencimiento: "08/12/2026",
  dias_vencida: "3",
  link: "https://tuapp.example/pay/…",
};

export function RuleForm({ action, initial, readOnly }: Props) {
  const [state, formAction] = useActionState(action, {});
  const err = state.errors ?? {};
  // Todos los campos son controlados: React 19 reinicia los formularios tras cada acción y, si no,
  // un error de validación devolvería el canal/checkboxes a sus valores iniciales.
  const [name, setName] = useState(initial?.name ?? "");
  const [offset, setOffset] = useState(String(initial?.days_offset ?? 0));
  const [channel, setChannel] = useState(initial?.channel ?? "whatsapp");
  const [template, setTemplate] = useState(initial?.template ?? "");
  const [notifyManager, setNotifyManager] = useState(initial?.notify_manager ?? false);
  const [active, setActive] = useState(initial?.active ?? true);

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <FormMessage state={state} />
      <Field label="Nombre de la regla" name="name" error={err.name}>
        <Input
          name="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={err.name}
          disabled={readOnly}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Días respecto al vencimiento"
          name="days_offset"
          error={err.days_offset}
          hint="Negativo = antes (−3), 0 = el día, positivo = después (+7)."
        >
          <Input
            name="days_offset"
            type="number"
            step={1}
            min={-60}
            max={365}
            required
            value={offset}
            onChange={(e) => setOffset(e.target.value)}
            error={err.days_offset}
            disabled={readOnly}
          />
        </Field>
        <Field label="Canal" name="channel" error={err.channel}>
          <Select
            name="channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            disabled={readOnly}
          >
            <option value="whatsapp">WhatsApp</option>
            <option value="email">Correo electrónico</option>
          </Select>
        </Field>
      </div>
      <Field label="Mensaje" name="template" error={err.template}>
        <Textarea
          name="template"
          rows={5}
          required
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          error={err.template}
          disabled={readOnly}
        />
      </Field>
      <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-600">
        <p className="mb-1 font-medium text-slate-700">Variables disponibles</p>
        <ul className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
          {DUNNING_VARIABLES.map((name) => (
            <li key={name}>
              <code className="rounded bg-white px-1">{`{{${name}}}`}</code>{" "}
              {DUNNING_VARIABLE_HELP[name]}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-md border border-dashed border-slate-300 p-3">
        <p className="mb-1 text-xs font-medium text-slate-500">Vista previa con datos de ejemplo</p>
        <p data-testid="template-preview" className="whitespace-pre-wrap text-sm text-slate-800">
          {renderTemplate(template, SAMPLE)}
        </p>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="notify_manager"
          checked={notifyManager}
          onChange={(e) => setNotifyManager(e.target.checked)}
          disabled={readOnly}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium">Alerta interna al gerente</span>
          <span className="block text-xs text-slate-500">
            El mensaje no va al deudor: se envía al contacto de alertas de tu empresa.
          </span>
        </span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="active"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          disabled={readOnly}
        />
        <span className="font-medium">Regla activa</span>
      </label>
      {!readOnly && (
        <div>
          <SubmitButton>Guardar regla</SubmitButton>
        </div>
      )}
    </form>
  );
}
