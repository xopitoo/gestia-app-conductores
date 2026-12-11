-- PIN en C.R.C. VALORAR: cada venta con examen medico, combo o promo taxistas
-- pide el numero de PIN. En el CRC el sistema entrega 1 solo PIN por persona
-- (aunque lleve combo o varios productos), asi que cada producto vale 1 y la
-- aplicacion limita a 1 PIN por venta. No piden PIN: impresiones, duplicado de
-- licencia, Adicional Datafono, RUNT y Modificacion RUNT (quedan en 0).
-- Se puede ajustar producto por producto desde Admin > Productos.
-- Idempotente.

update public.productos
set cursos_reales = 1
where sede_id = 'c396127a-f17d-413a-b268-8a16e566460d' -- C.R.C. VALORAR
  and nombre in (
    'Examen 1 categoría',
    'Examen 2 categorías',
    'COMBO MEDICO + LAMINA',
    'COMBO MEDICO DOBLE + IMPRESION',
    'PROMO TAXISTAS'
  );

-- Por si ya se habia corrido la version anterior de este script.
update public.productos
set cursos_reales = 0
where sede_id = 'c396127a-f17d-413a-b268-8a16e566460d'
  and nombre in ('IMPRESION SENCILLA 1 CATEGORIA', 'IMPRESION DOBLE', 'DUPLICADO LICENCIA');

-- Verificacion: 5 productos con 1 PIN y los 6 restantes en 0.
select nombre, cursos_reales
from public.productos
where sede_id = 'c396127a-f17d-413a-b268-8a16e566460d'
order by cursos_reales desc, nombre;
