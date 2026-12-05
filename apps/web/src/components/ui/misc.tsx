import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { InvoiceStatus } from "@smart-collections/shared";

export function Card({
  children,
  className = "",
  ...rest
}: { children: ReactNode; className?: string } & Omit<
  ComponentProps<"section">,
  "className" | "children"
>) {
  return (
    <section
      {...rest}
      className={`rounded-lg border border-slate-200 bg-white p-5 shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  href,
  cta,
}: {
  title: string;
  description: string;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <h3 className="font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {href && cta && (
        <Link href={href} className={`${linkButton} mt-4 inline-block`}>
          {cta}
        </Link>
      )}
    </div>
  );
}

export const linkButton =
  "rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700";
export const linkButtonSecondary =
  "rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50";

const STATUS_STYLES: Record<InvoiceStatus, { label: string; cls: string }> = {
  pending: { label: "Pendiente", cls: "bg-amber-100 text-amber-800" },
  overdue: { label: "Vencida", cls: "bg-red-100 text-red-800" },
  in_review: { label: "En revisión", cls: "bg-sky-100 text-sky-800" },
  paid: { label: "Pagada", cls: "bg-emerald-100 text-emerald-800" },
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const s = STATUS_STYLES[status];
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>
      {s.label}
    </span>
  );
}
