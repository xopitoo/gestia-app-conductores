import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import { getViewerContext, resolveSedeFilter, resolveSedeId } from "@/lib/viewer";
import { SedeSelect } from "@/components/sede-select";
import { formatCOP } from "@/lib/format";
import { METODO_PAGO_LABEL, type MetodoPago } from "@/lib/supabase/types";
import { bogotaTodayRange, addDaysUTC } from "@/lib/bogota-date";
import { DailyChart } from "./daily-chart";
import { MonthlyYearChart } from "./monthly-year-chart";
import { PaymentBreakdown } from "./payment-breakdown";
import { RecepcionistaDashboard } from "./recepcionista-dashboard";
import { CarteraPorSedeChart } from "./cartera-por-sede-chart";
import { CarteraAntiguedadChart } from "./cartera-antiguedad-chart";
import { getTramitadoresConSaldo } from "@/lib/tramitador-saldo";
import { ValoresPendientesTramitadores } from "./valores-pendientes-tramitadores";
import { getEstadisticas, rangoDe } from "@/lib/estadisticas";
import { EstadisticasAdmin } from "./estadisticas";

export const metadata: Metadata = { title: "Dashboard | Gestia App Conductores" };

/** PostgREST corta cada consulta en 1000 filas: se recorre por páginas para no
 * perder ventas, pagos o ítems (con más de 1000 filas los totales salían mal). */
