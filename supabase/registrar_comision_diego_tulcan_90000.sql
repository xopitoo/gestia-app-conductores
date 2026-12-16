-- DIEGO TULCAN (tramitador, C.R.C. VALORAR): su comision de $90.000 por la venta
-- de Cesar Augusto Alvarez Moreno (24/11/2026: cliente pago $150.000 a la caja,
-- Diego le cobro $240.000 -> comision 240.000 - 150.000) ya se le pago, pero el
-- sistema seguia mostrando que se le debian $90.000.
-- Se registra el pago SOLO en tramitador_pagos (baja su saldo a 0). NO crea
-- movimiento de caja, porque la plata ya salio por fuera y asi no se descuadra
-- ninguna caja (ni la de hoy ni una cerrada).
-- Se detiene si su saldo no es exactamente +90.000. Idempotente.

do $$
declare
  t constant uuid := '3aed4286-6d84-4d64-a617-8de4635272af';  -- DIEGO TULCAN
  v_org uuid;
  v_sede uuid;
  v_user uuid;
  v_saldo numeric;
begin
  if exists (select 1 from public.tramitador_pagos
             where tramitador_id = t and nota like 'Comision pagada segun Paul%') then
    raise notice 'Ya estaba registrado, no se hace nada.';
    return;
  end if;

  select organization_id, sede_id into v_org, v_sede from public.tramitadores where id = t;
  select created_by into v_user from public.ventas where tramitador_id = t order by created_at desc limit 1;
  if v_org is null or v_user is null then raise exception 'No encontre a Diego Tulcan'; end if;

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

  if v_saldo <> 90000 then
    raise exception 'El saldo de Diego Tulcan es % y no 90.000: no se toca nada', v_saldo;
  end if;

  insert into public.tramitador_pagos (tramitador_id, organization_id, sede_id, monto, nota, created_by)
  values (t, v_org, v_sede, 90000,
          'Comision pagada segun Paul (venta Cesar Augusto Alvarez 24/11/2026) - sin movimiento de caja', v_user);
end $$;

-- Verificacion: pagos de Diego (deben ser 90.000 de septiembre + 90.000 de esta comision)
select monto, nota, created_at from public.tramitador_pagos
where tramitador_id = '3aed4286-6d84-4d64-a617-8de4635272af' order by created_at;
