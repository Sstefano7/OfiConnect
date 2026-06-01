-- ============================================================
-- OfiConnect — Trust, Reputation & Verification Schema
-- Ejecutar en el Editor SQL de Supabase DESPUÉS de los schemas anteriores
-- ============================================================

-- ── 1. Tabla: calificaciones de prestadores hacia clientes ────────────
CREATE TABLE IF NOT EXISTS public.client_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE NOT NULL,
  provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE NOT NULL,
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
  tags TEXT[] DEFAULT '{}',
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(booking_id, provider_id)  -- 1 calificación por reserva por prestador
);

-- ── 2. Columnas de reputación de cliente en profiles ─────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS client_rating DECIMAL(3,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS client_review_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dispute_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_level TEXT DEFAULT 'normal'
    CHECK (risk_level IN ('normal', 'caution', 'high_risk'));

-- ── 3. Columnas de verificación de identidad en providers ─────────────
ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS id_front_url TEXT,           -- Foto DNI frente
  ADD COLUMN IF NOT EXISTS selfie_url TEXT,             -- Selfie sosteniendo DNI
  ADD COLUMN IF NOT EXISTS cert_url TEXT,               -- Certificado/matrícula profesional
  ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'unverified'
    CHECK (verification_status IN (
      'unverified',            -- Sin documentos
      'pending_verification',  -- Documentos enviados, esperando revisión
      'verified',              -- Identidad confirmada
      'rejected'               -- Documentos rechazados
    )),
  ADD COLUMN IF NOT EXISTS matriculation_status TEXT DEFAULT 'none'
    CHECK (matriculation_status IN (
      'none',                    -- Sin certificado
      'pending_matriculation',   -- Certificado enviado, esperando revisión
      'matriculated',            -- Certificado aprobado
      'rejected_cert'            -- Certificado rechazado
    )),
  ADD COLUMN IF NOT EXISTS verification_note TEXT;       -- Nota del admin al rechazar

-- ── 4. Vincular reseñas existentes con la reserva ────────────────────
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL;

-- Prevenir duplicados: 1 reseña por (booking, cliente)
-- PostgreSQL no soporta IF NOT EXISTS en ADD CONSTRAINT, usamos DO block:
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_booking_client_unique'
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_booking_client_unique UNIQUE (booking_id, client_id);
  END IF;
END;
$$;

-- ── 5. RLS para client_reviews ────────────────────────────────────────
ALTER TABLE public.client_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_reviews_select_all"
  ON public.client_reviews FOR SELECT USING (true);

CREATE POLICY "client_reviews_insert_provider"
  ON public.client_reviews FOR INSERT
  WITH CHECK (auth.uid() = provider_id);

-- ── 6. Trigger: recalcular risk_level del cliente automáticamente ─────
CREATE OR REPLACE FUNCTION public.recalculate_client_risk()
RETURNS TRIGGER AS $$
DECLARE
  avg_rating DECIMAL;
  review_count INTEGER;
  d_count INTEGER;
BEGIN
  -- Calcular promedio y cantidad de reseñas del cliente
  SELECT AVG(rating)::DECIMAL(3,2), COUNT(*)
  INTO avg_rating, review_count
  FROM public.client_reviews
  WHERE client_id = NEW.client_id;

  -- Obtener cantidad de disputas del cliente
  SELECT COUNT(*) INTO d_count
  FROM public.bookings
  WHERE client_id = NEW.client_id
    AND status = 'disputed';

  UPDATE public.profiles SET
    client_rating = avg_rating,
    client_review_count = review_count,
    dispute_count = d_count,
    risk_level = CASE
      WHEN avg_rating IS NULL THEN 'normal'
      WHEN avg_rating < 3.0 OR d_count > 2 THEN 'high_risk'
      WHEN avg_rating < 4.0 OR d_count > 0 THEN 'caution'
      ELSE 'normal'
    END
  WHERE id = NEW.client_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS after_client_review ON public.client_reviews;
CREATE TRIGGER after_client_review
  AFTER INSERT ON public.client_reviews
  FOR EACH ROW EXECUTE PROCEDURE public.recalculate_client_risk();

-- ── 7. Trigger: recalcular dispute_count cuando cambia estado ─────────
CREATE OR REPLACE FUNCTION public.update_client_dispute_count()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'disputed' AND OLD.status != 'disputed' THEN
    UPDATE public.profiles SET
      dispute_count = COALESCE(dispute_count, 0) + 1,
      risk_level = CASE
        WHEN COALESCE(dispute_count, 0) + 1 > 2 THEN 'high_risk'
        WHEN COALESCE(dispute_count, 0) + 1 > 0 THEN 'caution'
        ELSE 'normal'
      END
    WHERE id = NEW.client_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS after_booking_disputed ON public.bookings;
CREATE TRIGGER after_booking_disputed
  AFTER UPDATE ON public.bookings
  FOR EACH ROW EXECUTE PROCEDURE public.update_client_dispute_count();

-- ── 8. Trigger: auto-liberar cuando cliente confirma ──────────────────
CREATE OR REPLACE FUNCTION public.auto_release_on_client_confirm()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed_by_client' THEN
    NEW.status := 'released';
    NEW.completed_at := now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS after_client_confirm ON public.bookings;
CREATE TRIGGER after_client_confirm
  BEFORE UPDATE OF status ON public.bookings
  FOR EACH ROW
  WHEN (NEW.status = 'completed_by_client')
  EXECUTE PROCEDURE public.auto_release_on_client_confirm();

-- ── 9. Trigger: incrementar jobs_completed al liberar pago ────────────
CREATE OR REPLACE FUNCTION public.increment_jobs_completed()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'released' AND (OLD.status IS DISTINCT FROM 'released') THEN
    UPDATE public.providers SET
      jobs_completed = COALESCE(jobs_completed, 0) + 1
    WHERE id = NEW.provider_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS after_booking_released ON public.bookings;
CREATE TRIGGER after_booking_released
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW
  WHEN (NEW.status = 'released')
  EXECUTE PROCEDURE public.increment_jobs_completed();

-- ── 10. Trigger: recalcular rating del prestador al recibir reseña ────
CREATE OR REPLACE FUNCTION public.recalculate_provider_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.providers SET
    rating = (SELECT AVG(rating)::DECIMAL(3,2) FROM public.reviews WHERE provider_id = NEW.provider_id),
    review_count = (SELECT COUNT(*) FROM public.reviews WHERE provider_id = NEW.provider_id)
  WHERE id = NEW.provider_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS after_provider_review ON public.reviews;
CREATE TRIGGER after_provider_review
  AFTER INSERT OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE PROCEDURE public.recalculate_provider_rating();

-- ── 11. Habilitar Realtime en client_reviews ──────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE public.client_reviews;
