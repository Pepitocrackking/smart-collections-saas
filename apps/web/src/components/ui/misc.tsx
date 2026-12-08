import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Clock, CheckCircle2, AlertTriangle, SearchCheck, Inbox } from "lucide-react";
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
      className={`card-lift rounded-2xl border border-indigo-100 bg-white/90 p-5 shadow-sm backdrop-blur ${className}`}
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
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          <span className="text-gradient">{title}</span>
        </h1>
        <div className="mt-1.5 h-1 w-12 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        {description && <p className="mt-2 text-sm text-slate-600">{description}</p>}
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
    <div className="rounded-2xl border border-dashed border-indigo-300 bg-white/80 px-6 py-12 text-center">
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600">
        <Inbox className="h-6 w-6" aria-hidden />
      </span>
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

export const linkButton = "btn-primary rounded-lg px-4 py-2 text-sm font-semibold text-white";
export const linkButtonSecondary =
  "rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50";

const STATUS_STYLES: Record<InvoiceStatus, { label: string; cls: string; Icon: typeof Clock }> = {
  pending: { label: "Pendiente", cls: "bg-amber-50 text-amber-800 ring-amber-200", Icon: Clock },
  overdue: { label: "Vencida", cls: "bg-red-50 text-red-700 ring-red-200", Icon: AlertTriangle },
  in_review: {
    label: "En revisión",
    cls: "bg-sky-50 text-sky-800 ring-sky-200",
    Icon: SearchCheck,
  },
  paid: {
    label: "Pagada",
    cls: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const { label, cls, Icon } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}
