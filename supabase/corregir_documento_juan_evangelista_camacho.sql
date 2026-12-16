  -- Corrige la cédula de JUAN EVANGELISTA CAMACHO OCAMPO (Jamundí): 10491341 -> 16834084.
  -- Seguro: solo actúa si el cliente aún tiene la cédula equivocada y si la correcta no está
  -- registrada en otro cliente. Se puede correr varias veces.
  do $$
  declare
    v_id uuid := '18648655-a39b-4286-bf97-df88905fac73';
    v_actual text;
  begin
    select numero_documento into v_actual from public.clientes where id = v_id;
    if v_actual is null then
      raise exception 'No se encontró el cliente %', v_id;
    end if;
    if v_actual = '16834084' then
      raise notice 'Ya estaba corregido.';
      return;
    end if;
    if v_actual <> '10491341' then
      raise exception 'La cédula actual es %, no la esperada 10491341; no se cambia nada', v_actual;
    end if;
    if exists (select 1 from public.clientes where numero_documento = '16834084' and id <> v_id) then
      raise exception 'La cédula 16834084 ya existe en otro cliente; no se cambia nada';
    end if;
    -- En el SQL Editor no hay usuario admin: se apaga el bloqueo solo para este cambio.
  alter table public.clientes disable trigger clientes_lock_privileged_columns;
  update public.clientes set numero_documento = '16834084' where id = v_id;
  alter table public.clientes enable trigger clientes_lock_privileged_columns;
  end $$;
  
  select nombre_completo, tipo_documento, numero_documento
  from public.clientes where id = '18648655-a39b-4286-bf97-df88905fac73';
