/**
 * PIN en C.R.C. Valorar.
 *
 * En las sedes CEAPP el PIN es el de un curso: un producto puede traer varios
 * (un combo = 2 cursos = 2 PIN). En el CRC el sistema entrega UN solo PIN por
 * persona aunque lleve combo o varios productos en la misma orden, así que ahí
 * el máximo es 1 por venta (ver pinesRequeridosVenta).
 */
export const SEDE_VALORAR_ID = "c396127a-f17d-413a-b268-8a16e566460d";

/** Desde cuándo se exige el PIN al cerrar la caja (las ventas anteriores no bloquean). */
export const PINES_EXIGIDOS_DESDE_CEAPP = "2026-11-05T05:00:00Z";
/** Valorar: desde el 12/12/2026 (00:00 Bogotá). */
export const PINES_EXIGIDOS_DESDE_VALORAR = "2026-12-12T05:00:00Z";

export function pinesExigidosDesde(sedeId: string): string {
  return sedeId === SEDE_VALORAR_ID ? PINES_EXIGIDOS_DESDE_VALORAR : PINES_EXIGIDOS_DESDE_CEAPP;
}

/** PIN que exige una venta, dado lo que suman los cursos_reales de sus productos. */
export function pinesRequeridosVenta(esValorar: boolean, sumaCursosReales: number): number {
  return esValorar ? Math.min(1, sumaCursosReales) : sumaCursosReales;
}
