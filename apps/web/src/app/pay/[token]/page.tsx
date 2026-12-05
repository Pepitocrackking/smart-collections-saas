import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { formatBs, formatUsd, type PublicInvoiceView } from "@smart-collections/shared";
import { CopyButton } from "@/components/copy-button";
import { PaymentReportForm } from "@/components/payment-report-form";
import { StatusBadge } from "@/components/ui/misc";
import { fetchPublicInvoice } from "@/lib/portal-api";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pago de factura",
  robots: { index: false, follow: false },
};

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function Row({ label, value, copy }: { label: string; value: string; copy?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <dt className="text-xs text-slate-500">{label}</dt>
        <dd className="break-words text-sm font-medium text-slate-900">{value}</dd>
      </div>
      <CopyButton text={copy ?? value} label="Copiar" />
    </div>
  );
}

function MethodCard({
  title,
  rows,
  all,
}: {
  title: string;
  rows: { label: string; value: string }[];
  all: string;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <CopyButton text={all} label="Copiar todo" />
      </div>
      <dl className="mt-1 divide-y divide-slate-100">
        {rows.map((r) => (
          <Row key={r.label} {...r} />
        ))}
      </dl>
    </section>
  );
}

function PaymentMethods({ methods }: { methods: PublicInvoiceView["paymentMethods"] }) {
  const cards: React.ReactNode[] = [];
  const toAll = (title: string, rows: { label: string; value: string }[]) =>
    [title, ...rows.map((r) => `${r.label}: ${r.value}`)].join("\n");

  if (methods.pago_movil) {
    const m = methods.pago_movil;
    const rows = [
      m.banco && { label: "Banco", value: m.banco },
      m.telefono && { label: "Teléfono", value: m.telefono },
      m.cedula_rif && { label: "Cédula / RIF", value: m.cedula_rif },
    ].filter(Boolean) as { label: string; value: string }[];
    cards.push(
      <MethodCard key="pm" title="Pago Móvil" rows={rows} all={toAll("Pago Móvil", rows)} />,
    );
  }
  if (methods.transferencia) {
    const m = methods.transferencia;
    const rows = [
      m.banco && { label: "Banco", value: m.banco },
      m.cuenta && { label: "Cuenta", value: m.cuenta },
      m.titular && { label: "Titular", value: m.titular },
      m.rif && { label: "RIF", value: m.rif },
    ].filter(Boolean) as { label: string; value: string }[];
    cards.push(
      <MethodCard
        key="tr"
        title="Transferencia bancaria"
        rows={rows}
        all={toAll("Transferencia bancaria", rows)}
      />,
    );
  }
  if (methods.zelle) {
    const m = methods.zelle;
    const rows = [
      m.email && { label: "Correo Zelle", value: m.email },
      m.titular && { label: "Titular", value: m.titular },
    ].filter(Boolean) as { label: string; value: string }[];
    cards.push(<MethodCard key="ze" title="Zelle (USD)" rows={rows} all={toAll("Zelle", rows)} />);
  }

  if (cards.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
        La empresa aún no publicó sus datos de pago. Comunícate con ella para coordinar el pago.
      </p>
    );
  }
  return <div className="grid gap-3">{cards}</div>;
}

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await fetchPublicInvoice(token);
  if (!inv) notFound();

  const settled = inv.status === "paid" || inv.balanceUsd <= 0;
  const bsAmount = inv.rate
    ? (Math.round(inv.balanceUsd * inv.rate.rateBs * 100) / 100).toFixed(2)
    : "";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 px-4 py-8">
      <header>
        <p className="text-sm font-medium text-indigo-700">{inv.organizationName}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Factura {inv.invoiceNumber}</h1>
        <p className="mt-1 text-sm text-slate-600">Para: {inv.debtorName}</p>
      </header>

      <section
        aria-label="Resumen de la factura"
        className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-600">Estado</span>
          <StatusBadge status={inv.status} />
        </div>

        {settled ? (
          <p className="mt-4 rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
            Esta factura está pagada. ¡Gracias!
          </p>
        ) : (
          <>
            <p className="mt-4 text-sm text-slate-600">Saldo a pagar</p>
            <p className="text-4xl font-bold tracking-tight" data-testid="balance-usd">
              {formatUsd(inv.balanceUsd)}
            </p>
            {inv.rate ? (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="text-xl font-semibold text-slate-800" data-testid="balance-bs">
                  {formatBs(inv.balanceUsd, inv.rate.rateBs)}
                </p>
                <CopyButton text={bsAmount} label="Copiar monto en Bs" />
              </div>
            ) : (
              <p className="mt-1 text-sm text-amber-700">
                El equivalente en bolívares no está disponible ahora. Paga en USD o consulta a la
                empresa.
              </p>
            )}
            {inv.rate && (
              <p className="mt-2 text-xs text-slate-500">
                Tasa {inv.rate.source === "manual" ? "fijada por la empresa" : "BCV"}:{" "}
                {inv.rate.rateBs.toLocaleString("es-VE", { maximumFractionDigits: 4 })} Bs/USD ·{" "}
                {formatDate(inv.rate.rateDate)}
                {inv.rate.stale && " (última tasa disponible; puede variar)"}
              </p>
            )}
          </>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Monto de la factura</dt>
            <dd className="font-medium">{formatUsd(inv.amountUsd)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Abonado</dt>
            <dd className="font-medium">{formatUsd(inv.amountPaidUsd)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Vencimiento</dt>
            <dd className="font-medium">{formatDate(inv.dueDate)}</dd>
          </div>
          {inv.daysPastDue > 0 && !settled && (
            <div>
              <dt className="text-xs text-slate-500">Días de retraso</dt>
              <dd className="font-medium text-red-700">{inv.daysPastDue}</dd>
            </div>
          )}
        </dl>
      </section>

      {inv.status === "in_review" && (
        <p className="rounded-md bg-sky-50 p-3 text-sm text-sky-800">
          Recibimos un reporte de pago y está en revisión. Te confirmaremos pronto.
        </p>
      )}

      {!settled && (
        <section aria-label="Cómo pagar" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Cómo pagar</h2>
          <PaymentMethods methods={inv.paymentMethods} />
        </section>
      )}

      {!settled && (
        <section aria-label="Reportar pago" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">¿Ya pagaste?</h2>
          <p className="text-sm text-slate-600">
            Cuéntanos los datos de tu pago para que la empresa lo verifique. No necesitas crear una
            cuenta.
          </p>
          <PaymentReportForm
            token={token}
            balanceUsd={inv.balanceUsd}
            rateBs={inv.rate?.rateBs ?? null}
          />
        </section>
      )}
    </main>
  );
}
