-- Devison Marin Benitez (CC 1144067432), CEAPP CALI, venta del 2026-10-19
-- (A2 Especial, Medico 1 categoria, Atenea, $850.000): el cliente pago
-- $700.000 y debia $150.000, pero el paz y salvo de Cali (12/11/2026) se lo
-- perdono (descuento 0 -> 150.000, estado 'abonada' -> 'pagada').
-- Se devuelve a como estaba: descuento 0 y estado 'abonada', es decir, vuelve
-- a deber $150.000 en Clientes en mora. Usa el respaldo que guardo el paz y
-- salvo (paz_y_salvo_cali_backup). No toca pagos ni caja.
-- Idempotente: si ya esta abonada con descuento 0 no hace nada.

do $$
declare
  v_venta constant uuid := '547c1d1a-3011-4d72-8e4d-3b3361815da1';
  v record;
  b record;
begin
  select estado, descuento, monto, incremento into v from public.ventas where id = v_venta;
  if v.estado is null then raise exception 'No se encontro la venta'; end if;
  if v.estado = 'abonada' and v.descuento = 0 then
    raise notice 'Ya estaba restaurada, no se hace nada.';
    return;
  end if;
  select * into b from public.paz_y_salvo_cali_backup where venta_id = v_venta;
  if b.venta_id is null or b.descuento_anterior <> 0 or b.saldo_perdonado <> 150000 then
    raise exception 'El respaldo del paz y salvo no coincide: revisar antes de tocar';
  end if;
  if v.descuento <> 150000 or v.estado <> 'pagada' then
    raise exception 'La venta esta en estado % con descuento %: revisar antes de tocar', v.estado, v.descuento;
  end if;

  alter table public.ventas disable trigger ventas_lock_privileged_columns;
  update public.ventas set descuento = 0, estado = 'abonada' where id = v_venta;
  alter table public.ventas enable trigger ventas_lock_privileged_columns;
end $$;

-- Verificacion: abonada, descuento 0, saldo 150000
select estado, descuento,
       monto - descuento + incremento - (select sum(monto) from public.venta_pagos where venta_id = ventas.id) as saldo
from public.ventas where id = '547c1d1a-3011-4d72-8e4d-3b3361815da1';
