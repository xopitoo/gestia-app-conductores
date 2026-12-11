  -- Julian Andres Gugu Escue (CC 1002922902), CEAPP SANTANDER, venta del
  -- 2026-10-31 ($930.000): se registro un pago en efectivo de $630.000 pero el
  -- cliente pago $580.000.
  --
  -- Cambios:
  --   * venta_pagos.monto        630.000 -> 580.000
  --   * caja_movimientos.monto   630.000 -> 580.000 (mismo pago, caja del 31 oct)
  -- La venta sigue 'abonada': el saldo pendiente pasa de $300.000 a $350.000.
  -- OJO: la caja del 31 de octubre baja en $50.000 (si ese dia ya se cerro, el
  -- cierre queda con ese valor distinto al contado).
  -- Idempotente: si el pago ya esta en 580.000 no hace nada.
  
  do $$
  declare
    v_venta  constant uuid := 'c7a3275a-3f65-4471-bb7e-48a24e7bf5ef';
    v_pago   constant uuid := '6b9220e6-9bac-4a11-b1ed-e75756c71614';
    v_actual numeric;
    v_total  numeric;
  begin
    select monto into v_actual from public.venta_pagos where id = v_pago and venta_id = v_venta;
    if v_actual is null then
      raise exception 'No se encontro el pago de Julian Gugu';
    end if;
    if v_actual = 580000 then
      raise notice 'Ya estaba corregido, no se hace nada.';
      return;
    end if;
    if v_actual <> 630000 then
      raise exception 'El pago vale % y no 630.000: revisar antes de tocar', v_actual;
    end if;
  
    select monto - descuento + incremento into v_total from public.ventas where id = v_venta;
    if v_total <> 930000 then
      raise exception 'El total de la venta es % y no 930.000: revisar', v_total;
    end if;
  
    update public.venta_pagos set monto = 580000 where id = v_pago;
    update public.caja_movimientos set monto = 580000 where venta_pago_id = v_pago;
  end $$;
  
  -- Verificacion (debe dar pagado 580000, en_caja 580000, saldo 350000, abonada)
  select v.estado,
         (select sum(monto) from public.venta_pagos where venta_id = v.id) as pagado,
         (select sum(monto) from public.caja_movimientos where venta_id = v.id) as en_caja,
         v.monto - v.descuento + v.incremento - (select sum(monto) from public.venta_pagos where venta_id = v.id) as saldo
  from public.ventas v
  where v.id = 'c7a3275a-3f65-4471-bb7e-48a24e7bf5ef';
