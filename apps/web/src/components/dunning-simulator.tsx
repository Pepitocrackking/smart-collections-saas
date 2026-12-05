"use client";

import { useState } from "react";

type Simulated = {
  invoiceId: string;
  invoiceNumber: string;
  debtorName: string;
  ruleId: string;
  ruleName: string;
  channel: "whatsapp" | "email";
  provider: string;
  recipient: string;
  isManagerAlert: boolean;
  subject: string;
  body: string;
  daysPastDue: number;
  portalToken: string;
};
type Result = {
  date: string;
  orgName: string;
  messages: Simulated[];
  skipped: { invoiceNumber: string; ruleName: string; reason: string }[];
};

const CHANNEL = { whatsapp: "WhatsApp", email: "Correo" } as const;

function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat("es-VE", { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

const plural = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

function dueText(daysPastDue: number) {
  if (daysPastDue > 0) return `${plural(daysPastDue)} vencida`;
  if (daysPastDue < 0) return `vence en ${plural(-daysPastDue)}`;
  return "vence hoy";
}

/**
 * Simulador de la ejecución diaria: muestra los mensajes que saldrían (hoy o en otra fecha) sin
 * enviar ni guardar nada, y la vista previa del portal tal como la ve el cliente.
 */
export function DunningSimulator() {
  const [date, setDate] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [preview, setPreview] = useState<Simulated | null>(null);

  async function simulate() {
    setPending(true);
    setError(null);
    setPreview(null);
    try {
      const res = await fetch("/api/dunning/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(date ? { date } : {}),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<Result> & {
        message?: string | string[];
      };
      if (!res.ok) {
        const msg = Array.isArray(json.message) ? json.message.join(" ") : json.message;
        setError(msg ?? "No se pudo simular la cobranza.");
        setResult(null);
        return;
      }
      setResult(json as Result);
    } catch {
      setError("Sin conexión con el servidor.");
    } finally {
      setPending(false);
    }
  }

  const customer = result?.messages.filter((m) => !m.isManagerAlert) ?? [];
  const alerts = result?.messages.filter((m) => m.isManagerAlert) ?? [];

  return (
    <section
      aria-label="Simulador de cobranza"
      data-testid="simulator"
      className="mb-8 rounded-lg border border-indigo-200 bg-indigo-50/50 p-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Simulador de cobranza</h2>
          <p className="mt-0.5 max-w-xl text-sm text-slate-600">
            Mira qué mensajes saldrían en la ejecución diaria, ya con los datos de cada deudor.{" "}
            <strong>No envía ni guarda nada.</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-600">
            Simular para el día
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm shadow-sm"
            />
          </label>
          <button
            type="button"
            onClick={simulate}
            disabled={pending}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {pending ? "Simulando…" : "Simular ejecución diaria"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5" data-testid="simulation-result">
          <p role="status" className="text-sm font-medium text-slate-800">
            {result.messages.length === 0
              ? `Para el ${longDate(result.date)} no saldría ningún mensaje.`
              : `Para el ${longDate(result.date)} saldrían ${result.messages.length} mensajes (${customer.length} a deudores, ${alerts.length} alertas internas).`}
            {result.skipped.length > 0 &&
              ` ${result.skipped.length} ya se enviaron antes y no se repetirían.`}
          </p>

          <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_406px]">
            <ul className="flex flex-col gap-3" aria-label="Mensajes simulados">
              {result.messages.map((m) => (
                <li
                  key={`${m.invoiceId}:${m.ruleId}:${m.isManagerAlert}`}
                  data-testid="simulated-message"
                  className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${m.channel === "whatsapp" ? "bg-emerald-100 text-emerald-800" : "bg-sky-100 text-sky-800"}`}
                    >
                      {CHANNEL[m.channel]}
                    </span>
                    {m.isManagerAlert && (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-violet-700">
                        alerta interna
                      </span>
                    )}
                    <span className="text-slate-500">
                      {m.ruleName} · factura {m.invoiceNumber} · {m.debtorName}
                      {` · ${dueText(m.daysPastDue)}`}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Para: <span className="font-medium text-slate-700">{m.recipient}</span> · vía{" "}
                    {m.provider}
                  </p>
                  {m.channel === "email" && (
                    <p className="mt-1 text-sm font-semibold">{m.subject}</p>
                  )}
                  <p
                    className={`mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg px-3 py-2 text-sm ${m.channel === "whatsapp" ? "bg-emerald-50 text-slate-800" : "bg-slate-50 text-slate-800"}`}
                  >
                    {m.body}
                  </p>
                  {!m.isManagerAlert && m.portalToken && (
                    <button
                      type="button"
                      onClick={() => setPreview(preview?.invoiceId === m.invoiceId ? null : m)}
                      aria-pressed={preview?.invoiceId === m.invoiceId}
                      className="mt-3 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {preview?.invoiceId === m.invoiceId
                        ? "Ocultar portal del cliente"
                        : "Ver portal del cliente"}
                    </button>
                  )}
                </li>
              ))}
            </ul>

            {preview && (
              <aside
                aria-label="Vista previa del portal del cliente"
                data-testid="portal-preview"
                className="lg:sticky lg:top-4 lg:self-start"
              >
                <p className="mb-2 text-xs font-medium text-slate-600">
                  Así lo ve {preview.debtorName} al abrir el enlace
                </p>
                <div className="mx-auto w-[390px] max-w-full rounded-[28px] border-8 border-slate-800 bg-white shadow-xl">
                  <iframe
                    title={`Portal de pago de la factura ${preview.invoiceNumber}`}
                    src={`/pay/${preview.portalToken}`}
                    className="h-[640px] w-full rounded-[18px]"
                  />
                </div>
                <a
                  href={`/pay/${preview.portalToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block text-center text-xs text-indigo-700 hover:underline"
                >
                  Abrir en una pestaña nueva
                </a>
              </aside>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
