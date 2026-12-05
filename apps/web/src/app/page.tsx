import { healthResponseSchema } from "@smart-collections/shared";

export const dynamic = "force-dynamic";

type ApiStatus = { ok: boolean; detail: string };

async function checkApi(): Promise<ApiStatus> {
  const url =
    process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  try {
    const res = await fetch(`${url}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return { ok: false, detail: `HTTP ${res.status}` };
    const body = healthResponseSchema.safeParse(await res.json());
    return body.success
      ? { ok: true, detail: body.data.status }
      : { ok: false, detail: "respuesta inválida" };
  } catch {
    return { ok: false, detail: "sin conexión" };
  }
}

export default async function Home() {
  const api = await checkApi();

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Smart Collections</h1>
      <p className="text-slate-600">
        Cobranza inteligente: recordatorios escalonados, portal de pago sin fricción y conciliación
        en tiempo real.
      </p>
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Estado del sistema
        </h2>
        <p className="mt-2 flex items-center gap-2">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${api.ok ? "bg-emerald-500" : "bg-red-500"}`}
          />
          API: {api.ok ? "operativa" : "no disponible"} ({api.detail})
        </p>
      </section>
    </main>
  );
}
