-- Jhoan Sebastian Leon Rojas (CC 1005107101), CEAPP SANTANDER, venta de hoy
-- 2026-12-04 (B1 carta + examen medico + impresion: $1.270.000 + $114.300 de
-- incremento = $1.384.300). El pago quedo registrado completo en efectivo
-- ($1.384.300) pero se pago asi:
--   * $752.000 en efectivo
--   * $632.300 por Addi (el resto)
-- Cambios (misma caja abierta de hoy, mismo usuario y hora del pago original):
--   * venta_pagos / caja_movimientos: el efectivo baja a 752.000
--   * se agrega el pago y el movimiento de caja de Addi por 632.300
-- La venta sigue 'pagada' (el total no cambia). La caja de hoy queda con
-- $632.300 menos en efectivo y $632.300 mas en Addi.
-- Idempotente: si la venta ya tiene mas de un pago no hace nada.

do $$
declare
  v_venta constant uuid := 'df7389be-1756-4e52-a62e-02330e42914e';
  v_pago  constant uuid := '13ac5075-912d-4e1d-9270-f501831e96c6';
  p record;
  m record;
  v_n int;
  v_total numeric;
  v_estado text;
  v_nuevo uuid;
begin
  select count(*) into v_n from public.venta_pagos where venta_id = v_venta;
  if v_n > 1 then
    raise notice 'La venta ya tiene % pagos, no se hace nada.', v_n;
    return;
  end if;

  select * into p from public.venta_pagos where id = v_pago and venta_id = v_venta;
  if p.id is null then
    raise exception 'No se encontro el pago de Jhoan Leon';
  end if;
  if p.monto <> 1384300 or p.metodo_pago <> 'efectivo' then
    raise exception 'El pago es % % y no 1.384.300 efectivo: revisar antes de tocar', p.monto, p.metodo_pago;
  end if;

  select monto - descuento + incremento into v_total from public.ventas where id = v_venta;
  if v_total <> 1384300 then
    raise exception 'El total de la venta es % y no 1.384.300: revisar', v_total;
  end if;

  select * into m from public.caja_movimientos where venta_pago_id = v_pago;
  if m.id is null or m.monto <> 1384300 then
    raise exception 'El movimiento de caja no coincide: revisar';
  end if;

  select estado into v_estado from public.caja_sesiones where id = m.caja_sesion_id;
  if v_estado <> 'abierta' then
    raise exception 'La caja de este pago ya esta cerrada: avisar antes de tocar';
  end if;

  update public.venta_pagos set monto = 752000 where id = v_pago;
  update public.caja_movimientos set monto = 752000 where id = m.id;

  insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by, created_at)
  values (v_venta, p.organization_id, p.sede_id, 632300, 'addi', p.created_by, p.created_at)
  returning id into v_nuevo;
  insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto, metodo_pago, venta_id, venta_pago_id, created_by, created_at)
  values (m.caja_sesion_id, m.organization_id, m.sede_id, 'ingreso', m.concepto, 632300, 'addi', v_venta, v_nuevo, m.created_by, m.created_at);
end $$;

-- Verificacion: 2 pagos (752000 efectivo, 632300 addi) sumando 1384300, lo
-- mismo en caja, y la venta pagada con saldo 0.
select 'pago' as tabla, metodo_pago, monto from public.venta_pagos where venta_id = 'df7389be-1756-4e52-a62e-02330e42914e'
union all
select 'caja', metodo_pago, monto from public.caja_movimientos where venta_id = 'df7389be-1756-4e52-a62e-02330e42914e'
order by 1, 2;

select estado, monto - descuento + incremento
         - (select sum(monto) from public.venta_pagos where venta_id = ventas.id) as saldo
from public.ventas where id = 'df7389be-1756-4e52-a62e-02330e42914e';
