-- JEISON es tramitador de C.R.C. VALORAR pero no estaba creado, por eso la venta
-- de Jina Paola Lopez Nieto (CC 38665647, 25/11/2026, $280.000 por transferencia)
-- quedo solo con "JEISON" como referido. Este script:
--   * crea el tramitador JEISON en Valorar (si no existe)
--   * se lo asigna a esa venta, con precio del tramitador $280.000 (todo es para
--     la empresa y el cliente pago todo a la caja: su saldo queda en 0)
--   * quita el texto "JEISON" de referido, que ya no hace falta
-- No toca pagos ni caja. Idempotente.

do $$
declare
  c_org   constant uuid := '390f1a9c-bad2-42dc-9562-856775c05ae0';
  c_sede  constant uuid := 'c396127a-f17d-413a-b268-8a16e566460d';
  c_wendy constant uuid := '32308e05-9dda-4327-a029-136bd21b0182';
  v_venta constant uuid := 'e55432f4-5b1f-4f91-b11c-b6a2c5ecb93c';
  v record;
  v_tram uuid;
begin
  select monto, descuento, incremento, tramitador_id, referido_nombre, sede_id into v
  from public.ventas where id = v_venta;
  if v.monto is null then raise exception 'No se encontro la venta de Jina Paola Lopez'; end if;
  if v.sede_id <> c_sede or v.monto - v.descuento + v.incremento <> 280000 then
    raise exception 'La venta no es la de Valorar por 280.000: revisar';
  end if;
  if v.tramitador_id is not null then
    raise notice 'La venta ya tiene tramitador, no se hace nada.';
    return;
  end if;

  select id into v_tram from public.tramitadores
  where organization_id = c_org and sede_id = c_sede and upper(nombre) = 'JEISON';
  if v_tram is null then
    insert into public.tramitadores (organization_id, sede_id, nombre, created_by)
    values (c_org, c_sede, 'JEISON', c_wendy)
    returning id into v_tram;
  end if;

  update public.ventas
     set tramitador_id = v_tram, precio_tramitador = 280000, referido_nombre = null
   where id = v_venta;
end $$;

-- Verificacion: tramitador JEISON, precio 280000, venta pagada.
select t.nombre, v.monto, v.precio_tramitador, v.estado, v.referido_nombre
from public.ventas v join public.tramitadores t on t.id = v.tramitador_id
where v.id = 'e55432f4-5b1f-4f91-b11c-b6a2c5ecb93c';
