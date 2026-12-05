"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps, ReactNode } from "react";

const base =
  "w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100";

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
      ? "bg-red-600 hover:bg-red-700 focus:ring-red-200"
      : "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-200";
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-md px-4 py-2 text-sm font-semibold text-white shadow-sm outline-none transition focus:ring-2 disabled:opacity-60 ${color}`}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: { ok?: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
    >
      {state.message}
    </p>
  );
}
