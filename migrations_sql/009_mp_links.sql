-- ============================================================
-- OfiConnect — 009: Vinculacion de cuenta MercadoPago del prestador
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================
-- Modelo Split Payments / Escrow real:
--  - El prestador vincula su cuenta MP via OAuth.
--  - Guardamos sus tokens (access/refresh) aqui, con RLS SOLO
--    service-role (ningun rol normal puede leer tokens).
--  - Al liberar el trabajo, una Edge Function usa estos tokens
--    para disbursar los fondos retenidos a la cuenta del prestador.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.mp_links (
  provider_id UUID PRIMARY KEY REFERENCES public.providers(id) ON DELETE CASCADE,
  mp_user_id TEXT NOT NULL,              -- collector_id del prestador en MP
  mp_email TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_type TEXT DEFAULT 'bearer',
  expires_at TIMESTAMP WITH TIME ZONE,   -- cuando expira access_token
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.mp_links ENABLE ROW LEVEL SECURITY;

-- Los tokens son sensibles: SOLO el rol service_role (Edge Functions)
-- puede leerlos/escribirlos. Para eso revocamos las columnas de tokens
-- al rol authenticated (privilegios a nivel de columna).
REVOKE SELECT (access_token, refresh_token) ON public.mp_links FROM authenticated;

-- El prestador puede ver SU PROPIA fila (para mostrar estado en el
-- dashboard) pero sin los tokens, gracias al REVOKE de arriba.
CREATE POLICY "mp_links_select_own" ON public.mp_links
  FOR SELECT
  TO authenticated
  USING (auth.uid() = provider_id);

-- Verificar:
-- select tablename, policynames from pg_policies where tablename = 'mp_links';