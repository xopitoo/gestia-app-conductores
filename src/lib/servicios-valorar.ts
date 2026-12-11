/**
 * Ventas de C.R.C. Valorar por tipo de servicio (ej. 10 ventas = 3 exámenes
 * dobles + 3 sencillos + 4 RUNT). Una venta es una persona atendida y cuenta
 * una sola vez, por su servicio principal; el adicional de datáfono no es un
 * servicio.
 *
 * La clasificación va por el nombre del producto: para cambiar a qué tipo
 * pertenece uno, se ajusta aquí (un solo lugar).
 */
export type ServicioClave =
  | "examen_sencillo"
  | "examen_doble"
  | "promo_taxistas"
  | "runt"
  | "modificacion_runt"
  | "impresion"
  | "duplicado"
  | "otros";

export const SERVICIO_ETIQUETA: Record<ServicioClave, { singular: string; plural: string }> = {
  examen_sencillo: { singular: "examen sencillo", plural: "exámenes sencillos" },
  examen_doble: { singular: "examen doble", plural: "exámenes dobles" },
  promo_taxistas: { singular: "promo taxistas", plural: "promos taxistas" },
  runt: { singular: "inscripción al RUNT", plural: "inscripciones al RUNT" },
  modificacion_runt: { singular: "modificación RUNT", plural: "modificaciones RUNT" },
  impresion: { singular: "impresión", plural: "impresiones" },
  duplicado: { singular: "duplicado de licencia", plural: "duplicados de licencia" },
  otros: { singular: "otro servicio", plural: "otros servicios" },
};

// Orden en el que se muestran en el cierre.
const ORDEN: ServicioClave[] = [
  "examen_sencillo",
  "examen_doble",
  "promo_taxistas",
  "runt",
  "modificacion_runt",
  "impresion",
  "duplicado",
  "otros",
];

/** null = no es un servicio (ej. el adicional de datáfono). */
export function clasificarServicio(nombreProducto: string): ServicioClave | null {
  const n = nombreProducto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (n.includes("adicional datafono")) return null;
  if (n.includes("modificacion runt")) return "modificacion_runt";
  if (/\brunt\b/.test(n)) return "runt";
  if (n.includes("promo taxistas")) return "promo_taxistas";
  if (n.includes("combo medico doble")) return "examen_doble";
  if (n.includes("combo medico")) return "examen_sencillo";
  if (/^examen 2/.test(n)) return "examen_doble";
  if (/^examen 1/.test(n)) return "examen_sencillo";
  if (n.includes("duplicado")) return "duplicado";
  if (n.includes("impresion")) return "impresion";
  return "otros";
}

export type ServicioResumen = { clave: ServicioClave; cantidad: number; valor: number };

// Si una venta trae varios tipos, cuenta una sola vez como el de mayor prioridad:
// el examen manda sobre todo lo demás (un combo médico doble, que incluye la
// impresión, es 1 venta de examen doble y no 1 examen más 1 impresión).
const PRIORIDAD: ServicioClave[] = [
  "examen_doble",
  "examen_sencillo",
  "promo_taxistas",
  "runt",
  "modificacion_runt",
  "impresion",
  "duplicado",
  "otros",
];

export const CLAVES_EXAMEN: ServicioClave[] = ["examen_sencillo", "examen_doble", "promo_taxistas"];

export type VentaServicio = { clave: ServicioClave; valor: number; exigePin: boolean };

/** Una venta = una persona atendida: se clasifica por su servicio principal. null = no tiene ningún servicio (ej. solo datáfono). */
export function clasificarVenta(items: { nombre: string; precio: number }[]): VentaServicio | null {
  const claves = new Set<ServicioClave>();
  let valor = 0;
  for (const it of items) {
    const c = clasificarServicio(it.nombre);
    if (!c) continue;
    claves.add(c);
    valor += it.precio;
  }
  const clave = PRIORIDAD.find((c) => claves.has(c));
  if (!clave) return null;
  return { clave, valor, exigePin: CLAVES_EXAMEN.includes(clave) };
}

/** Cuenta ventas (no productos) por tipo de servicio. */
export function resumirVentas(ventas: VentaServicio[]): ServicioResumen[] {
  const acc = new Map<ServicioClave, ServicioResumen>();
  for (const v of ventas) {
    const actual = acc.get(v.clave) ?? { clave: v.clave, cantidad: 0, valor: 0 };
    actual.cantidad += 1;
    actual.valor += v.valor;
    acc.set(v.clave, actual);
  }
  return ORDEN.filter((c) => acc.has(c)).map((c) => acc.get(c)!);
}

/** "4 ventas: 2 de exámenes (1 sencillo, 1 doble), 1 impresión, 1 inscripción al RUNT" */
export function frasesServicios(servicios: ServicioResumen[]): string {
  const total = servicios.reduce((acc, s) => acc + s.cantidad, 0);
  if (total === 0) return "Sin ventas";
  const nombre = (s: ServicioResumen) => {
    const et = SERVICIO_ETIQUETA[s.clave];
    return `${s.cantidad} ${s.cantidad === 1 ? et.singular : et.plural}`;
  };
  const examenes = servicios.filter((s) => CLAVES_EXAMEN.includes(s.clave));
  const otros = servicios.filter((s) => !CLAVES_EXAMEN.includes(s.clave));
  const partes: string[] = [];
  const nExamenes = examenes.reduce((acc, s) => acc + s.cantidad, 0);
  if (nExamenes > 0) {
    partes.push(`${nExamenes} ${nExamenes === 1 ? "de examen" : "de exámenes"} (${examenes.map(nombre).join(", ")})`);
  }
  partes.push(...otros.map(nombre));
  return `${total} ${total === 1 ? "venta" : "ventas"}: ${partes.join(", ")}`;
}
