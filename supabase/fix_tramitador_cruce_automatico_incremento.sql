-- Bug: al registrar una venta con tramitador que tiene saldo a favor, el
-- cruce automático (tramitador_cruce_automatico) traía v.id, v.monto,
-- v.descuento, v.sede_id, v.cliente_id de "ventas" pero después usaba
-- v_venta.incremento (nunca seleccionado) — Postgres tiraba
-- 'record "v_venta" has no field "incremento"' y la venta no se registraba.
-- Se agrega v.incremento al select. Mismo cuerpo que en
-- incremento_brilla_addi_sistecredito.sql; solo cambia ese select.
-- Es una función (no toca datos): se puede correr varias veces sin riesgo.
create or replace function public.tramitador_cruce_automatico(
  p_tramitador_id uuid,
  p_sede_id uuid
)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tramitador public.tramitadores;
  v_venta record;
  v_pendiente_venta numeric(12, 2);
  v_allocar numeric(12, 2);
  v_saldo_tramitador numeric(12, 2);
  v_cliente_nombre text;
  v_pago_id uuid;
  v_total_cruzado numeric(12, 2) := 0;
begin
  if p_tramitador_id is null or p_sede_id is null then
    return 0;
  end if;

  select * into v_tramitador from public.tramitadores where id = p_tramitador_id;
  if v_tramitador.id is null then
    return 0;
  end if;

  select coalesce(saldo_a_favor, 0) into v_saldo_tramitador
  from public.tramitadores_saldo(null)
  where id = p_tramitador_id;
  v_saldo_tramitador := greatest(coalesce(v_saldo_tramitador, 0), 0);

  if v_saldo_tramitador <= 0 then
    return 0;
  end if;

  for v_venta in
    select v.id, v.monto, v.descuento, v.incremento, v.sede_id, v.cliente_id
    from public.ventas v
    where v.tramitador_id = p_tramitador_id
      and v.sede_id = p_sede_id
      and v.estado = 'abonada'
    order by v.created_at asc
    for update
  loop
    exit when v_saldo_tramitador <= 0;

    select (v_venta.monto - v_venta.descuento + v_venta.incremento) - coalesce(sum(monto), 0) into v_pendiente_venta
      from public.venta_pagos where venta_id = v_venta.id;
    if v_pendiente_venta <= 0 then
      continue;
    end if;

    v_allocar := least(v_saldo_tramitador, v_pendiente_venta);

    select nombre_completo into v_cliente_nombre from public.clientes where id = v_venta.cliente_id;

    insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by)
    values (v_venta.id, v_tramitador.organization_id, v_venta.sede_id, v_allocar, 'cruce_tramitador', auth.uid())
    returning id into v_pago_id;

    insert into public.tramitador_pagos (tramitador_id, organization_id, sede_id, monto, nota, venta_pago_id, created_by)
    values (
      p_tramitador_id, v_tramitador.organization_id, p_sede_id, v_allocar,
      'Cruce automático con venta de ' || coalesce(v_cliente_nombre, 'cliente'), v_pago_id, auth.uid()
    );

    update public.ventas
    set estado = case
      when (select coalesce(sum(monto), 0) from public.venta_pagos where venta_id = v_venta.id) >= (v_venta.monto - v_venta.descuento + v_venta.incremento)
      then 'pagada' else 'abonada'
    end
    where id = v_venta.id;

    v_saldo_tramitador := v_saldo_tramitador - v_allocar;
    v_total_cruzado := v_total_cruzado + v_allocar;
  end loop;

  return v_total_cruzado;
end;
$$;
