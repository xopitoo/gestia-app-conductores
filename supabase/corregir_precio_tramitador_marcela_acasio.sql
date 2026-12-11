-- Marcela Acasio (tramitadora, CEAPP SANTANDER): la venta de Andres Felipe
-- Mina Cruz (CC 1062322525, 2026-11-25, Ana Ayala) es de $1.320.000 (Combo
-- Tramitador A2-B1 + Practica C1/B1), el cliente pago todo en efectivo a la
-- caja de Gestia y todo es para la empresa. El precio del tramitador (lo que
-- se queda la organizacion) estaba en $470.000 y por eso el saldo de Marcela
-- salia a favor por $850.000. Debe ser $1.320.000: el saldo de Marcela queda
-- en 0. Solo cambia ventas.precio_tramitador de esa venta (no toca pagos ni
-- caja). Idempotente: si ya esta en 1.320.000 no hace nada.

do $$
declare
  v_venta constant uuid := '03e46728-8efe-48e2-acf5-5b5cc4f35b69';
  v record;
begin
  select concepto, monto, descuento, incremento, precio_tramitador, tramitador_id into v
  from public.ventas where id = v_venta;
  if v.concepto is null then raise exception 'No se encontro la venta'; end if;
  if v.tramitador_id is distinct from '373cf519-cb4c-4ec6-a7c3-3d5314a37359' then
    raise exception 'La venta no es de Marcela Acasio: no se toca';
  end if;
  if v.monto - v.descuento + v.incremento <> 1320000 then
    raise exception 'El total de la venta no es 1.320.000 (%): revisar', v.monto - v.descuento + v.incremento;
  end if;
  if v.precio_tramitador = 1320000 then
    raise notice 'Ya estaba en 1.320.000, no se hace nada.';
    return;
  end if;
  if v.precio_tramitador <> 470000 then
    raise exception 'El precio del tramitador es % y no 470.000: revisar antes de tocar', v.precio_tramitador;
  end if;

  update public.ventas set precio_tramitador = 1320000 where id = v_venta;
end $$;

-- Verificacion
select concepto, monto, precio_tramitador, estado from public.ventas
where id = '03e46728-8efe-48e2-acf5-5b5cc4f35b69';
