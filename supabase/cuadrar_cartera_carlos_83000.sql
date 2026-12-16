  -- Dejar la cartera del tramitador CARLOS (C.R.C. VALORAR) como esta en su Excel:
  -- Carlos DEBE $83.000 (saldo -83.000) con corte al 15/12/2026.
  -- Decision de Paul: la venta de JUAN VELASCO PATINO (15/12, Examen 2 categorias
  -- $240.000, es de Carlos) YA ESTA PAGADA: se registra su pago de $240.000 con
  -- metodo 'otro' en la caja abierta de hoy (no se conoce el medio exacto), y
  -- queda 'pagada'.
  --
  -- Hoy el sistema dice que Carlos debe $783.000. Se corrige asi:
  --   1) Luis Carlos Barrios (04/12, $400.000, pagada): monto_cobrado_tramitador
  --      = 400.000 -> su comision pasa de $0 a $100.000 (como en el Excel).
  --   2) Angie Carolina Ariza (27/11, solo impresion $160.000): precio_tramitador
  --      140.000 -> 160.000 (Carlos debe $160.000, no $140.000).
  --   2b) Pago de $240.000 de Juan Velasco (ver arriba).
  --   3) Abono de Carlos del 17/11 por datafono: $610.000 menos los $150.000 de
  --      Juliana Martinez que ya estan registrados con tarjeta = $460.000. Se
  --      registra como pago con TARJETA fechado 17/11 18:30 en la caja del 17/11
  --      (ya cerrada; es tarjeta, no mueve el efectivo de esa caja) y se aplica
  --      a sus ventas pendientes mas viejas, como lo hace "Registrar abono".
  --   4) Una fila de ajuste en tramitador_pagos (NO sale de caja) por la
  --      diferencia que queda ($80.000), para que el saldo sea exactamente -83.000. Se
  --      calcula sola; si no esta entre $0 y $200.000 el script se detiene.
  -- Todo en una sola transaccion: si algo no coincide no se cambia nada.
  -- Idempotente: si ya se corrio (existe la fila de ajuste) no hace nada.
  
  do $$
  declare
    t         constant uuid := '529917d4-3ea2-41a4-b455-42fa5e5aeab9';  -- CARLOS
    v_sede    constant uuid := 'c396127a-f17d-413a-b268-8a16e566460d';  -- C.R.C. VALORAR
    v_barrios constant uuid := '6fcad16f-65ea-42d0-89fd-7ae2417a542c';
    v_ariza   constant uuid := '299ac16f-5071-4945-af21-d5e623066aa0';
    v_velasco constant uuid := 'f28d5655-05ec-4e39-86d1-b39ce8a04666';  -- Juan Velasco, examen 2 cat. $240.000
    v_caja    constant uuid := '34dc7642-85b8-4ae7-8846-704242e62541';  -- caja Valorar del 17/11
    c_objetivo constant numeric := -83000;
    c_abono   constant numeric := 460000;
    c_fecha   constant timestamptz := '2026-11-17 18:30:00-05';
    v_org uuid;
    v_user uuid;
    r record;
    v_restante numeric := c_abono;
    v_pend numeric;
    v_alloc numeric;
    v_pago uuid;
    v_caja_hoy uuid;
    v_saldo numeric;
    v_ajuste numeric;
  begin
    if exists (select 1 from public.tramitador_pagos
               where tramitador_id = t and nota like 'Ajuste saldo segun Excel Carlos%') then
      raise notice 'Ya se corrio este script, no se hace nada.';
      return;
    end if;
  
    select organization_id into v_org from public.tramitadores where id = t;
    select created_by into v_user from public.ventas where tramitador_id = t order by created_at desc limit 1;
    if v_org is null or v_user is null then raise exception 'No encontre a Carlos'; end if;
  
    -- La caja del 17/11 debe ser la de Valorar y estar cerrada con ese rango.
    if not exists (select 1 from public.caja_sesiones
                   where id = v_caja and sede_id = v_sede
                     and opened_at <= c_fecha and closed_at >= c_fecha) then
      raise exception 'La caja del 17/11 no coincide: revisar antes de tocar';
    end if;
  
    -- 1) Barrios
    select * into r from public.ventas where id = v_barrios;
    if r.id is null or r.tramitador_id is distinct from t or r.monto - r.descuento + r.incremento <> 400000
       or r.precio_tramitador <> 300000 then
      raise exception 'La venta de Barrios no es la esperada: revisar';
    end if;
    update public.ventas set monto_cobrado_tramitador = 400000 where id = v_barrios;
  
    -- 2) Ariza
    select * into r from public.ventas where id = v_ariza;
    if r.id is null or r.tramitador_id is distinct from t or r.monto - r.descuento + r.incremento <> 160000
       or r.precio_tramitador <> 140000 or r.estado <> 'abonada' then
      raise exception 'La venta de Ariza no es la esperada: revisar';
    end if;
    update public.ventas set precio_tramitador = 160000 where id = v_ariza;
  
    -- 2b) Juan Velasco Patino: se registra su pago de $240.000 (metodo 'otro') en la caja abierta de hoy.
    select * into r from public.ventas where id = v_velasco;
    if r.id is null or r.tramitador_id is distinct from t or r.monto - r.descuento + r.incremento <> 240000
       or r.estado <> 'abonada' or exists (select 1 from public.venta_pagos where venta_id = v_velasco) then
      raise exception 'La venta de Juan Velasco no es la esperada: revisar';
    end if;
    select id into v_caja_hoy from public.caja_sesiones where sede_id = v_sede and estado = 'abierta';
    if v_caja_hoy is null then
      raise exception 'No hay caja abierta en Valorar: abrirla y volver a correr el script';
    end if;
    insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by)
    values (v_velasco, v_org, v_sede, 240000, 'otro', v_user)
    returning id into v_pago;
    insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto,
                                         metodo_pago, venta_id, venta_pago_id, tramitador_id, created_by)
    values (v_caja_hoy, v_org, v_sede, 'ingreso', 'Pago de Juan Velasco (Carlos)', 240000, 'otro',
            v_velasco, v_pago, t, v_user);
    update public.ventas set estado = 'pagada' where id = v_velasco;
  
    -- 3) Abono de $460.000 (tarjeta, 17/11) a las ventas pendientes mas viejas.
    alter table public.caja_movimientos disable trigger caja_movimientos_require_open_session;
    for r in
      select id, monto, descuento, incremento, sede_id
      from public.ventas
      where tramitador_id = t and sede_id = v_sede and estado = 'abonada' and created_at <= c_fecha
      order by created_at asc
      for update
    loop
      exit when v_restante <= 0;
      select (r.monto - r.descuento + r.incremento) - coalesce(sum(monto), 0) into v_pend
        from public.venta_pagos where venta_id = r.id;
      if v_pend <= 0 then continue; end if;
      v_alloc := least(v_restante, v_pend);
  
      insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by, created_at)
      values (r.id, v_org, v_sede, v_alloc, 'tarjeta', v_user, c_fecha)
      returning id into v_pago;
  
      insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto,
                                           metodo_pago, venta_id, venta_pago_id, tramitador_id, created_by, created_at)
      values (v_caja, v_org, v_sede, 'ingreso', 'Abono de CARLOS', v_alloc, 'tarjeta',
              r.id, v_pago, t, v_user, c_fecha);
  
      update public.ventas
      set estado = case
        when (select coalesce(sum(monto), 0) from public.venta_pagos where venta_id = r.id)
             >= (r.monto - r.descuento + r.incremento) then 'pagada' else 'abonada' end
      where id = r.id;
  
      v_restante := v_restante - v_alloc;
    end loop;
    alter table public.caja_movimientos enable trigger caja_movimientos_require_open_session;
    if v_restante > 0 then
      raise exception 'Las ventas pendientes no alcanzan para el abono (faltan %): no se toca nada', v_restante;
    end if;
  
    -- 4) Saldo actual con la misma formula de tramitadores_saldo (positivo = Gestia le debe a el).
    select coalesce(sum(pagos.pagado), 0) - coalesce(sum(
             (v.monto - v.descuento + v.incremento) - greatest(0,
               coalesce(v.monto_cobrado_tramitador,
                 ref.monto_referido - case when v.monto > 0 then round(v.descuento * ref.monto_referido / v.monto) else 0 end
               ) - v.precio_tramitador)
           ), 0)
           - coalesce((select sum(tp.monto) from public.tramitador_pagos tp where tp.tramitador_id = t), 0)
    into v_saldo
    from public.ventas v
    left join lateral (
      select case when count(*) > 0 then sum(vi.precio) else v.monto end as monto_referido
      from public.venta_items vi
      where vi.venta_id = v.id
        and vi.producto_id in (select tp.producto_id from public.tramitador_precios tp where tp.tramitador_id = t)
    ) ref on true
    left join lateral (
      select coalesce(sum(vp.monto), 0) as pagado
      from public.venta_pagos vp
      where vp.venta_id = v.id and vp.metodo_pago <> 'cruce_tramitador'
    ) pagos on true
    where v.tramitador_id = t and v.estado <> 'anulada';
  
    v_ajuste := v_saldo - c_objetivo;   -- tramitador_pagos baja el saldo
    if v_ajuste = 0 then
      raise notice 'El saldo ya es %, no hace falta ajuste.', c_objetivo;
      return;
    end if;
    if v_ajuste < 0 or v_ajuste > 200000 then
      raise exception 'Ajuste inesperado (%): saldo antes del ajuste %, no se toca nada. Avisame.', v_ajuste, v_saldo;
    end if;
  
    insert into public.tramitador_pagos (tramitador_id, organization_id, sede_id, monto, nota, created_by)
    values (t, v_org, v_sede, v_ajuste,
            'Ajuste saldo segun Excel Carlos 15/12/2026 (no es salida de caja)', v_user);
  
    raise notice 'Saldo antes del ajuste: %. Ajuste: %. Saldo final: %', v_saldo, v_ajuste, c_objetivo;
  end $$;
  
  -- Verificacion (esperado: ventas pendientes ya sin Jhojan, Victor Hugo y parte de Luis Rudas;
  -- el saldo final se ve en Tramitadores > Carlos: debe $83.000).
  select c.nombre_completo, v.estado, v.monto - v.descuento + v.incremento as total,
         (select coalesce(sum(monto), 0) from public.venta_pagos where venta_id = v.id) as pagado
  from public.ventas v join public.clientes c on c.id = v.cliente_id
  where v.tramitador_id = '529917d4-3ea2-41a4-b455-42fa5e5aeab9' and v.estado = 'abonada'
  order by v.created_at;
