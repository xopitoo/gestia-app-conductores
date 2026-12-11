-- C.R.C. VALORAR, 25/11/2026: ese dia no se abrio la caja en Gestia pero se
-- atendio y se recibio el dinero. Se crean las 19 ventas de la hoja de calculo
-- (filas 318 a 336), con su caja del dia 25 ya cerrada, a nombre de Wendy.
--
-- Como quedan registradas (igual que las ventas de Valorar del 24 y 26):
--   * DEBE            -> venta 'abonada' sin pagos (aparece en Clientes en mora)
--   * DATAFONO        -> pago 'tarjeta' con el item "Adicional Datafono" ($10.000)
--   * TRAMITADOR 1/2  -> "Examen 1/2 categoria (tramitador)", tramitador = responsable
--   * MEDICO UNO/DOS  -> "Examen 1 / 2 categorias", sin tramitador
--   * COMBO 5 directo -> PROMO TAXISTAS ($350.000)
--   * COMBO 5 CEAPP   -> Examen 1 (tramitador) $140.000 + Impresion sencilla
--                        (tramitador) $150.000 = $290.000
--   * COMBO 5 JEISON  -> sin tramitador, referido "JEISON": Examen 1 $140.000 +
--                        Impresion sencilla $140.000 = $280.000
--   * CARLOS  $240.000 efectivo -> Examen 1 categoria $240.000, precio del
--                        tramitador $140.000 (igual que sus ventas del 23/09 y 31/10)
--   * ORLANDO $200.000 efectivo -> venta de $140.000 pagada en efectivo y
--                        monto cobrado por el tramitador $200.000 (igual que sus
--                        ventas del 14/10)
-- Los numeros de factura (FE...) no tienen donde guardarse en Gestia.
-- Clientes que ya existen se reutilizan; los que no, se crean en Valorar.
-- Idempotente: si Valorar ya tiene una caja ese dia no hace nada.

