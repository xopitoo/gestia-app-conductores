export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Role = "platform_owner" | "admin" | "recepcionista";

export type OrganizationRow = {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  /** Hash bcrypt, nunca el PIN en sí — null = todavía no lo configuró el admin. */
  pin_hash: string | null;
  created_at: string;
  updated_at: string;
};

export type SedeRow = {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  organization_id: string | null;
  sede_id: string | null;
  role: Role;
  full_name: string;
  active: boolean;
  created_at: string;
};

export type TipoDocumento = "CC" | "TI" | "CE" | "PPT" | "PASAPORTE" | "NIT";
export type Sexo = "M" | "F" | "OTRO";

export type ClienteRow = {
  id: string;
  organization_id: string;
  sede_id: string;
  tipo_documento: TipoDocumento;
  numero_documento: string;
  nombre_completo: string;
  sexo: Sexo | null;
  fecha_nacimiento: string | null;
  telefono_pais: string;
  telefono: string | null;
  correo_electronico: string | null;
  fingerprints_enrolled: number;
  /** Inscrito en el RUNT (Registro Único Nacional de Tránsito). */
  runt: boolean;
  active: boolean;
  /** Vencimiento de licencia para categorías particulares (A1/A2/B1/B2/B3) — se recalcula solo, ver actualizar_vencimiento_licencia. */
  licencia_particular_vence: string | null;
  /** Vencimiento de licencia para categorías públicas (C1/C2/C3) — se recalcula solo, ver actualizar_vencimiento_licencia. */
  licencia_publico_vence: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type TramitadorRow = {
  id: string;
  organization_id: string;
  /** null = visible en todas las sedes; con valor, solo en esa sede. */
  sede_id: string | null;
  nombre: string;
  /** Precio especial (mayorista) que le corresponde a la organización por cada venta suya — no lo que él gana. */
  precio_especial: number;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Pago de comisión a un tramitador — inmutable, solo se inserta. */
export type TramitadorPagoRow = {
  id: string;
  tramitador_id: string;
  organization_id: string;
  sede_id: string | null;
  monto: number;
  nota: string | null;
  created_by: string;
  created_at: string;
};

/** Precio especial de un tramitador para un producto puntual — ver tramitadores.precio_especial para el respaldo genérico. */
export type TramitadorPrecioRow = {
  id: string;
  tramitador_id: string;
  producto_id: string;
  organization_id: string;
  precio_especial: number;
  created_at: string;
  updated_at: string;
};

export type Categoria = "multiple" | "individual";
export type MetodoPago =
  | "efectivo"
  | "transferencia"
  | "tarjeta"
  | "nequi"
  | "addi"
  | "credito"
  | "brilla"
  | "sistecredito"
  | "otro"
  | "cruce_tramitador";

export const METODO_PAGO_LABEL: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  nequi: "Nequi",
  addi: "Addi",
  credito: "Crédito",
  brilla: "Brilla",
  sistecredito: "Sistecrédito",
  otro: "Otro",
  cruce_tramitador: "Cruce con tramitador",
};

/** Métodos que se pueden elegir a mano al registrar un pago/egreso — excluye
 * "cruce_tramitador", que solo lo genera cruzarSaldoTramitador (nunca es una
 * elección manual, siempre va acompañado de descontar el saldo del tramitador). */
export const METODO_PAGO_SELECCIONABLE: MetodoPago[] = [
  "efectivo",
  "transferencia",
  "tarjeta",
  "nequi",
  "addi",
  "credito",
  "brilla",
  "sistecredito",
  "otro",
];

/** Métodos donde tiene sentido pedir una foto/captura del comprobante como
 * respaldo (transferencias y plataformas de pago/financiación externas) —
 * no obligatorio, pero se ofrece el botón para adjuntarla. */
export const METODO_PAGO_CON_COMPROBANTE: MetodoPago[] = [
  "transferencia",
  "nequi",
  "addi",
  "brilla",
  "sistecredito",
];

/** Formas de pago que se manejan con un tramitador (pagarle su comisión, o
 * que él salde lo que debe) — subconjunto más chico que el de ventas: la
 * organización solo trabaja con estas 4 con ellos. */
export const METODO_PAGO_TRAMITADOR: MetodoPago[] = ["efectivo", "tarjeta", "transferencia", "nequi"];

/** De esas 4, todas menos efectivo piden comprobante. */
export const METODO_PAGO_TRAMITADOR_CON_COMPROBANTE: MetodoPago[] = ["tarjeta", "transferencia", "nequi"];
export type EstadoVenta = "pagada" | "abonada" | "anulada";
export type DescuentoTipo = "porcentaje" | "fijo";

export type ProductoRow = {
  id: string;
  organization_id: string;
  /** null = visible en todas las sedes; con valor, solo en esa sede. */
  sede_id: string | null;
  nombre: string;
  descripcion: string | null;
  precio: number;
  categoria: Categoria | null;
  /** Cuántos PINES/cursos reales incluye el producto (0 = no pide PIN; un combo = 2). */
  cursos_reales: number;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type VentaPinRow = {
  id: string;
  organization_id: string;
  sede_id: string;
  venta_id: string;
  cliente_id: string;
  pin: string;
  created_by: string;
  created_at: string;
};

export type FinanciadoraRow = {
  id: string;
  organization_id: string;
  nombre: string;
  /** Fracción decimal (0.021176 = 2.1176%), no porcentaje. */
  tasa_mensual: number;
  /** Fracción decimal sobre el monto original, prorrateada linealmente a lo largo del plazo. */
  tasa_seguro: number;
  plazo_max: number;
  /** Tabla de factores real (cuota/monto por cantidad de cuotas), tomada del simulador público. Si está presente, reemplaza el cálculo por tasa_mensual/tasa_seguro. */
  tabla_factores: (number | null)[] | null;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type SoatTarifaRow = {
  id: string;
  organization_id: string;
  codigo: string;
  categoria: string;
  descripcion: string;
  prima: number;
  contribucion: number;
  tasa_runt: number;
  total: number;
  anio: number;
  orden: number;
  created_at: string;
  updated_at: string;
};

export type CursoInfractoresConfigRow = {
  organization_id: string;
  /** Fracción decimal (0.25 = 25%) del monto ya con descuento que cobra la organización por el curso. */
  porcentaje_curso: number;
  updated_at: string;
};

export type VentaRow = {
  id: string;
  organization_id: string;
  sede_id: string;
  cliente_id: string;
  concepto: string;
  monto: number;
  estado: EstadoVenta;
  vendedor_id: string;
  /** Persona externa (no es un usuario del sistema) que refirió al cliente. */
  referido_nombre: string | null;
  /** Descuento en pesos sobre `monto` (bruto). Lo que hay que cobrar es `monto - descuento + incremento`. */
  descuento: number;
  /** Incremento en pesos sobre `monto` (ej. % de Brilla/Addi/Sistecrédito) — lo opuesto al descuento. Solo se fija al crear la venta, nunca editable después. */
  incremento: number;
  /** Tramitador formal (tabla tramitadores) que trajo a este cliente. */
  tramitador_id: string | null;
  /** Cuánto de esta venta le corresponde a la organización — no lo que gana el tramitador (esa es `monto - descuento + incremento - precio_tramitador`). */
  precio_tramitador: number;
  /** Si el tramitador le cobró al cliente un monto distinto al registrado (ej. por fuera de caja), ese monto — null significa "no es distinto, usar lo que suman los venta_items de este tramitador". Puramente informativo, no afecta monto/caja. */
  monto_cobrado_tramitador: number | null;
  /** Certificado RUNT subido — solo true si ya está paga por completo. */
  certificado: boolean;
  certificado_at: string | null;
  certificado_by: string | null;
  /** Ruta del archivo en el bucket privado `certificados-runt`. */
  certificado_path: string | null;
  /** Categorías de licencia (A1/A2/B1/B2/B3/C1/C2/C3) que esta venta certifica/renueva — alimenta el vencimiento de licencia del cliente. Null si la venta no tiene nada que ver con una licencia. */
  categorias_licencia: string[] | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type VentaItemRow = {
  id: string;
  venta_id: string;
  organization_id: string;
  sede_id: string;
  producto_id: string | null;
  nombre: string;
  precio: number;
  created_at: string;
};

/** Item que se manda a registrar_venta (uno por producto elegido). */
export type VentaItemInput = {
  producto_id: string | null;
  nombre: string;
  precio: number;
};

export type VentaPagoRow = {
  id: string;
  venta_id: string;
  organization_id: string;
  sede_id: string;
  monto: number;
  metodo_pago: MetodoPago;
  metodo_pago_editado_por: string | null;
  metodo_pago_editado_at: string | null;
  /** Ruta del comprobante (foto/captura) en el bucket privado `comprobantes-pago`, si se adjuntó uno. */
  comprobante_path: string | null;
  created_by: string;
  created_at: string;
};

/** Línea de pago que se manda a registrar_venta / registrar_abono. */
export type VentaPagoInput = {
  monto: number;
  metodo_pago: MetodoPago;
  comprobante_path?: string | null;
};

export type EstadoCotizacion = "pendiente" | "convertida" | "rechazada";

export type CotizacionRow = {
  id: string;
  organization_id: string;
  sede_id: string;
  cliente_id: string;
  concepto: string;
  monto: number;
  estado: EstadoCotizacion;
  referido_nombre: string | null;
  valida_hasta: string | null;
  vendedor_id: string;
  venta_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type CotizacionItemRow = {
  id: string;
  cotizacion_id: string;
  organization_id: string;
  sede_id: string;
  producto_id: string | null;
  nombre: string;
  precio: number;
  created_at: string;
};

export type EstadoCaja = "abierta" | "cerrada";

export type CajaSesionRow = {
  id: string;
  organization_id: string;
  sede_id: string;
  opened_by: string;
  opened_at: string;
  closed_by: string | null;
  closed_at: string | null;
  opening_balance: number;
  closing_balance: number | null;
  /** Cuándo el admin marcó que recibió el efectivo de esta caja cerrada — null = por recibir. */
  recibida_at: string | null;
  recibida_by: string | null;
  estado: EstadoCaja;
  created_at: string;
  updated_at: string;
};

export type TipoMovimiento = "ingreso" | "egreso";

export type CajaMovimientoRow = {
  id: string;
  caja_sesion_id: string;
  organization_id: string;
  sede_id: string;
  tipo: TipoMovimiento;
  concepto: string;
  monto: number;
  metodo_pago: MetodoPago | null;
  venta_id: string | null;
  venta_pago_id: string | null;
  tramitador_id: string | null;
  tramitador_pago_id: string | null;
  created_by: string;
  created_at: string;
};

type TableDef<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type FunctionDef<Args, Returns> = {
  Args: Args;
  Returns: Returns;
};

export type Database = {
  public: {
    Tables: {
      organizations: TableDef<OrganizationRow>;
      sedes: TableDef<SedeRow>;
      profiles: TableDef<ProfileRow>;
      clientes: TableDef<ClienteRow>;
      productos: TableDef<ProductoRow>;
      financiadoras: TableDef<FinanciadoraRow>;
      soat_tarifas: TableDef<SoatTarifaRow>;
      curso_infractores_config: TableDef<CursoInfractoresConfigRow>;
      tramitadores: TableDef<TramitadorRow>;
      tramitador_pagos: TableDef<TramitadorPagoRow>;
      tramitador_precios: TableDef<TramitadorPrecioRow>;
      ventas: TableDef<VentaRow>;
      venta_items: TableDef<VentaItemRow>;
      venta_pagos: TableDef<VentaPagoRow>;
      venta_pines: TableDef<VentaPinRow>;
      cotizaciones: TableDef<CotizacionRow>;
      cotizacion_items: TableDef<CotizacionItemRow>;
      caja_sesiones: TableDef<CajaSesionRow>;
      caja_movimientos: TableDef<CajaMovimientoRow>;
    };
    Views: Record<string, never>;
    Functions: {
      registrar_venta: FunctionDef<
        {
          p_sede_id: string;
          p_cliente_id: string;
          p_items: VentaItemInput[];
          p_pagos: VentaPagoInput[];
          p_vendedor_id: string;
          p_pin?: string | null;
          p_referido_nombre?: string | null;
          p_descuento_tipo?: DescuentoTipo | null;
          p_descuento_valor?: number;
          p_tramitador_id?: string | null;
          p_precio_tramitador?: number;
          p_categorias_licencia?: string[] | null;
          p_incremento_tipo?: DescuentoTipo | null;
          p_incremento_valor?: number;
          p_monto_cobrado_tramitador?: number | null;
        },
        VentaRow
      >;
      registrar_abono: FunctionDef<
        {
          p_venta_id: string;
          p_pagos: VentaPagoInput[];
        },
        VentaRow
      >;
      cruzar_saldo_tramitador: FunctionDef<
        { p_venta_id: string; p_monto: number },
        VentaRow
      >;
      anular_venta: FunctionDef<{ p_venta_id: string }, VentaRow>;
      registrar_abono_tramitador: FunctionDef<
        { p_tramitador_id: string; p_sede_id: string; p_pagos: VentaPagoInput[] },
        { total_cruzado: number; total_efectivo: number }[]
      >;
      registrar_comision_tramitador: FunctionDef<
        {
          p_tramitador_id: string;
          p_sede_id: string;
          p_monto: number;
          p_metodo_pago: MetodoPago;
          p_nota: string | null;
        },
        TramitadorPagoRow
      >;
      eliminar_tramitador: FunctionDef<{ p_tramitador_id: string; p_pin: string }, null>;
      proximos_cumpleanos: FunctionDef<
        { p_sede_id: string | null; p_dias: number },
        {
          id: string;
          nombre_completo: string;
          fecha_nacimiento: string;
          telefono_pais: string | null;
          telefono: string | null;
          correo_electronico: string | null;
        }[]
      >;
      tramitadores_saldo: FunctionDef<
        { p_sede_id: string | null },
        {
          id: string;
          nombre: string;
          pagado_clientes: number;
          reclamo: number;
          pagado_tramitador: number;
          saldo_a_favor: number;
        }[]
      >;
      tramitador_extracto: FunctionDef<
        { p_tramitador_id: string },
        {
          fecha: string;
          tipo: "venta" | "abono" | "pago_tramitador";
          referencia_id: string;
          descripcion: string;
          monto: number;
          pagado: number | null;
          total: number | null;
          saldo_acumulado: number;
        }[]
      >;
      corregir_forma_pago_venta: FunctionDef<
        { p_venta_pago_id: string; p_metodo_pago: MetodoPago },
        VentaPagoRow
      >;
      corregir_precio_tramitador_venta: FunctionDef<
        { p_venta_id: string; p_precio_tramitador: number; p_monto_cobrado_tramitador?: number | null },
        VentaRow
      >;
      corregir_items_venta: FunctionDef<{ p_venta_id: string; p_items: VentaItemInput[] }, VentaRow>;
      aplicar_descuento_venta: FunctionDef<
        {
          p_venta_id: string;
          p_descuento_tipo: DescuentoTipo | null;
          p_descuento_valor?: number;
        },
        VentaRow
      >;
      agregar_item_venta: FunctionDef<
        {
          p_venta_id: string;
          p_producto_id: string | null;
          p_nombre: string;
          p_precio: number;
        },
        VentaRow
      >;
      registrar_certificado_runt: FunctionDef<
        { p_venta_id: string; p_certificado_path: string },
        VentaRow
      >;
      set_org_pin: FunctionDef<{ p_pin: string }, null>;
      verify_org_pin: FunctionDef<{ p_pin: string }, boolean>;
      check_login_lockout: FunctionDef<
        { p_email: string },
        { locked: boolean; retry_after_seconds?: number }
      >;
      record_login_attempt: FunctionDef<
        { p_email: string; p_success: boolean },
        null
      >;
      crear_cotizacion: FunctionDef<
        {
          p_sede_id: string;
          p_cliente_id: string;
          p_items: VentaItemInput[];
          p_vendedor_id: string;
          p_referido_nombre?: string | null;
          p_valida_hasta?: string | null;
        },
        CotizacionRow
      >;
      convertir_cotizacion: FunctionDef<
        {
          p_cotizacion_id: string;
          p_pagos: VentaPagoInput[];
          p_pin?: string | null;
        },
        VentaRow
      >;
    };
  };
};
