import Link from "next/link";
import { DASHBOARD_PRESETS, type DashboardRange } from "@smart-collections/shared";
import { linkButton } from "@/components/ui/misc";

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200";

/** Una sola fila sobre las gráficas: presets + rango personalizado (formulario GET, sin JS). */
export function DashboardFilters({ range }: { range: DashboardRange }) {
  return (
    <form
      method="get"
      aria-label="Filtros del resumen"
      className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">Vencimiento</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rangos rápidos">
          {DASHBOARD_PRESETS.map((p) => {
            const active = range.preset === p.id;
            return (
              <Link
                key={p.id}
                href={p.id === "todo" ? "/dashboard" : `/dashboard?rango=${p.id}`}
                aria-current={active ? "true" : undefined}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {p.label}
              </Link>
            );
          })}
        </div>
      </div>
      <label className="text-xs font-medium text-slate-500">
        Desde
        <input
          type="date"
          name="desde"
          defaultValue={range.preset === "custom" ? (range.from ?? "") : ""}
          className={`${inputClass} mt-1 block`}
        />
      </label>
      <label className="text-xs font-medium text-slate-500">
        Hasta
        <input
          type="date"
          name="hasta"
          defaultValue={range.preset === "custom" ? (range.to ?? "") : ""}
          className={`${inputClass} mt-1 block`}
        />
      </label>
      <button type="submit" className={linkButton}>
        Aplicar
      </button>
    </form>
  );
}
