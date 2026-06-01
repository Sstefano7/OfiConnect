-- ============================================================
-- OfiConnect — Payments & Bookings Schema
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================

-- ── 1. Reservas (bookings) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE NOT NULL,
  description TEXT NOT NULL,
  scheduled_date DATE,
  agreed_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  deposit_amount DECIMAL(12,2) NOT NULL DEFAULT 0,  -- 30% del agreed_amount
  scheduled_time TIME,
  location_address TEXT,
  status TEXT DEFAULT 'pending_payment' CHECK (
    status IN (
      'pending_payment',      -- Esperando pago de señal
      'paid_escrow',          -- Señal pagada, dinero retenido
      'in_progress',          -- Proveedor en camino / trabajando
      'completed_by_provider',-- Proveedor marcó como terminado
      'completed_by_client',  -- Cliente confirmó finalización
      'released',             -- Pago liberado al proveedor
      'cancelled',            -- Cancelado
      'disputed'              -- En disputa
    )
  ),
  deposit_amount DECIMAL(12,2) DEFAULT 0,  -- Ya no se usa (histórico). Ahora es 100% escrow.
  commission_amount DECIMAL(12,2) DEFAULT 0, -- 10% comisión de OfiConnect
  mp_preference_id TEXT,      -- ID de la preferencia de MercadoPago
  mp_payment_id TEXT,         -- ID del pago aprobado
  mp_payment_status TEXT,     -- approved / pending / rejected
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- ── 2. Agregar columnas de GPS en tiempo real a providers ──
ALTER TABLE public.providers 
  ADD COLUMN IF NOT EXISTS realtime_lat DECIMAL(9,6),
  ADD COLUMN IF NOT EXISTS realtime_lng DECIMAL(9,6),
  ADD COLUMN IF NOT EXISTS is_sharing_location BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMP WITH TIME ZONE;

-- ── 3. RLS para bookings ──────────────────────────────────
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- El cliente puede ver y crear sus propias reservas
CREATE POLICY "Clientes pueden ver sus reservas"
  ON public.bookings FOR SELECT
  USING (auth.uid() = client_id OR auth.uid() = provider_id);

CREATE POLICY "Clientes pueden crear reservas"
  ON public.bookings FOR INSERT
  WITH CHECK (auth.uid() = client_id);

CREATE POLICY "Proveedores pueden crear reservas"
  ON public.bookings FOR INSERT
  WITH CHECK (auth.uid() = provider_id);

CREATE POLICY "Partes pueden actualizar reservas"
  ON public.bookings FOR UPDATE
  USING (auth.uid() = client_id OR auth.uid() = provider_id);

-- ── 4. Trigger para updated_at automático ─────────────────
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at();

-- ── 5. Habilitar Realtime en las tablas clave ─────────────
-- En el dashboard de Supabase, ir a Database > Replication y
-- agregar las tablas: bookings, providers, messages
-- O ejecutar:
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.providers;