do $$
declare
  c_org    constant uuid := '390f1a9c-bad2-42dc-9562-856775c05ae0';
  c_sede   constant uuid := 'c396127a-f17d-413a-b268-8a16e566460d';
  c_wendy  constant uuid := '32308e05-9dda-4327-a029-136bd21b0182';
  t_ceapp  constant uuid := '7fce1c8c-d1e1-4ce1-a9e1-086085e1e97d';
  t_carlos constant uuid := '529917d4-3ea2-41a4-b455-42fa5e5aeab9';
  t_orlando constant uuid := '849b6704-8bee-4e9f-acee-8479c20f3520';
  p_ex1    constant uuid := '87b6c019-f740-4474-a17c-5c85f33c2282';
  p_ex2    constant uuid := 'dc98507b-d711-4ab1-8fa2-a3eae92919b4';
  p_imp    constant uuid := 'b8c5cba4-e3f1-4027-8a0f-a80a8e2670a6';
  p_promo  constant uuid := 'bca1a1dc-b2ce-47d1-bbd4-5bf20e72f74f';
  p_dat    constant uuid := 'af32b866-aad9-4acf-bc4a-bb3451e84a26';
  v_caja uuid;
  v_cliente uuid;
  v_venta uuid;
  v_pago uuid;
  v_ts timestamptz := '2026-11-25T14:00:00Z';
  v_concepto text;
  v_monto numeric;
  v_pagado numeric;
  v_efectivo numeric := 0;
  v_total numeric := 0;
  v_n int := 0;
  r record;
  it jsonb;
  pg jsonb;
  -- doc, nombre, tramitador, referido, precio_tramitador, monto_cobrado, items, pagos
  filas jsonb := $j$[
   {"doc":"1069832778","nombre":"YANN EMILI CALDERON VASQUEZ","items":[["PROMO TAXISTAS","p_promo",350000],["Adicional Datafono","p_dat",10000]],"pagos":[["tarjeta",360000]]},
   {"doc":"1118859311","nombre":"MARIA CAMILA QUINTERO WBERTH","items":[["PROMO TAXISTAS","p_promo",350000]],"pagos":[["transferencia",350000]]},
   {"doc":"38665647","nombre":"JINA PAOLA LOPEZ NIETO","ref":"JEISON","items":[["Examen 1 categoría","p_ex1",140000],["IMPRESION SENCILLA 1 CATEGORIA","p_imp",140000]],"pagos":[["transferencia",280000]]},
   {"doc":"1113525044","nombre":"LUZ NEY PEREZ LASSO","tram":"ceapp","ptram":290000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000],["IMPRESION SENCILLA 1 CATEGORIA (tramitador)","p_imp",150000]],"pagos":[]},
   {"doc":"1110293351","nombre":"JENNIFER GALINDO ERAZO","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"1144098663","nombre":"LAURA VANESSA CASTILLO MOLINA","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"51988706","nombre":"OLGA ALICIA PUENTES VALERO","items":[["Examen 2 categorías (tramitador)","p_ex2",230000]],"pagos":[]},
   {"doc":"38669181","nombre":"CLAUDIA MILENA HERNANDEZ CARDONA","tram":"carlos","ptram":140000,"items":[["Examen 1 categoría","p_ex1",240000]],"pagos":[["efectivo",240000]]},
   {"doc":"79491095","nombre":"JORGE ALEXANDER BARBOSA GUEVARA","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"1005964561","nombre":"SANDRA CATALINA OLAVE RIVEROS","items":[["Examen 1 categoría","p_ex1",240000],["Adicional Datafono","p_dat",10000]],"pagos":[["tarjeta",250000]]},
   {"doc":"16608858","nombre":"ABEL DARIO OLAVE GRAJALES","items":[["Examen 1 categoría","p_ex1",240000],["Adicional Datafono","p_dat",10000]],"pagos":[["tarjeta",250000]]},
   {"doc":"1010127762","nombre":"JUAN CAMILO LOBATON SERNA","tram":"orlando","ptram":140000,"cobrado":200000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[["efectivo",140000]]},
   {"doc":"4742826","nombre":"GIOVANNI ANTONIO DURAN","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"94534380","nombre":"CARLOS ANDRES DUQUE TORO","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"16617813","nombre":"JULIAN CHOY PAZMIN","items":[["Examen 1 categoría","p_ex1",240000]],"pagos":[["efectivo",240000]]},
   {"doc":"1005873059","nombre":"DANIEL SANTIAGO ORTEGA MORENO","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"1061201279","nombre":"ELKIN DANIEL RIASCOS CAICEDO","tram":"ceapp","ptram":140000,"items":[["Examen 1 categoría (tramitador)","p_ex1",140000]],"pagos":[]},
   {"doc":"71212857","nombre":"GIOVANY ANDRES CANO","items":[["Examen 2 categorías","p_ex2",327000]],"pagos":[["efectivo",327000]]},
   {"doc":"1109544606","nombre":"HELLEN OCHOA TUTISTAR","tram":"ceapp","ptram":230000,"items":[["Examen 2 categorías (tramitador)","p_ex2",230000]],"pagos":[]}
  ]$j$::jsonb;
begin
  if exists (
    select 1 from public.caja_sesiones
    where sede_id = c_sede
      and (opened_at at time zone 'America/Bogota')::date = date '2026-11-25'
  ) then
    raise notice 'Valorar ya tiene una caja el 25/11, no se hace nada.';
    return;
  end if;
  if exists (select 1 from public.caja_sesiones where sede_id = c_sede and estado = 'abierta') then
    raise exception 'Valorar tiene una caja abierta ahora: cierrala antes de correr esto';
  end if;

  insert into public.caja_sesiones (organization_id, sede_id, opened_by, opened_at, opening_balance, estado)
  values (c_org, c_sede, c_wendy, '2026-11-25T13:00:00Z', 0, 'abierta')
  returning id into v_caja;

  for r in select value as f from jsonb_array_elements(filas) loop
    v_n := v_n + 1;
    v_ts := '2026-11-25T14:00:00Z'::timestamptz + (v_n * interval '12 minutes');

    -- Cliente: reutiliza el que ya existe (de cualquier sede) o lo crea en Valorar.
    select id into v_cliente from public.clientes
    where organization_id = c_org and tipo_documento = 'CC' and numero_documento = r.f->>'doc';
    if v_cliente is null then
      insert into public.clientes (organization_id, sede_id, tipo_documento, numero_documento, nombre_completo, created_by)
      values (c_org, c_sede, 'CC', r.f->>'doc', r.f->>'nombre', c_wendy)
      returning id into v_cliente;
    end if;

    select sum((x->>2)::numeric), string_agg(x->>0, ', ')
      into v_monto, v_concepto
    from jsonb_array_elements(r.f->'items') x;

    select coalesce(sum((x->>1)::numeric), 0) into v_pagado
    from jsonb_array_elements(r.f->'pagos') x;

    insert into public.ventas (
      organization_id, sede_id, cliente_id, concepto, monto, estado, vendedor_id,
      referido_nombre, tramitador_id, precio_tramitador, monto_cobrado_tramitador,
      created_by, created_at
    ) values (
      c_org, c_sede, v_cliente, v_concepto, v_monto,
      case when v_pagado >= v_monto then 'pagada' else 'abonada' end,
      c_wendy,
      r.f->>'ref',
      case r.f->>'tram' when 'ceapp' then t_ceapp when 'carlos' then t_carlos when 'orlando' then t_orlando end,
      coalesce((r.f->>'ptram')::numeric, 0),
      (r.f->>'cobrado')::numeric,
      c_wendy, v_ts
    ) returning id into v_venta;
    v_total := v_total + v_monto;

    for it in select value from jsonb_array_elements(r.f->'items') loop
      insert into public.venta_items (venta_id, organization_id, sede_id, producto_id, nombre, precio, created_at)
      values (
        v_venta, c_org, c_sede,
        case it->>1 when 'p_ex1' then p_ex1 when 'p_ex2' then p_ex2 when 'p_imp' then p_imp
                    when 'p_promo' then p_promo when 'p_dat' then p_dat end,
        it->>0, (it->>2)::numeric, v_ts
      );
    end loop;

    for pg in select value from jsonb_array_elements(r.f->'pagos') loop
      insert into public.venta_pagos (venta_id, organization_id, sede_id, monto, metodo_pago, created_by, created_at)
      values (v_venta, c_org, c_sede, (pg->>1)::numeric, pg->>0, c_wendy, v_ts)
      returning id into v_pago;
      insert into public.caja_movimientos (caja_sesion_id, organization_id, sede_id, tipo, concepto, monto, metodo_pago, venta_id, venta_pago_id, created_by, created_at)
      values (v_caja, c_org, c_sede, 'ingreso', v_concepto, (pg->>1)::numeric, pg->>0, v_venta, v_pago, c_wendy, v_ts);
      if pg->>0 = 'efectivo' then
        v_efectivo := v_efectivo + (pg->>1)::numeric;
      end if;
    end loop;
  end loop;

  if v_n <> 19 or v_total <> 4167000 or v_efectivo <> 947000 then
    raise exception 'Los totales no cuadran (ventas %, monto %, efectivo %): no se guarda nada', v_n, v_total, v_efectivo;
  end if;

  update public.caja_sesiones
     set estado = 'cerrada', closed_by = c_wendy, closed_at = '2026-11-25T23:30:00Z',
         closing_balance = v_efectivo
   where id = v_caja;
end $$;

-- Verificacion: 19 ventas por $4.167.000 (9 pagadas y 10 abonadas sin pagos) y
-- la caja del 25/11 cerrada con $947.000 de efectivo, $630.000 de
-- transferencia y $860.000 de tarjeta.
select estado, count(*) as ventas, sum(monto) as monto
from public.ventas
where sede_id = 'c396127a-f17d-413a-b268-8a16e566460d'
  and created_at >= '2026-11-25T05:00:00Z' and created_at < '2026-11-26T05:00:00Z'
group by estado;

select cs.estado, cs.closing_balance, m.metodo_pago, sum(m.monto) as ingresos
from public.caja_sesiones cs
join public.caja_movimientos m on m.caja_sesion_id = cs.id
where cs.sede_id = 'c396127a-f17d-413a-b268-8a16e566460d'
  and (cs.opened_at at time zone 'America/Bogota')::date = date '2026-11-25'
group by cs.estado, cs.closing_balance, m.metodo_pago
order by m.metodo_pago;
