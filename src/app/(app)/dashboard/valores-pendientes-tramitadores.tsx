import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCOP } from "@/lib/format";

export type TramitadorSaldoFila = {
  id: string;
  nombre: string;
  saldoAFavor: number;
};

/**
 * "Valores pendientes" con los tramitadores: quiénes nos deben (saldo
 * negativo) y a quiénes les debemos (saldo positivo). Lo usan el dashboard
 * del recepcionista y el del admin, para que ambos muestren lo mismo.
 */
export function ValoresPendientesTramitadores({ tramitadores }: { tramitadores: TramitadorSaldoFila[] }) {
  const nosDeben = tramitadores.filter((t) => t.saldoAFavor < 0).sort((a, b) => a.saldoAFavor - b.saldoAFavor);
  const lesDebemos = tramitadores.filter((t) => t.saldoAFavor > 0).sort((a, b) => b.saldoAFavor - a.saldoAFavor);
  if (nosDeben.length === 0 && lesDebemos.length === 0) return null;

  return (
    <div className="rounded-2xl bg-gradient-to-br from-white via-white to-indigo-50/40 p-5 shadow-sm shadow-slate-200/70">
      <h2 className="mb-4 text-sm font-semibold text-slate-800">Valores pendientes</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {nosDeben.length > 0 ? (
          <div className="rounded-xl bg-red-50/70 p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-100">
                <ArrowDownRight className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              </span>
              <p className="text-xs font-semibold text-red-700">Nos deben</p>
            </div>
            <ul className="flex flex-col gap-1.5">
              {nosDeben.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-slate-700">{t.nombre}</span>
                  <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">
                    {formatCOP(-t.saldoAFavor)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {lesDebemos.length > 0 ? (
          <div className="rounded-xl bg-emerald-50/70 p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100">
                <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              </span>
              <p className="text-xs font-semibold text-emerald-700">Les debemos</p>
            </div>
            <ul className="flex flex-col gap-1.5">
              {lesDebemos.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-slate-700">{t.nombre}</span>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    {formatCOP(t.saldoAFavor)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