async function todas<T>(armar: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await armar(desde, desde + 999);
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }
  return filas;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string; rango?: string }>;
}) {
  const { sede: sedeParam, rango: rangoParam } = await searchParams;
  const ctx = await getViewerContext();
  const { supabase, profile, sedes } = ctx;

  const now = new Date();
  // "Hoy" siempre en hora de Bogotá, sin importar el huso horario del
  // servidor — si no, una venta de las 7-11pm Bogotá (medianoche+ UTC)
  // aparecía como "de mañana", o desaparecía al día siguiente antes de
  // tiempo.
  const { start: hoy, end: manana } = bogotaTodayRange(now);

  // Las gráficas, comparaciones y el ranking de cursos son solo para admin
  // — un recepcionista ve en cambio una lista simple de lo que se vendió
  // hoy en su sede, con lo abonado/pendiente de cada venta.
  if (profile.role !== "admin") {
    const sedeId = resolveSedeId(ctx, sedeParam);

    let ventasHoyQuery = supabase
      .from("ventas")
      .select("id, cliente_id, tramitador_id, monto, descuento, incremento, created_at")
      .gte("created_at", hoy.toISOString())
      .lt("created_at", manana.toISOString())
      .neq("estado", "anulada")
      .order("created_at", { ascending: false });
    if (sedeId) ventasHoyQuery = ventasHoyQuery.eq("sede_id", sedeId);
    const { data: ventasHoy } = await ventasHoyQuery;

    const ventaIds = (ventasHoy ?? []).map((v) => v.id);
    const clienteIds = [...new Set((ventasHoy ?? []).map((v) => v.cliente_id))];
    const tramitadorIds = [...new Set((ventasHoy ?? []).map((v) => v.tramitador_id).filter((id): id is string => !!id))];

    let egresosQuery = supabase
      .from("caja_movimientos")
      .select("id, concepto, monto, metodo_pago, created_at")
      .eq("tipo", "egreso")
      .gte("created_at", hoy.toISOString())
      .lt("created_at", manana.toISOString())
      .order("created_at", { ascending: false });
    if (sedeId) egresosQuery = egresosQuery.eq("sede_id", sedeId);

    const [{ data: pagosRows }, { data: clientesRows }, { data: tramitadoresRows }, { data: egresosRows }, { data: sesionAbierta }, tramitadores] =
      await Promise.all([
        ventaIds.length
          ? supabase.from("venta_pagos").select("venta_id, monto, metodo_pago").in("venta_id", ventaIds)
          : Promise.resolve({ data: [] as { venta_id: string; monto: number; metodo_pago: MetodoPago }[] }),
        clienteIds.length
          ? supabase.from("clientes").select("id, nombre_completo").in("id", clienteIds)
          : Promise.resolve({ data: [] as { id: string; nombre_completo: string }[] }),
        tramitadorIds.length
          ? supabase.from("tramitadores").select("id, nombre").in("id", tramitadorIds)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        egresosQuery,
        sedeId
          ? supabase.from("caja_sesiones").select("id").eq("sede_id", sedeId).eq("estado", "abierta").maybeSingle()
          : Promise.resolve({ data: null }),
        // Lista discreta de tramitadores con saldo — solo aparece si la
        // sede tiene tramitadores (hoy, solo C.R.C. VALORAR).
        sedeId ? getTramitadoresConSaldo(supabase, sedeId) : Promise.resolve([]),
      ]);

    const ventasFilas = (ventasHoy ?? []).map((v) => {
      const pagos = (pagosRows ?? []).filter((p) => p.venta_id === v.id);
      const abonado = pagos.reduce((acc, p) => acc + p.monto, 0);
      const metodos = [...new Set(pagos.map((p) => METODO_PAGO_LABEL[p.metodo_pago] ?? p.metodo_pago))].join(
        ", ",
      );
      return {
        id: v.id,
        createdAt: v.created_at,
        clienteNombre: clientesRows?.find((c) => c.id === v.cliente_id)?.nombre_completo ?? "—",
        // Si esta venta tiene tramitador, lo que "debe" no es plata que se
        // le vaya a cobrar al cliente — es al tramitador a quien se le
        // cobra, así la venta traiga además algún producto sin relación
        // con él (ver tramitadores_saldo en schema.sql).
        tramitadorNombre: v.tramitador_id
          ? ((tramitadoresRows ?? []).find((t) => t.id === v.tramitador_id)?.nombre ?? null)
          : null,
        metodos,
        abonado,
        debe: v.monto - v.descuento + v.incremento - abonado,
      };
    });

    const egresosFilas = (egresosRows ?? []).map((e) => ({
      id: e.id,
      createdAt: e.created_at,
      concepto: e.concepto,
      monto: e.monto,
      metodo: e.metodo_pago ? (METODO_PAGO_LABEL[e.metodo_pago] ?? e.metodo_pago) : null,
    }));

    return (
      <RecepcionistaDashboard
        ventas={ventasFilas}
        egresos={egresosFilas}
        cajaAbierta={!!sesionAbierta}
        tramitadores={tramitadores.filter((t) => t.saldoAFavor !== 0)}
      />
    );
  }

  const sedeFilter = resolveSedeFilter(ctx, sedeParam);
  const inicioMes = new Date(now.getFullYear(), now.getMonth(), 1);
  const finMes = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const inicioSemana = addDaysUTC(hoy, -6); // últimos 7 días, incl. hoy

  const anioActual = now.getFullYear();
  const anioAnterior = anioActual - 1;
  const inicioAnioAnterior = new Date(anioAnterior, 0, 1);
  const inicioAnioSiguiente = new Date(anioActual + 1, 0, 1);

  // Todas las ventas de los últimos dos años en un solo fetch: de acá salen
  // los KPIs de hoy/mes, la comparación mensual año actual vs anterior, y
  // (vía venta_items) el conteo de cursos y el ranking por año.
  const ventasAnios = await todas((a, b) => {
    let q = supabase
      .from("ventas")
      .select("id, monto, created_at")
      .gte("created_at", inicioAnioAnterior.toISOString())
      .lt("created_at", inicioAnioSiguiente.toISOString())
      .neq("estado", "anulada");
    if (sedeFilter) q = q.eq("sede_id", sedeFilter);
    return q.order("id").range(a, b);
  });

  const actualPorMes = Array(12).fill(0) as number[];
  const anteriorPorMes = Array(12).fill(0) as number[];
  const ventaYearMap = new Map<string, number>();
  let ventasHoyMonto = 0;
  let ventasMesMonto = 0;
  let ventasMesCount = 0;

  for (const v of ventasAnios ?? []) {
    const d = new Date(v.created_at);
    const y = d.getFullYear();
    ventaYearMap.set(v.id, y);
    if (y === anioActual) actualPorMes[d.getMonth()] += v.monto;
    else if (y === anioAnterior) anteriorPorMes[d.getMonth()] += v.monto;
    if (d >= hoy) ventasHoyMonto += v.monto;
    if (d >= inicioMes && d < finMes) {
      ventasMesMonto += v.monto;
      ventasMesCount += 1;
    }
  }

  // Saldo pendiente: ventas abonadas (no acotado a los últimos dos años a
  // propósito — es un saldo corriente, no algo del período).
  const abonadas = await todas((a, b) => {
    let q = supabase.from("ventas").select("id, monto, descuento, incremento").eq("estado", "abonada");
    if (sedeFilter) q = q.eq("sede_id", sedeFilter);
    return q.order("id").range(a, b);
  });
  // Todos los pagos (de la sede filtrada) sumados por venta, una sola vez.
  const pagadoPorVenta = new Map<string, number>();
  for (const p of await todas((a, b) => {
    let q = supabase.from("venta_pagos").select("venta_id, monto");
    if (sedeFilter) q = q.eq("sede_id", sedeFilter);
    return q.order("id").range(a, b);
  })) {
    pagadoPorVenta.set(p.venta_id, (pagadoPorVenta.get(p.venta_id) ?? 0) + p.monto);
  }
  const pendiente = abonadas.reduce(
    (acc, v) => acc + (v.monto - v.descuento + v.incremento - (pagadoPorVenta.get(v.id) ?? 0)),
    0,
  );

  // Cartera pendiente de alumnos de escuela — nunca C.R.C. Valorar, que no
  // vende cursos. Si el admin filtró a una sede puntual, se ve solo esa
  // (nunca mezclada con las demás); solo con "Todas las sedes" se juntan
  // todas las de escuela para poder compararlas entre sí.
  const sedesEscuela = sedeFilter
    ? sedes.filter((s) => s.id === sedeFilter && s.name !== "C.R.C. VALORAR")
    : sedes.filter((s) => s.name !== "C.R.C. VALORAR");
  const sedeEscuelaIds = sedesEscuela.map((s) => s.id);
  const carteraVentas = sedeEscuelaIds.length
    ? await todas((a, b) =>
        supabase
          .from("ventas")
          .select("id, sede_id, cliente_id, monto, descuento, incremento, created_at")
          .eq("estado", "abonada")
          .in("sede_id", sedeEscuelaIds)
          .order("id")
          .range(a, b),
      )
    : [];
  const pagadoDeCarteraVenta = (id: string) => pagadoPorVenta.get(id) ?? 0;

  const ANTIGUEDAD_BUCKETS = ["0-15 días", "16-30 días", "31-60 días", "61+ días"] as const;
  const carteraPorSedeMap = new Map<string, { monto: number; clientes: Set<string> }>();
  const carteraAntiguedadMap = new Map<string, { monto: number; ordenes: number }>(
    ANTIGUEDAD_BUCKETS.map((b) => [b, { monto: 0, ordenes: 0 }]),
  );

  for (const v of carteraVentas ?? []) {
    const saldo = v.monto - v.descuento + v.incremento - pagadoDeCarteraVenta(v.id);
    if (saldo <= 0) continue;

    const porSede = carteraPorSedeMap.get(v.sede_id) ?? { monto: 0, clientes: new Set<string>() };
    porSede.monto += saldo;
    porSede.clientes.add(v.cliente_id);
    carteraPorSedeMap.set(v.sede_id, porSede);

    const dias = Math.floor((hoy.getTime() - new Date(v.created_at).getTime()) / (1000 * 60 * 60 * 24));
    const bucket =
      dias <= 15 ? ANTIGUEDAD_BUCKETS[0] : dias <= 30 ? ANTIGUEDAD_BUCKETS[1] : dias <= 60 ? ANTIGUEDAD_BUCKETS[2] : ANTIGUEDAD_BUCKETS[3];
    const antiguedad = carteraAntiguedadMap.get(bucket)!;
    antiguedad.monto += saldo;
    antiguedad.ordenes += 1;
  }

  const carteraPorSede = sedesEscuela
    .map((s) => {
      const datos = carteraPorSedeMap.get(s.id);
      return { sedeId: s.id, sedeNombre: s.name, monto: datos?.monto ?? 0, alumnos: datos?.clientes.size ?? 0 };
    })
    .sort((a, b) => b.monto - a.monto);
  const carteraAntiguedad = ANTIGUEDAD_BUCKETS.map((b) => ({ bucket: b, ...carteraAntiguedadMap.get(b)! }));
  const carteraTotalEscuela = carteraPorSede.reduce((acc, s) => acc + s.monto, 0);

  // Reporte de tramitadores del mes: cuántas ventas trajo cada uno —
  // incluye los que están en 0 (para saber quién no ha traído nada) y una
  // fila "Directo" para las ventas sin tramitador. Solo tiene sentido en
  // C.R.C. Valorar (la única sede que hoy tiene tramitadores): se muestra
  // con "Todas las sedes" (parte de la mezcla) o con Valorar seleccionado
  // puntualmente, pero se oculta si el admin filtró a una sede de CEAPP —
  // ahí mostrar datos de Valorar sería mezclar sedes que no pidió ver.
  const sedeValorar = sedes.find((s) => s.name === "C.R.C. VALORAR");
  // También para CEAPP SANTANDER (tiene tramitadores propios): si el admin
  // filtra a Santander, el ranking es el de esa sede. Con "Todas las sedes"
  // se mantiene el de Valorar.
  const sedeSantander = sedes.find((s) => s.name === "CEAPP SANTANDER");
  const sedeReporte =
    sedeFilter && sedeSantander && sedeFilter === sedeSantander.id ? sedeSantander : sedeValorar;
  const mostrarTramitadoresReporte = !!sedeReporte && (!sedeFilter || sedeFilter === sedeReporte.id);
  let tramitadoresReporteQuery = supabase
    .from("tramitadores")
    .select("id, nombre")
    .eq("active", true)
    .order("nombre");
  if (sedeReporte) tramitadoresReporteQuery = tramitadoresReporteQuery.or(`sede_id.is.null,sede_id.eq.${sedeReporte.id}`);
  const { data: tramitadoresReporteRows } = mostrarTramitadoresReporte
    ? await tramitadoresReporteQuery
    : { data: [] as { id: string; nombre: string }[] };

  const { data: ventasMesTramitadorRows } = mostrarTramitadoresReporte
    ? await supabase
        .from("ventas")
        .select("tramitador_id")
        .eq("sede_id", sedeReporte!.id)
        .neq("estado", "anulada")
        .gte("created_at", inicioMes.toISOString())
        .lt("created_at", finMes.toISOString())
    : { data: [] as { tramitador_id: string | null }[] };

  const conteoPorTramitador = new Map<string, number>();
  let ventasDirectasMes = 0;
  for (const v of ventasMesTramitadorRows ?? []) {
    if (v.tramitador_id) {
      conteoPorTramitador.set(v.tramitador_id, (conteoPorTramitador.get(v.tramitador_id) ?? 0) + 1);
    } else {
      ventasDirectasMes += 1;
    }
  }

  const reporteTramitadores = [
    ...(tramitadoresReporteRows ?? []).map((t) => ({ nombre: t.nombre, ventas: conteoPorTramitador.get(t.id) ?? 0 })),
    { nombre: "Directo (sin tramitador)", ventas: ventasDirectasMes },
  ].sort((a, b) => b.ventas - a.ventas || a.nombre.localeCompare(b.nombre));
  const totalReporteTramitadores = reporteTramitadores.reduce((acc, r) => acc + r.ventas, 0);
  const nombreMesReporte = `${new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(now).toUpperCase()} ${anioActual}`;
  const TOP_TRAMITADORES = 7;
  const topTramitadores = reporteTramitadores.slice(0, TOP_TRAMITADORES);
  const restoTramitadores = reporteTramitadores.slice(TOP_TRAMITADORES);

  // Cursos vendidos y ranking: por producto/ítem, no por venta (una venta
  // puede tener varios cursos).
  const itemsAnios = await todas((a, b) => {
    let q = supabase
      .from("venta_items")
      .select("venta_id, nombre, precio")
      .gte("created_at", inicioAnioAnterior.toISOString())
      .lt("created_at", inicioAnioSiguiente.toISOString());
    if (sedeFilter) q = q.eq("sede_id", sedeFilter);
    return q.order("id").range(a, b);
  });

  let cursosAnioActual = 0;
  let cursosAnioAnterior = 0;
  const rankingActual = new Map<string, { cantidad: number; monto: number }>();
  for (const item of itemsAnios ?? []) {
    const y = ventaYearMap.get(item.venta_id);
    if (y === anioActual) {
      cursosAnioActual += 1;
      const r = rankingActual.get(item.nombre) ?? { cantidad: 0, monto: 0 };
      r.cantidad += 1;
      r.monto += item.precio;
      rankingActual.set(item.nombre, r);
    } else if (y === anioAnterior) {
      cursosAnioAnterior += 1;
    }
  }
  const topServicios = [...rankingActual.entries()].sort((a, b) => b[1].cantidad - a[1].cantidad).slice(0, 10);
  const deltaCursos =
    cursosAnioAnterior > 0
      ? Math.round(((cursosAnioActual - cursosAnioAnterior) / cursosAnioAnterior) * 100)
      : null;

  // Pagos: un solo fetch que cubre tanto la ventana de 7 días (para el
  // gráfico diario) como el mes completo (para recaudado + forma de pago),
  // arrancando desde lo que sea más temprano de los dos.
  const desdePagos = inicioSemana < inicioMes ? inicioSemana : inicioMes;
  const pagos = await todas((a, b) => {
    let q = supabase
      .from("venta_pagos")
      .select("monto, metodo_pago, sede_id, created_at")
      .gte("created_at", desdePagos.toISOString())
      .lt("created_at", finMes.toISOString());
    if (sedeFilter) q = q.eq("sede_id", sedeFilter);
    return q.order("id").range(a, b);
  });

  const recaudadoMes = (pagos ?? [])
    .filter((p) => new Date(p.created_at) >= inicioMes)
    .reduce((acc, p) => acc + p.monto, 0);

  const dias: { fecha: Date; total: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const fecha = addDaysUTC(inicioSemana, i);
    const siguiente = addDaysUTC(fecha, 1);
    const total = (pagos ?? [])
      .filter((p) => {
        const t = new Date(p.created_at);
        return t >= fecha && t < siguiente;
      })
      .reduce((acc, p) => acc + p.monto, 0);
    dias.push({ fecha, total });
  }

  const totalesPorMetodo: Partial<Record<MetodoPago, number>> = {};
  for (const p of pagos ?? []) {
    if (new Date(p.created_at) < inicioMes) continue;
    totalesPorMetodo[p.metodo_pago] = (totalesPorMetodo[p.metodo_pago] ?? 0) + p.monto;
  }

  // Clientes activos en el alcance actual.
  let clientesQuery = supabase.from("clientes").select("id", { count: "exact", head: true }).eq("active", true);
  if (sedeFilter) clientesQuery = clientesQuery.eq("sede_id", sedeFilter);
  const { count: clientesCount } = await clientesQuery;

  const rango = rangoDe(rangoParam);
  const estadisticas = await getEstadisticas(supabase, sedeFilter, rango);
  // Quiénes nos deben y a quiénes les debemos entre los tramitadores (todas las sedes, o la elegida).
  const tramitadoresSaldo = (await getTramitadoresConSaldo(supabase, sedeFilter)).filter((t) => t.saldoAFavor !== 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
        <SedeSelect sedes={sedes} currentSedeId={sedeFilter} allowAll={profile.role === "admin"} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Ventas hoy" value={formatCOP(ventasHoyMonto)} tone="indigo" />
        <KpiCard label="Ventas del mes" value={formatCOP(ventasMesMonto)} tone="indigo" />
        <KpiCard label="Pendiente por cobrar" value={formatCOP(pendiente)} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Órdenes del mes" value={String(ventasMesCount)} tone="slate" compact />
        <KpiCard label="Clientes activos" value={String(clientesCount ?? 0)} tone="slate" compact />
        <KpiCard label="Recaudado del mes" value={formatCOP(recaudadoMes)} tone="emerald" compact />
      </div>

      <ValoresPendientesTramitadores tramitadores={tramitadoresSaldo} />

      <EstadisticasAdmin stats={estadisticas} sedes={sedes.map((x) => ({ id: x.id, name: x.name }))} sedeId={sedeFilter} rango={rango} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-slate-800">Recaudo — últimos 7 días</h2>
          <DailyChart dias={dias} />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Forma de pago — este mes</h2>
          <PaymentBreakdown totales={totalesPorMetodo} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-slate-800">
            Ventas por mes — {anioActual} vs {anioAnterior}
          </h2>
          <MonthlyYearChart
            actual={actualPorMes}
            anterior={anteriorPorMes}
            anioActual={anioActual}
            anioAnterior={anioAnterior}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Cursos vendidos por año</h2>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">{anioActual}</span>
              <span className="text-lg font-semibold text-indigo-600">{cursosAnioActual}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">{anioAnterior}</span>
              <span className="text-lg font-semibold text-slate-500">{cursosAnioAnterior}</span>
            </div>
            {deltaCursos !== null ? (
              <p className={`text-xs ${deltaCursos >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {deltaCursos >= 0 ? "+" : ""}
                {deltaCursos}% vs {anioAnterior}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {sedesEscuela.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-800">
                {sedeFilter ? "Cartera de escuela" : "Cartera de escuela — por sede"}
              </h2>
              <span className="text-xs font-semibold text-amber-600">{formatCOP(carteraTotalEscuela)}</span>
            </div>
            <CarteraPorSedeChart sedes={carteraPorSede} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-800">Cartera de escuela — antigüedad</h2>
            <CarteraAntiguedadChart buckets={carteraAntiguedad} />
          </div>
        </div>
      ) : null}

      {mostrarTramitadoresReporte ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">Personas traídas por tramitador — {sedeReporte?.name} — {nombreMesReporte}</h2>
            <span className="text-xs font-semibold text-slate-500">
              Total {totalReporteTramitadores} {totalReporteTramitadores === 1 ? "venta" : "ventas"}
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-2">Tramitador</th>
                  <th className="px-4 py-2 text-right">Ventas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topTramitadores.map((r) => (
                  <tr key={r.nombre}>
                    <td className={`px-4 py-2 ${r.ventas === 0 ? "text-slate-400" : "font-medium text-slate-800"}`}>
                      {r.nombre}
                    </td>
                    <td
                      className={`px-4 py-2 text-right ${r.ventas === 0 ? "text-slate-300" : "font-semibold text-indigo-700"}`}
                    >
                      {r.ventas}
                    </td>
                  </tr>
                ))}
              </tbody>
              {restoTramitadores.length === 0 ? (
                <tfoot>
                  <tr className="border-t-2 border-slate-800 bg-slate-50 font-semibold text-slate-900">
                    <td className="px-4 py-2">Total {nombreMesReporte}</td>
                    <td className="px-4 py-2 text-right">{totalReporteTramitadores}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>

          {restoTramitadores.length > 0 ? (
            <details className="group mt-2 rounded-xl border border-slate-200 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-slate-500">
                <span>Ver los {restoTramitadores.length} restantes</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="overflow-x-auto border-t border-slate-200">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {restoTramitadores.map((r) => (
                      <tr key={r.nombre}>
                        <td
                          className={`px-4 py-2 ${r.ventas === 0 ? "text-slate-400" : "font-medium text-slate-800"}`}
                        >
                          {r.nombre}
                        </td>
                        <td
                          className={`px-4 py-2 text-right ${r.ventas === 0 ? "text-slate-300" : "font-semibold text-indigo-700"}`}
                        >
                          {r.ventas}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-800 bg-slate-50 font-semibold text-slate-900">
                      <td className="px-4 py-2">Total {nombreMesReporte}</td>
                      <td className="px-4 py-2 text-right">{totalReporteTramitadores}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">Ranking de cursos más vendidos — {anioActual}</h2>
        {topServicios.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Todavía no hay ventas este año.</p>
        ) : (
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {topServicios.map(([nombre, { cantidad, monto }], i) => (
              <li key={nombre} className="flex items-center gap-3 text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-700">{nombre}</span>
                <span className="shrink-0 text-right text-xs text-slate-400">
                  {cantidad} {cantidad === 1 ? "venta" : "ventas"}
                  <br />
                  {formatCOP(monto)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
  compact,
}: {
  label: string;
  value: string;
  tone: "indigo" | "amber" | "emerald" | "slate";
  compact?: boolean;
}) {
  const toneClass = {
    indigo: "text-indigo-600",
    amber: "text-amber-600",
    emerald: "text-emerald-600",
    slate: "text-slate-800",
  }[tone];

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white ${compact ? "p-4" : "p-5"}`}>
      <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</h2>
      <p className={`mt-1.5 font-semibold ${toneClass} ${compact ? "text-lg" : "text-2xl"}`}>{value}</p>
    </div>
  );
}
