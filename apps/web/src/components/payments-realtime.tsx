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
import { createRealtimeClient } from "@/lib/supabase/client";

type Toast = { id: number; title: string; body: string };

const PendingContext = createContext(0);

/** Cantidad de reportes de pago pendientes de revisión (se actualiza en vivo). */
export const usePendingPayments = () => useContext(PendingContext);

/**
 * Escucha en tiempo real (Supabase Realtime) los reportes de pago de la organización:
 * muestra un aviso cuando llega uno nuevo, mantiene el contador de pendientes y refresca la vista.
 */
export function PaymentsRealtimeProvider({
  orgId,
  accessToken,
  initialPending,
  children,
}: {
  orgId: string;
  /** JWT de la sesión (lo entrega el servidor y se renueva en cada navegación). */
  accessToken: string;
  initialPending: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(initialPending);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const tokenRef = useRef(accessToken);
  const clientRef = useRef<ReturnType<typeof createRealtimeClient> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // el servidor recalcula el valor al revalidar el layout (p. ej. tras aprobar/rechazar)
  useEffect(() => setPending(initialPending), [initialPending]);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // el servidor renueva el token en cada navegación: Realtime lo recibe sin reconectar
  useEffect(() => {
    tokenRef.current = accessToken;
    void clientRef.current?.realtime.setAuth(accessToken);
  }, [accessToken]);

  useEffect(() => {
    const supabase = createRealtimeClient(() => tokenRef.current);
    clientRef.current = supabase;
    let closed = false;

    const refreshCount = async () => {
      const { count } = await supabase
        .from("payment_reports")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending_approval");
      if (!closed && count != null) setPending(count);
    };
    // varios eventos seguidos = un solo refresco de las páginas del servidor
    const refreshPage = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 400);
    };

    const notify = async (row: Record<string, unknown>) => {
      let detail = "";
      const { data: inv } = await supabase
        .from("invoices")
        .select("invoice_number, debtors(name)")
        .eq("id", String(row.invoice_id))
        .maybeSingle();
      if (inv) detail = ` · ${inv.invoice_number}${inv.debtors ? ` (${inv.debtors.name})` : ""}`;
      const id = nextId.current++;
      setToasts((t) => [
        ...t.slice(-3),
        {
          id,
          title: "Nuevo pago reportado",
          body: `${formatUsd(Number(row.amount_reported))} · ref. ${String(row.reference_number)}${detail}`,
        },
      ]);
      setTimeout(() => dismiss(id), 10_000);
    };

    const channel = supabase
      .channel(`payments-${orgId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "payment_reports",
          filter: `org_id=eq.${orgId}`,
        },
        (payload) => {
          void notify(payload.new);
          void refreshCount();
          refreshPage();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "payment_reports",
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          void refreshCount();
          refreshPage();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "invoices", filter: `org_id=eq.${orgId}` },
        refreshPage,
      );

    // Realtime necesita el JWT del usuario para que RLS decida qué eventos recibe
    void supabase.realtime.setAuth(tokenRef.current);
    channel.subscribe();

    return () => {
      closed = true;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      clientRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [orgId, router, dismiss]);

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
