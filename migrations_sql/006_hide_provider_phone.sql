-- ============================================================
-- OfiConnect — Ocultar telefono publico de providers
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================
-- El REVOKE de columna NO alcanza: supabase da GRANT SELECT de tabla
-- al rol anon, y ese grant de tabla pisa al revoke de columna.
-- Solucion: revocar el grant de tabla anon y otorgar SELECT solo
-- de las columnas publicas seguras.
-- ============================================================

-- 1) Sacar el acceso de tabla al rol anon
REVOKE SELECT ON public.providers FROM anon;

-- 2) Re-grantear SOLO las columnas publicas (sin phone)
GRANT SELECT (
  id,
  category_id,
  description,
  experience_years,
  is_available,
  rating,
  review_count,
  jobs_completed,
  lat,
  lng,
  coverage_radius,
  verification_status,
  matriculation_status,
  photos
) ON public.providers TO anon;

-- 3) Forzar recarga del schema en PostgREST (evita cache de grants)
NOTIFY pgrst, 'reload schema';

-- Verificacion:
-- SELECT has_table_privilege('anon', 'public.providers', 'SELECT');
-- SELECT has_column_privilege('anon', 'public.providers', 'phone', 'SELECT');  -- debe dar false
-- SELECT has_column_privilege('anon', 'public.providers', 'id', 'SELECT');     -- debe dar true