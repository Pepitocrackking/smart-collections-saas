import Link from "next/link";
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
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Smart Collections</h1>
      <p className="text-lg text-slate-600">
        Cobranza inteligente: recordatorios escalonados por WhatsApp y email, portal de pago sin
        fricción y conciliación en tiempo real.
      </p>
      <div className="flex gap-3">
        <Link href="/register" className={linkButton}>
          Crear cuenta
        </Link>
        <Link href="/login" className={linkButtonSecondary}>
          Iniciar sesión
        </Link>
      </div>
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-500" : "bg-red-500"}`}
        />
        API {online ? "operativa" : "no disponible"}
      </p>
    </main>
  );
}
