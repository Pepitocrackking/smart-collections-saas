"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form";
import { reviewPaymentAction } from "@/lib/payment-actions";
import type { FormState } from "@/lib/forms";

/** Aprobar (con monto ajustable) o rechazar (con motivo) un reporte pendiente. */
export function ReviewControls({
  reportId,
  amountUsd,
  maxUsd,
}: {
  reportId: string;
  amountUsd: number;
  /** Saldo pendiente de la factura: lo máximo que se puede acreditar. */
  maxUsd: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(reviewPaymentAction, {});
  const suggested = Math.min(amountUsd, maxUsd).toFixed(2);

  return (
    <form action={action} className="flex min-w-56 flex-col gap-2">
      <input type="hidden" name="reportId" value={reportId} />
      <label className="flex flex-col gap-0.5 text-xs text-slate-600">
        Monto a acreditar (USD)
        <input
          name="amount"
          defaultValue={suggested}
          inputMode="decimal"
          aria-label={`Monto a acreditar del reporte ${reportId}`}
          className="rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900"
        />
      </label>
      <label className="flex flex-col gap-0.5 text-xs text-slate-600">
        Nota (obligatoria al rechazar)
        <input
          name="note"
          maxLength={500}
          aria-label={`Nota del reporte ${reportId}`}
          className="rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          Aprobar
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          Rechazar
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
