import type { ReactNode } from "react";
import { LogOut, Sparkles } from "lucide-react";
import { count, eq, payment_reports } from "@smart-collections/db";
import { PaymentsRealtimeProvider } from "@/components/payments-realtime";
import { Sidebar } from "@/components/sidebar";
import { logoutAction } from "@/lib/auth-actions";
import { requireOrg } from "@/lib/org";

const ROLE_LABEL = {
  owner: "Propietario",
  admin: "Administrador",
  viewer: "Solo lectura",
} as const;

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { run, org, user, role } = await requireOrg();
  const [row] = await run((tx) =>
    tx
      .select({ n: count() })
      .from(payment_reports)
      .where(eq(payment_reports.status, "pending_approval")),
  );

  return (
    <PaymentsRealtimeProvider initialPending={row?.n ?? 0}>
      <div className="min-h-screen md:flex">
        <aside className="glow-border m-2 rounded-2xl bg-gradient-to-b from-indigo-950 via-indigo-900 to-violet-950 p-4 text-white shadow-2xl shadow-indigo-900/30 md:sticky md:top-2 md:m-3 md:flex md:h-[calc(100vh-1.5rem)] md:w-64 md:shrink-0 md:flex-col">
          <div className="mb-4 flex items-center justify-between gap-3 md:mb-6 md:block">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 shadow-lg shadow-indigo-900/50">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                Smart Collections
              </p>
              <p className="mt-3 truncate text-sm font-semibold text-white">{org.name}</p>
              <p className="text-xs text-indigo-300">{ROLE_LABEL[role]}</p>
            </div>
          </div>
          <div className="md:flex-1 md:overflow-y-auto md:overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Sidebar />
          </div>
          <form action={logoutAction} className="mt-4 border-t border-white/10 pt-4">
            <p className="mb-2 hidden truncate text-xs text-indigo-300 md:block">{user.email}</p>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition hover:border-fuchsia-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              Cerrar sesión
            </button>
          </form>
        </aside>
        <main className="min-w-0 flex-1 animate-fade-up p-4 md:p-8 md:pl-6">{children}</main>
      </div>
    </PaymentsRealtimeProvider>
  );
}
