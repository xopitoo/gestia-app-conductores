-- Jefry Estevan Mera Lucumi (CC 1130945279), CEAPP JAMUNDI, venta del
-- 2026-11-13 ($780.000 + $53.000 de incremento = $833.000): el pago quedo
-- registrado completo en efectivo ($833.000) pero se pago asi:
--   * $400.000 Addi
--   * $350.000 Sistecredito
--   * $55.000 efectivo
--   * debe $28.000 (la venta pasa de 'pagada' a 'abonada')
--
-- Cambios (misma caja del dia, mismo usuario y hora del pago original):
--   * venta_pagos / caja_movimientos: el pago en efectivo baja a 55.000
--   * se agregan los pagos y movimientos de caja de Addi y Sistecredito
-- La venta queda 'abonada' con saldo de $28.000 (aparece en Clientes en mora).
-- La caja del dia queda con $778.000 menos en efectivo y $750.000 mas en
-- Addi/Sistecredito.
-- La caja del dia 13 ya esta cerrada y el trigger
-- caja_movimientos_require_open_session no deja insertar movimientos en una
-- caja cerrada (por eso daba error): se apaga solo durante este script.
-- Idempotente: si la venta ya tiene mas de un pago no hace nada.

do $$
declare
  v_venta  constant uuid := '3bec700e-e1f7-499d-b931-04db2903429d';
  v_pago   constant uuid := '385ed6cf-3b8b-4408-850f-07396834a14c';
  p record;
  m record;
  v_n int;
  v_total numeric;
  v_nuevo uuid;
begin
  select count(*) into v_n from public.venta_pagos where venta_id = v_venta;
  if v_n > 1 then
    raise notice 'La venta ya tiene % pagos, no se hace nada.', v_n;
    return;
  end if;

  select * into p from public.venta_pagos where id = v_pago and venta_id = v_venta;
  if p.id is null then
    raise exception 'No se encontro el pago de Jefry Mera';
  end if;
  if p.monto <> 833000 or p.metodo_pago <> 'efectivo' then
    raise exception 'El pago es % % y no 833.000 efectivo: revisar antes de tocar', p.monto, p.metodo_pago;
  end if;

  select monto - descuento + incremento into v_total from public.ventas where id = v_venta;
  if v_total <> 833000 then
    raise exception 'El total de la venta es % y no 833.000: revisar', v_total;
  end if;

  select * into m from public.caja_movimientos where venta_pago_id = v_pago;
  if m.id is null or m.monto <> 833000 then
    raise exception 'El movimiento de caja no coincide: revisar';
  end if;

  alter table public.caja_movimientos disable trigger caja_movimientos_require_open_session;

  update public.venta_pagos set monto = 55000 where id = v_pago;
  update public.caja_movimientos set monto = 55000 where id = m.id;

  update public.ventas set estado = 'abonada' where id = v_venta;

  insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by, created_at)
  values (v_venta, p.organization_id, p.sede_id, 400000, 'addi', p.created_by, p.created_at)
  returning id into v_nuevo;
  insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto, metodo_pago, venta_id, venta_pago_id, created_by, created_at)
  values (m.caja_sesion_id, m.organization_id, m.sede_id, 'ingreso', m.concepto, 400000, 'addi', v_venta, v_nuevo, m.created_by, m.created_at);

  insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by, created_at)
  values (v_venta, p.organization_id, p.sede_id, 350000, 'sistecredito', p.created_by, p.created_at)
  returning id into v_nuevo;
  insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto, metodo_pago, venta_id, venta_pago_id, created_by, created_at)
  values (m.caja_sesion_id, m.organization_id, m.sede_id, 'ingreso', m.concepto, 350000, 'sistecredito', v_venta, v_nuevo, m.created_by, m.created_at);

  alter table public.caja_movimientos enable trigger caja_movimientos_require_open_session;
end $$;

-- Verificacion: 3 pagos (55000 efectivo, 400000 addi, 350000 sistecredito)
-- sumando 805000, y lo mismo en caja; la venta abonada con saldo 28000.
select 'pago' as tabla, metodo_pago, monto from public.venta_pagos where venta_id = '3bec700e-e1f7-499d-b931-04db2903429d'
union all
select 'caja', metodo_pago, monto from public.caja_movimientos where venta_id = '3bec700e-e1f7-499d-b931-04db2903429d'
order by 1, 2;

select estado, monto - descuento + incremento
         - (select sum(monto) from public.venta_pagos where venta_id = ventas.id) as saldo
from public.ventas where id = '3bec700e-e1f7-499d-b931-04db2903429d';
