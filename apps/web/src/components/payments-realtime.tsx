"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { formatUsd } from "@smart-collections/shared";

type Toast = { id: number; title: string; body: string };

const PendingContext = createContext(0);

/** Cantidad de reportes de pago pendientes de revisión (se actualiza en vivo). */
export const usePendingPayments = () => useContext(PendingContext);

/** Cada cuánto consulta el panel si hay pagos o facturas nuevos (ms). */
const POLL_MS = 4000;

type PollData = {
  pending: number;
  latest: {
    id: string;
    amount_reported: number;
    reference_number: string;
    invoice_number: string | null;
    debtor_name: string | null;
  }[];
  stamp: string;
};

/**
 * Mantiene el panel al día consultando `/api/payments/poll` cada pocos segundos (sustituye a
 * Supabase Realtime: con Neon y un servidor sin estado no hay canal push fiable). Avisa cuando llega
 * un reporte nuevo, mantiene el contador de pendientes y refresca las páginas si algo cambió.
 */
export function PaymentsRealtimeProvider({
  initialPending,
  children,
}: {
  initialPending: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(initialPending);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const seen = useRef<Set<string> | null>(null); // null = aún sin primera lectura
  const stamp = useRef<string | null>(null);

  // el servidor recalcula el valor al revalidar el layout (p. ej. tras aprobar/rechazar)
  useEffect(() => setPending(initialPending), [initialPending]);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const announce = (r: PollData["latest"][number]) => {
      const detail = r.invoice_number
        ? ` · ${r.invoice_number}${r.debtor_name ? ` (${r.debtor_name})` : ""}`
        : "";
      const id = nextId.current++;
      setToasts((t) => [
        ...t.slice(-3),
        {
          id,
          title: "Nuevo pago reportado",
          body: `${formatUsd(Number(r.amount_reported))} · ref. ${r.reference_number}${detail}`,
        },
      ]);
      setTimeout(() => dismiss(id), 10_000);
    };

    const tick = async () => {
      if (closed) return;
      if (!document.hidden) {
        try {
          const res = await fetch("/api/payments/poll", { cache: "no-store" });
          if (res.ok && !closed) {
            const data = (await res.json()) as PollData;
            setPending(data.pending);
            if (seen.current) {
              for (const r of data.latest) if (!seen.current.has(r.id)) announce(r);
            }
            seen.current = new Set([...(seen.current ?? []), ...data.latest.map((r) => r.id)]);
            if (stamp.current !== null && stamp.current !== data.stamp) router.refresh();
            stamp.current = data.stamp;
          }
        } catch {
          // sin red: se reintenta en el siguiente ciclo
        }
      }
      if (!closed) timer = setTimeout(tick, POLL_MS);
    };
    void tick();

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
    };
  }, [router, dismiss]);

  return (
    <PendingContext.Provider value={pending}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto rounded-lg border border-emerald-200 bg-white p-3 shadow-lg"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-emerald-700">{t.title}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Cerrar aviso"
                className="text-slate-400 hover:text-slate-600"
              >
                ×
              </button>
            </div>
            <p className="mt-0.5 text-sm text-slate-700">{t.body}</p>
            <Link
              href="/dashboard/pagos"
              onClick={() => dismiss(t.id)}
              className="mt-1 inline-block text-sm font-medium text-indigo-700 hover:underline"
            >
              Revisar pagos
            </Link>
          </div>
        ))}
      </div>
    </PendingContext.Provider>
  );
}
