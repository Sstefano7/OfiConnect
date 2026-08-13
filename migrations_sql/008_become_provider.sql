-- ============================================================
-- OfiConnect — 008: Conversión Cliente → Prestador
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================

-- Permite que un usuario autenticado inserte SU PROPIA fila en providers
-- (necesario para el flujo "Conviértete en prestador").
-- DROP IF EXISTS hace el script re-ejecutable sin errores.
DROP POLICY IF EXISTS "Usuarios pueden registrarse como prestador" ON public.providers;

CREATE POLICY "Usuarios pueden registrarse como prestador"
  ON public.providers FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Verificar:
-- select policyname, cmd from pg_policies where tablename = 'providers';
