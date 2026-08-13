-- ============================================================
-- OfiConnect - 010: Escrow real con Advanced Payments de MP
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================
-- El pago del cliente pasa a crearse como Advanced Payment
-- (modelo marketplace / split 1:1), que permite RETENER los
-- fondos (money_release_date futura) y liberarlos al prestador
-- cuando el cliente confirma el trabajo.
-- Guardamos el id del advanced payment para la liberacion.
-- ============================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS mp_advanced_payment_id TEXT;

-- Liberacion: registramos fecha de liberacion del escrow
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS released_at TIMESTAMP WITH TIME ZONE;
