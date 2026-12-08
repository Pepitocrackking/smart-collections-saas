"use client";

import { useFormStatus } from "react-dom";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

const base =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm shadow-sm outline-none transition hover:border-indigo-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-100";

export function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({ error, ...props }: ComponentProps<"input"> & { error?: string }) {
  return (
    <input
      id={props.name}
      {...props}
      className={`${base} ${error ? "border-red-400" : "border-slate-300"} ${props.className ?? ""}`}
    />
  );
}

export function Select({ error, ...props }: ComponentProps<"select"> & { error?: string }) {
  return (
    <select
      id={props.name}
      {...props}
      className={`${base} ${error ? "border-red-400" : "border-slate-300"} ${props.className ?? ""}`}
    />
  );
}

export function Textarea({ error, ...props }: ComponentProps<"textarea"> & { error?: string }) {
  return (
    <textarea
      id={props.name}
      rows={3}
      {...props}
      className={`${base} ${error ? "border-red-400" : "border-slate-300"} ${props.className ?? ""}`}
    />
  );
}

export function SubmitButton({
  children,
  pendingText = "Guardando…",
  variant = "primary",
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: "primary" | "danger";
}) {
  const { pending } = useFormStatus();
  const color =
    variant === "danger"
      ? "bg-red-600 transition hover:bg-red-700 focus:ring-red-200"
      : "btn-primary focus:ring-indigo-200";
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm outline-none focus:ring-4 disabled:opacity-60 ${color}`}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: { ok?: boolean; message?: string } }) {
  // Además del aviso en línea (accesible, queda en pantalla) sale una alerta breve arriba a la derecha.
  // El texto es corto y distinto del mensaje para no duplicarlo.
  useEffect(() => {
    if (!state.message) return;
    if (state.ok) toast.success("Cambios guardados");
    else toast.error("Revisa el formulario");
  }, [state]);

  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${
        state.ok
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-red-50 text-red-700 ring-red-200"
      }`}
    >
      {state.message}
    </p>
  );
}
