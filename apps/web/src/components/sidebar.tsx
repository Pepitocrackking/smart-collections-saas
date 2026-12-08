"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  BellRing,
  FileText,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { usePendingPayments } from "@/components/payments-realtime";

const LINKS = [
  { href: "/dashboard", label: "Resumen", exact: true, Icon: LayoutDashboard },
  { href: "/dashboard/deudores", label: "Deudores", Icon: Users },
  { href: "/dashboard/facturas", label: "Facturas", Icon: FileText },
  { href: "/dashboard/pagos", label: "Pagos", Icon: Wallet },
  { href: "/dashboard/cobranza", label: "Cobranza", Icon: BellRing },
  { href: "/dashboard/importar", label: "Importar", Icon: Upload },
  { href: "/dashboard/configuracion", label: "Configuración", Icon: Settings },
  { href: "/dashboard/seguridad", label: "Seguridad", Icon: ShieldCheck },
];

export function Sidebar({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const pending = usePendingPayments();
  return (
    <nav
      aria-label="Principal"
      className="flex gap-1 overflow-x-auto [scrollbar-width:none] md:flex-col md:overflow-x-visible [&::-webkit-scrollbar]:hidden"
    >
      {LINKS.map((l) => {
        const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              active
                ? "text-white"
                : "text-indigo-200 hover:bg-white/10 md:hover:pl-4 hover:text-white"
            }`}
          >
            {active && (
              <motion.span
                layoutId="nav-active"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 shadow-lg shadow-indigo-900/50"
              />
            )}
            <l.Icon
              className={`relative h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                active ? "text-white" : "text-indigo-300 group-hover:text-cyan-300"
              }`}
              aria-hidden
            />
            <span className="relative">{l.label}</span>
            {l.href === "/dashboard/pagos" && pending > 0 && (
              <span
                aria-label={`${pending} pagos pendientes`}
                data-testid="pending-badge"
                className="relative ml-auto inline-block min-w-5 animate-pulse rounded-full bg-amber-400 px-1.5 text-center text-xs font-bold text-amber-950"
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
