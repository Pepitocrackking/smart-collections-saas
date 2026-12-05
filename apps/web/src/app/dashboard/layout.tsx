import type { ReactNode } from "react";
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
  const { supabase, org, user, role } = await requireOrg();
  const { count: pending } = await supabase
    .from("payment_reports")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_approval");
  const { data: sessionData } = await supabase.auth.getSession();

  return (
    <PaymentsRealtimeProvider
      orgId={org.id}
      accessToken={sessionData.session?.access_token ?? ""}
      initialPending={pending ?? 0}
    >
      <div className="min-h-screen md:flex">
        <aside className="border-b border-slate-200 bg-white p-4 md:min-h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
          <div className="mb-4 flex items-center justify-between md:block">
            <div>
              <p className="text-lg font-bold tracking-tight text-indigo-700">Smart Collections</p>
              <p className="truncate text-sm font-medium text-slate-800">{org.name}</p>
              <p className="text-xs text-slate-500">{ROLE_LABEL[role]}</p>
            </div>
            <form action={logoutAction} className="md:mt-4">
              <p className="mb-1 hidden truncate text-xs text-slate-500 md:block">{user.email}</p>
              <button
                type="submit"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cerrar sesión
              </button>
            </form>
          </div>
          <Sidebar />
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </PaymentsRealtimeProvider>
  );
}
