import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession } from "@/lib/session";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  // quien ya tiene sesión válida no necesita ver /login ni /register
  if (await getSession()) redirect("/dashboard");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-6 text-xl font-bold tracking-tight text-indigo-700">
        Smart Collections
      </Link>
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {children}
      </div>
    </main>
  );
}
