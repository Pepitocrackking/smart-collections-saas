"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Summary = {
  markedOverdue: number;
  planned: number;
  enqueued: number;
  sent: number;
  simulated: number;
  retrying: number;
  failed: number;
};

/** «Ejecutar ahora»: corre el motor de cobranza de tu organización y resume lo que pasó. */
export function RunDunningButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setPending(true);
    setResult(null);
    try {
      const res = await fetch("/api/dunning/run", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as Partial<Summary> & { message?: string };
      if (!res.ok) {
        setResult({ ok: false, text: json.message ?? "No se pudo ejecutar la cobranza." });
        return;
      }
      const delivered = (json.sent ?? 0) + (json.simulated ?? 0);
      setResult({
        ok: true,
        text:
          json.enqueued || delivered || json.retrying || json.failed
            ? `Listo: ${json.enqueued ?? 0} mensajes nuevos · ${delivered} entregados (${json.simulated ?? 0} simulados) · ${json.retrying ?? 0} por reintentar · ${json.failed ?? 0} fallidos.`
            : "Listo: hoy no hay recordatorios pendientes por enviar.",
      });
      router.refresh();
    } catch {
      setResult({ ok: false, text: "Sin conexión con el servidor." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "Ejecutando…" : "Ejecutar ahora"}
      </button>
      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className={`max-w-md text-right text-xs ${result.ok ? "text-emerald-700" : "text-red-700"}`}
        >
          {result.text}
        </p>
      )}
    </div>
  );
}
