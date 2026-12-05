"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PAYMENT_METHODS, RECEIPT_LIMITS, formatUsd } from "@smart-collections/shared";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";

const METHOD_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  pago_movil: "Pago Móvil",
  zelle: "Zelle",
  transferencia: "Transferencia bancaria",
  efectivo: "Efectivo",
};

interface Props {
  token: string;
  balanceUsd: number;
  /** Tasa Bs/USD vigente (null = solo se puede reportar en USD). */
  rateBs: number | null;
}

type Result = { ok: boolean; message: string };

export function PaymentReportForm({ token, balanceUsd, rateBs }: Props) {
  const router = useRouter();
  const [currency, setCurrency] = useState<"USD" | "VES">(rateBs ? "VES" : "USD");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [done, setDone] = useState(false);

  const suggested =
    currency === "VES" && rateBs
      ? (Math.round(balanceUsd * rateBs * 100) / 100).toFixed(2)
      : balanceUsd.toFixed(2);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    const file = data.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > RECEIPT_LIMITS.maxBytes) {
        setResult({ ok: false, message: "El comprobante supera los 5 MB." });
        return;
      }
      if (!(RECEIPT_LIMITS.mimeTypes as readonly string[]).includes(file.type)) {
        setResult({ ok: false, message: "El comprobante debe ser JPG, PNG, WebP o PDF." });
        return;
      }
    } else {
      data.delete("file");
    }

    setPending(true);
    setResult(null);
    try {
      const res = await fetch(`/api/pay/${encodeURIComponent(token)}/report`, {
        method: "POST",
        body: data,
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string | string[] };
      if (res.ok) {
        setDone(true);
        setResult({
          ok: true,
          message: "¡Listo! Recibimos tu reporte de pago. La empresa lo revisará y te confirmará.",
        });
        router.refresh();
      } else if (res.status === 429) {
        setResult({ ok: false, message: "Demasiados intentos. Espera unos minutos." });
      } else {
        const msg = Array.isArray(json.message) ? json.message.join(". ") : json.message;
        setResult({ ok: false, message: msg || "No se pudo enviar el reporte." });
      }
    } catch {
      setResult({ ok: false, message: "Sin conexión. Revisa tu internet e intenta de nuevo." });
    } finally {
      setPending(false);
    }
  }

  if (done && result) {
    return <FormMessage state={result} />;
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-label="Reportar pago"
      className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      {/* Honeypot anti-bots: invisible para personas */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          No llenar este campo
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <Field label="Método de pago" name="method">
        <Select name="method" required defaultValue="">
          <option value="" disabled>
            Selecciona…
          </option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {METHOD_LABELS[m]}
            </option>
          ))}
        </Select>
      </Field>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-medium text-slate-700">Moneda del pago</legend>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="currency"
              value="USD"
              checked={currency === "USD"}
              onChange={() => setCurrency("USD")}
            />
            Dólares (USD)
          </label>
          {rateBs && (
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="currency"
                value="VES"
                checked={currency === "VES"}
                onChange={() => setCurrency("VES")}
              />
              Bolívares (Bs)
            </label>
          )}
        </div>
      </fieldset>

      <Field
        label={`Monto pagado (${currency === "VES" ? "Bs" : "USD"})`}
        name="amountReported"
        hint={`Saldo pendiente: ${formatUsd(balanceUsd)}. Puedes abonar menos.`}
      >
        <Input
          key={currency}
          name="amountReported"
          type="text"
          inputMode="decimal"
          required
          defaultValue={suggested}
        />
      </Field>

      <Field
        label="Número de referencia"
        name="referenceNumber"
        hint="El que aparece en tu comprobante o en el mensaje del banco."
      >
        <Input name="referenceNumber" required minLength={3} maxLength={64} autoComplete="off" />
      </Field>

      <Field
        label="Comprobante (opcional)"
        name="file"
        hint="Foto o captura en JPG, PNG, WebP o un PDF. Máximo 5 MB."
      >
        <input
          id="file"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
        />
      </Field>

      {result && <FormMessage state={result} />}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm outline-none transition hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-200 disabled:opacity-60"
      >
        {pending ? "Enviando…" : "Ya pagué: enviar reporte"}
      </button>
    </form>
  );
}
