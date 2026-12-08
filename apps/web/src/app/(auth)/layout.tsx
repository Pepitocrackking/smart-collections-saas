import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { AuthCard, AuthShowcase } from "@/components/auth-showcase";
import { getSession } from "@/lib/session";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  // quien ya tiene sesión válida no necesita ver /login ni /register
  if (await getSession()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <AuthShowcase />
      <section className="relative flex flex-col items-center justify-center overflow-hidden px-4 py-10">
        {/* en móvil no hay panel lateral: las burbujas dan el color */}
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 animate-float rounded-full bg-violet-400/30 blur-3xl lg:hidden" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 animate-float-slow rounded-full bg-cyan-300/30 blur-3xl lg:hidden" />
        <Link
          href="/"
          className="relative mb-6 flex items-center gap-2 font-display text-xl font-extrabold tracking-tight lg:hidden"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/40">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-gradient">Smart Collections</span>
        </Link>
        <AuthCard>{children}</AuthCard>
      </section>
    </main>
  );
}
