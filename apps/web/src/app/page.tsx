import Link from "next/link";
import { BellRing, QrCode, Sparkles, Zap } from "lucide-react";
import { healthResponseSchema } from "@smart-collections/shared";
import { linkButton, linkButtonSecondary } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

async function apiOnline(): Promise<boolean> {
  const url =
    process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  try {
    const res = await fetch(`${url}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    return res.ok && healthResponseSchema.safeParse(await res.json()).success;
  } catch {
    return false;
  }
}

export default async function Home() {
  const online = await apiOnline();

  return (
    <main className="relative mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-8 overflow-hidden px-6 py-16">
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 animate-float rounded-full bg-violet-400/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 animate-float-slow rounded-full bg-cyan-300/25 blur-3xl" />
      <p className="relative flex w-fit items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-indigo-700 shadow-sm ring-1 ring-indigo-100">
        <Sparkles className="h-4 w-4" aria-hidden /> Cobranza inteligente
      </p>
      <h1 className="relative animate-fade-up font-display text-5xl font-extrabold tracking-tight sm:text-6xl">
        <span className="text-gradient">Smart Collections</span>
      </h1>
      <p className="relative max-w-2xl text-lg text-slate-600">
        Cobranza inteligente: recordatorios escalonados por WhatsApp y email, portal de pago sin
        fricción y conciliación en tiempo real.
      </p>
      <div className="relative flex gap-3">
        <Link href="/register" className={linkButton}>
          Crear cuenta
        </Link>
        <Link href="/login" className={linkButtonSecondary}>
          Iniciar sesión
        </Link>
      </div>
      <ul className="relative grid gap-4 sm:grid-cols-3">
        {[
          { Icon: BellRing, t: "Recordatorios", d: "Antes y después del vencimiento." },
          { Icon: QrCode, t: "Portal de pago", d: "Sin que tu cliente cree cuenta." },
          { Icon: Zap, t: "Tiempo real", d: "Apruebas y la factura se salda." },
        ].map(({ Icon, t, d }) => (
          <li
            key={t}
            className="card-lift rounded-2xl border border-indigo-100 bg-white/80 p-4 shadow-sm backdrop-blur"
          >
            <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-md shadow-indigo-500/30">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <p className="font-semibold">{t}</p>
            <p className="text-sm text-slate-600">{d}</p>
          </li>
        ))}
      </ul>
      <p className="relative flex items-center gap-2 text-sm text-slate-500">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${online ? "animate-pulse bg-emerald-500" : "bg-red-500"}`}
        />
        API {online ? "operativa" : "no disponible"}
      </p>
    </main>
  );
}
