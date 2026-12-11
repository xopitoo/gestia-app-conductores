import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, GraduationCap, HandCoins, Paperclip, Printer } from "lucide-react";
import { getViewerContext } from "@/lib/viewer";
import { getTramitadorSaldo } from "@/lib/tramitador-saldo";
import { formatCOP, formatDateTime } from "@/lib/format";
import { METODO_PAGO_LABEL } from "@/lib/supabase/types";
import { AbonoForm } from "./abono-form";
import { CertificadoRuntForm } from "./certificado-runt-form";
import { CruceTramitadorForm } from "./cruce-tramitador-form";
import { EditarMetodoPago } from "./editar-metodo-pago";
import { CorregirProductos } from "./corregir-productos";
import { EditarPrecioTramitador } from "./editar-precio-tramitador";
import { PinesForm } from "./pines-form";
import { pinesRequeridosVenta, SEDE_VALORAR_ID } from "@/lib/pines";
import { RuntBadge } from "@/app/(app)/clientes/runt-badge";
import { RuntConsultaLink } from "@/components/runt-link";
import { badgeClass, ESTADO_VENTA_LABEL, linkClass } from "@/lib/ui";

export const metadata: Metadata = { title: "Venta | Gestia App Conductores" };

export default async function VentaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, profile } = await getViewerContext();

  const { data: venta } = await supabase
    .from("ventas")
    .select(
      "id, sede_id, cliente_id, concepto, monto, descuento, incremento, estado, referido_nombre, tramitador_id, precio_tramitador, monto_cobrado_tramitador, certificado, certificado_at, certificado_path, created_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (!venta) {
    notFound();
  }

  const certificadoUrl = venta.certificado_path
    ? (
        await supabase.storage
          .from("certificados-runt")
          .createSignedUrl(venta.certificado_path, 60 * 10)
      ).data?.signedUrl
    : null;

  const [{ data: items }, { data: pagos }, { data: cliente }, { data: sesionAbierta }, { data: tramitador }] =
    await Promise.all([
      supabase
        .from("venta_items")
        .select("id, producto_id, nombre, precio")
        .eq("venta_id", id)
        .order("created_at"),
      supabase
        .from("venta_pagos")
        .select("id, monto, metodo_pago, comprobante_path, created_at")
        .eq("venta_id", id)
        .order("created_at"),
      supabase
        .from("clientes")
        .select("nombre_completo, numero_documento, tipo_documento, telefono, telefono_pais, runt")
        .eq("id", venta.cliente_id)
        .maybeSingle(),
      supabase
        .from("caja_sesiones")
        .select("id")
        .eq("sede_id", venta.sede_id)
        .eq("estado", "abierta")
        .maybeSingle(),
      venta.tramitador_id
        ? supabase.from("tramitadores").select("nombre").eq("id", venta.tramitador_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const { data: tramitadorPrecios } = venta.tramitador_id
    ? await supabase
        .from("tramitador_precios")
        .select("producto_id, precio_especial")
        .eq("tramitador_id", venta.tramitador_id)
    : { data: [] as { producto_id: string; precio_especial: number }[] };

  // Catálogo para "Corregir productos" (solo admin, venta viva y sin certificado): mismo criterio
  // que "Nueva venta" — si la sede tiene catálogo propio no se mezcla con el general.
  const puedeCorregirProductos = profile.role === "admin" && venta.estado !== "anulada" && !venta.certificado;
  const productosCorreccion = puedeCorregirProductos
    ? await (async () => {
        const { data } = await supabase
          .from("productos")
          .select("id, nombre, precio, sede_id")
          .eq("active", true)
          .or(`sede_id.is.null,sede_id.eq.${venta.sede_id}`)
          .order("nombre");
        const propios = (data ?? []).filter((p) => p.sede_id === venta.sede_id);
        return propios.length > 0 ? propios : (data ?? []);
      })()
    : [];

  const comprobanteUrls = new Map(
    await Promise.all(
      (pagos ?? [])
        .filter((p) => p.comprobante_path)
        .map(async (p) => {
          const { data } = await supabase.storage
            .from("comprobantes-pago")
            .createSignedUrl(p.comprobante_path!, 60 * 10);
          return [p.id, data?.signedUrl ?? null] as const;
        }),
    ),
  );

  // PINES de curso: cuántos exige la venta (según sus productos) vs. cuántos hay registrados.
  const itemProductoIds = (items ?? []).map((i) => i.producto_id).filter((x): x is string => !!x);
  const [{ data: productosPin }, { data: pinesVenta }] = await Promise.all([
    itemProductoIds.length
      ? supabase.from("productos").select("id, cursos_reales").in("id", itemProductoIds)
      : Promise.resolve({ data: [] as { id: string; cursos_reales: number }[] }),
    supabase.from("venta_pines").select("id, pin").eq("venta_id", id).order("created_at"),
  ]);
  const cursosPorProducto = new Map((productosPin ?? []).map((p) => [p.id, p.cursos_reales]));
  const pinesRequeridos = pinesRequeridosVenta(
    venta.sede_id === SEDE_VALORAR_ID,
    (items ?? []).reduce((acc, i) => acc + (i.producto_id ? (cursosPorProducto.get(i.producto_id) ?? 0) : 0), 0),
  );
  const pinesFaltan = venta.estado === "anulada" ? 0 : Math.max(0, pinesRequeridos - (pinesVenta ?? []).length);

  const pagado = (pagos ?? []).reduce((acc, p) => acc + p.monto, 0);
  const totalNeto = venta.monto - venta.descuento + venta.incremento;
  const saldo = totalNeto - pagado;
  const estado = ESTADO_VENTA_LABEL[venta.estado] ?? ESTADO_VENTA_LABEL.pagada;

  // Igual que en venta-form.tsx: solo los productos con precio puntual para
  // este tramitador cuentan como "lo que él trajo" — si no hay ninguno con
  // precio puntual, se asume que trajo toda la orden.
  const itemsReferidos = (items ?? []).filter(
    (item) => item.producto_id && (tramitadorPrecios ?? []).some((tp) => tp.producto_id === item.producto_id),
  );
  const baseReferida = itemsReferidos.length > 0 ? itemsReferidos : (items ?? []);
  const montoReferido = baseReferida.reduce((acc, item) => acc + item.precio, 0);
  const descuentoProporcional = venta.monto > 0 ? Math.round((venta.descuento * montoReferido) / venta.monto) : 0;
  // Si el tramitador le cobró al cliente un monto distinto al registrado (por
  // fuera de caja), ese es el que cuenta como "lo que trajo" — ver comentario
  // en la columna monto_cobrado_tramitador.
  const montoReferidoNeto = venta.monto_cobrado_tramitador ?? montoReferido - descuentoProporcional;
  const gananciaTramitador = Math.max(0, montoReferidoNeto - venta.precio_tramitador);
  const hayItemsAjenos = montoReferido < venta.monto && venta.monto_cobrado_tramitador === null;

  // Solo admin puede cruzar (cruzar_saldo_tramitador es admin-only), y solo
  // tiene sentido calcularlo cuando de verdad podría usarse.
  const tramitadorSaldo =
    venta.tramitador_id && venta.estado === "abonada" && profile.role === "admin"
      ? await getTramitadorSaldo(supabase, venta.tramitador_id)
      : null;

  const puedeCorregirMetodoPago =
    venta.estado !== "anulada" &&
    (profile.role === "admin" || (profile.role === "recepcionista" && !!sesionAbierta));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/ventas"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Ventas
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-slate-900">
                {cliente?.nombre_completo ?? "Cliente"}
              </h1>
              {cliente ? <RuntBadge runt={cliente.runt} /> : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {cliente?.tipo_documento} {cliente?.numero_documento} · {formatDateTime(venta.created_at)}
            </p>
            {tramitador ? (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-indigo-600">
                {venta.monto_cobrado_tramitador !== null ? (
                  <span className={`inline-flex items-center gap-1 ${badgeClass("warning")}`}>
                    <HandCoins className="h-3 w-3" aria-hidden="true" />
                    Cobro aparte: {formatCOP(venta.monto_cobrado_tramitador)}
                  </span>
                ) : null}
                <p>
                  Tramitador: {tramitador.nombre} — precio especial {formatCOP(venta.precio_tramitador)}, ganancia
                  del tramitador {formatCOP(gananciaTramitador)} sobre {formatCOP(montoReferidoNeto)} (
                  {venta.monto_cobrado_tramitador !== null ? "lo que él cobró" : "lo que él trajo"})
                  {hayItemsAjenos ? "; el resto de la orden no le corresponde a él" : ""}
                  {profile.role === "admin" ? (
                    <>
                      {" "}
                      <EditarPrecioTramitador
                        ventaId={venta.id}
                        precioActual={venta.precio_tramitador}
                        montoCobradoActual={venta.monto_cobrado_tramitador}
                      />
                    </>
                  ) : null}
                </p>
              </div>
            ) : venta.referido_nombre ? (
              <p className="mt-1 text-xs text-indigo-600">Referido: {venta.referido_nombre}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {cliente ? (
              <RuntConsultaLink documento={`${cliente.tipo_documento} ${cliente.numero_documento}`} />
            ) : null}
            <span className={badgeClass(estado.tone, "md")}>
              {estado.label}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Productos</h2>
          {puedeCorregirProductos ? (
            <div className="mb-3">
              <CorregirProductos
                ventaId={venta.id}
                itemsActuales={(items ?? []).map((i) => ({
                  producto_id: i.producto_id,
                  nombre: i.nombre,
                  precio: i.precio,
                }))}
                productos={productosCorreccion}
                pagado={pagado}
                descuento={venta.descuento}
                incremento={venta.incremento}
              />
            </div>
          ) : null}
          <ul className="flex flex-col divide-y divide-slate-100">
            {(items ?? []).map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-slate-700">{item.nombre}</span>
                <span className="font-medium text-slate-800">{formatCOP(item.precio)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-col gap-0.5 border-t border-slate-200 pt-3 text-sm">
            <div
              className={`flex items-center justify-between ${
                venta.descuento > 0 || venta.incremento > 0 ? "text-slate-500" : "font-semibold text-slate-900"
              }`}
            >
              <span>{venta.descuento > 0 || venta.incremento > 0 ? "Subtotal" : "Total"}</span>
              <span>{formatCOP(venta.monto)}</span>
            </div>
            {venta.descuento > 0 ? (
              <div className="flex items-center justify-between text-emerald-600">
                <span>Descuento</span>
                <span>−{formatCOP(venta.descuento)}</span>
              </div>
            ) : null}
            {venta.incremento > 0 ? (
              <div className="flex items-center justify-between text-amber-600">
                <span>Incremento</span>
                <span>+{formatCOP(venta.incremento)}</span>
              </div>
            ) : null}
            {venta.descuento > 0 || venta.incremento > 0 ? (
              <div className="flex items-center justify-between font-semibold text-slate-900">
                <span>Total</span>
                <span>{formatCOP(totalNeto)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-emerald-600">
              <span>Pagado</span>
              <span>{formatCOP(pagado)}</span>
            </div>
            {saldo > 0 ? (
              <div className="flex items-center justify-between text-amber-700">
                <span>Saldo pendiente</span>
                <span>{formatCOP(saldo)}</span>
              </div>
            ) : null}
          </div>
        </div>

        {pinesRequeridos > 0 || (pinesVenta ?? []).length > 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">
              {venta.sede_id === SEDE_VALORAR_ID ? "PIN" : "PIN del curso"}
            </h2>
            {(pinesVenta ?? []).length > 0 ? (
              <ul className="mb-3 flex flex-wrap gap-2">
                {(pinesVenta ?? []).map((p) => (
                  <li key={p.id} className={badgeClass("info", "md")}>
                    {p.pin}
                  </li>
                ))}
              </ul>
            ) : null}
            {pinesFaltan > 0 ? <PinesForm ventaId={venta.id} faltan={pinesFaltan} /> : null}
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Historial de pagos</h2>
          <ul className="flex flex-col divide-y divide-slate-100">
            {(pagos ?? []).map((p) => (
              <li key={p.id} className="flex flex-col gap-1 py-2 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-slate-700">{METODO_PAGO_LABEL[p.metodo_pago] ?? p.metodo_pago}</p>
                    <p className="text-xs text-slate-400">{formatDateTime(p.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-slate-800">{formatCOP(p.monto)}</span>
                    {comprobanteUrls.get(p.id) ? (
                      <a
                        href={comprobanteUrls.get(p.id)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center gap-1 ${linkClass("primary")}`}
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        Comprobante
                      </a>
                    ) : null}
                    <Link
                      href={`/ventas/${venta.id}/recibo/${p.id}`}
                      className={`flex items-center gap-1 ${linkClass("primary")}`}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Recibo
                    </Link>
                  </div>
                </div>
                {puedeCorregirMetodoPago ? (
                  <EditarMetodoPago ventaId={venta.id} pagoId={p.id} metodoActual={p.metodo_pago} />
                ) : null}
              </li>
            ))}
            {(pagos ?? []).length === 0 ? (
              <li className="py-6 text-center text-slate-400">Sin pagos registrados.</li>
            ) : null}
          </ul>

          {venta.estado === "abonada" ? (
            <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4">
              {tramitadorSaldo !== null ? (
                <CruceTramitadorForm
                  ventaId={venta.id}
                  tramitadorNombre={tramitador?.nombre ?? "Tramitador"}
                  saldoPendienteVenta={saldo}
                  saldoTramitador={tramitadorSaldo}
                />
              ) : null}
              {tramitador ? (
                <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-800">
                  Esta venta la trajo {tramitador.nombre} — lo que falta por pagar se cobra desde{" "}
                  <Link href="/tramitadores" className="font-medium underline">
                    el módulo Tramitadores
                  </Link>
                  , no acá.
                </p>
              ) : sesionAbierta ? (
                <AbonoForm ventaId={venta.id} saldo={saldo} />
              ) : (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  Abrí la caja de esta sede para poder registrar un abono.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {venta.estado !== "anulada" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Certificado RUNT</h2>
          <p className="mb-3 text-xs text-slate-400">
            Para la auditoría, toda venta paga por completo debe tener el certificado subido.
          </p>
          {venta.certificado ? (
            <div className="flex flex-wrap items-center gap-3 text-sm text-emerald-700">
              <span className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                Subido el {formatDateTime(venta.certificado_at!)}
              </span>
              {certificadoUrl ? (
                <a
                  href={certificadoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-1 ${linkClass("primary")}`}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Ver certificado
                </a>
              ) : null}
            </div>
          ) : (
            <div className="max-w-xs">
              <CertificadoRuntForm ventaId={venta.id} saldo={saldo} />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
