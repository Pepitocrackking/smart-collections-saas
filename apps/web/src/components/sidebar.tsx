"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePendingPayments } from "@/components/payments-realtime";

const LINKS = [
  { href: "/dashboard", label: "Resumen", exact: true },
  { href: "/dashboard/deudores", label: "Deudores" },
  { href: "/dashboard/facturas", label: "Facturas" },
  { href: "/dashboard/pagos", label: "Pagos" },
  { href: "/dashboard/cobranza", label: "Cobranza" },
  { href: "/dashboard/importar", label: "Importar" },
  { href: "/dashboard/configuracion", label: "Configuración" },
  { href: "/dashboard/seguridad", label: "Seguridad" },
];

export function Sidebar({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const pending = usePendingPayments();
  return (
    <nav aria-label="Principal" className="flex gap-1 overflow-x-auto md:flex-col">
      {LINKS.map((l) => {
        const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition ${
              active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {l.label}
            {l.href === "/dashboard/pagos" && pending > 0 && (
              <span
                aria-label={`${pending} pagos pendientes`}
                data-testid="pending-badge"
                className="ml-2 inline-block min-w-5 rounded-full bg-amber-500 px-1.5 text-center text-xs font-bold text-white"
              >
                {pending}
              </span>
            )}
          </Link>
        );
      })}
      {children}
    </nav>
  );
}
