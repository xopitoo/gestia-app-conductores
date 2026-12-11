-- Dejar el saldo del tramitador CARLOS (C.R.C. VALORAR) en +$287.000 a favor
-- de Carlos, segun su planilla del 17/11/2026 (debia $323.000; hoy pago
-- $610.000 por datafono y se le carga el examen de Juliana Martinez $150.000).
--
-- CORRER SOLO DESPUES de registrar en la app:
--   1) la venta de Juliana Martinez Hernandez (examen 1 categoria + $10.000
--      de datafono, tramitador Carlos, sin pago), y
--   2) el abono de Carlos por $610.000 (Tramitadores > Carlos > Registrar abono).
-- Con eso el saldo de la app queda cerca de +$437.000; este script registra
-- UNA fila en tramitador_pagos "Ajuste saldo anterior segun planilla" por la
-- diferencia exacta para que quede en +$287.000 (es lo que arrastra la
-- planilla de antes y la app no tiene). No toca caja_movimientos.
-- tramitador_pagos solo admite montos positivos (bajan el saldo): si el saldo
-- ya esta por debajo de +$287.000 el script se detiene sin tocar nada.
-- Si ya existe un ajuste anterior de este script, lo reemplaza (se puede
-- volver a correr).

do $$
declare
  t constant uuid := '529917d4-3ea2-41a4-b455-42fa5e5aeab9';
  c_objetivo constant numeric := 287000;
  v_org uuid;
  v_sede uuid;
  v_user uuid;
  v_saldo numeric;
  v_ajuste numeric;
begin
  select organization_id, sede_id into v_org, v_sede from public.tramitadores where id = t;
  select created_by into v_user from public.ventas where tramitador_id = t order by created_at desc limit 1;
  if v_org is null or v_user is null then raise exception 'No encontre a Carlos'; end if;

  if not exists (
    select 1 from public.ventas v join public.clientes c on c.id = v.cliente_id
    where v.tramitador_id = t and c.numero_documento = '1107846473' and v.estado <> 'anulada'
  ) then
    raise exception 'Falta registrar la venta de Juliana Martinez (CC 1107846473) con Carlos: no se toca nada';
  end if;

  delete from public.tramitador_pagos
  where tramitador_id = t and nota like 'Ajuste saldo anterior segun planilla Carlos%';

  -- Saldo actual con la misma formula de tramitadores_saldo (positivo = Gestia le debe a el).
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

  v_ajuste := v_saldo - c_objetivo;
  if v_ajuste = 0 then
    raise notice 'El saldo ya es %, no hace falta ajuste.', c_objetivo;
    return;
  end if;
  if v_ajuste < 0 or v_ajuste > 1000000 then
    raise exception 'Ajuste inesperado (%): saldo actual %, no se toca nada. Avisame.', v_ajuste, v_saldo;
  end if;

  insert into public.tramitador_pagos (tramitador_id, organization_id, sede_id, monto, nota, created_by)
  values (t, v_org, v_sede, v_ajuste,
          'Ajuste saldo anterior segun planilla Carlos 17/11/2026 (no es salida de caja)', v_user);

  raise notice 'Saldo antes: %. Ajuste registrado: %. Saldo final: %', v_saldo, v_ajuste, c_objetivo;
end $$;
