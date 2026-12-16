-- Cumpleaños de la campana: antes cada pantalla de la app bajaba a Vercel TODOS
-- los clientes activos con fecha de nacimiento (~1.200) y el servidor calculaba
-- cuáles cumplen en los próximos días. Eso gastaba procesamiento (CPU) en cada
-- navegación y fue una de las causas de que Vercel pausara la cuenta.
-- Esta función hace el filtro en la base y devuelve solo los pocos clientes que
-- cumplen años hoy o dentro de p_dias días (hora de Bogotá). Respeta RLS
-- (security invoker): un recepcionista solo ve los de su alcance.
-- Es una función: se puede correr varias veces sin riesgo.

create or replace function public.proximos_cumpleanos(
  p_sede_id uuid default null,
  p_dias integer default 7
)
returns table (
  id uuid,
  nombre_completo text,
  fecha_nacimiento date,
  telefono_pais text,
  telefono text,
  correo_electronico text
)
language sql
stable
security invoker
set search_path = public
as $$
  with hoy as (select (now() at time zone 'America/Bogota')::date as d)
  select c.id, c.nombre_completo, c.fecha_nacimiento, c.telefono_pais, c.telefono, c.correo_electronico
  from public.clientes c, hoy
  where c.active
    and c.fecha_nacimiento is not null
    and (p_sede_id is null or c.sede_id = p_sede_id)
    and exists (
      select 1
      from generate_series(0, greatest(p_dias, 0)) as n
      where to_char(c.fecha_nacimiento, 'MMDD') = to_char(hoy.d + n, 'MMDD')
         -- Nacidos un 29/02: en años no bisiestos cumplen el 01/03 (igual que el cálculo de la app).
         or (
           to_char(c.fecha_nacimiento, 'MMDD') = '0229'
           and to_char(hoy.d + n, 'MMDD') = '0301'
           and extract(day from (date_trunc('year', hoy.d + n) + interval '2 months' - interval '1 day')) = 28
         )
    );
$$;

-- Verificacion: los que cumplen años de hoy a 7 días (pocos).
select count(*) as cumplen_proximos_7_dias from public.proximos_cumpleanos(null, 7);
