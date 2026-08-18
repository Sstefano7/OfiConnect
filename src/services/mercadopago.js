import { supabase } from '../lib/supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

const COMMISSION_RATE = 0.10;

async function authedFetch(path, body) {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    throw new Error('No hay sesión activa. Iniciá sesión e intentá de nuevo.');
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/${path}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let errMsg = 'Error al conectar con el servidor de pagos.';
    try {
      const err = await res.json();
      errMsg = err.error || errMsg;
    } catch { }
    throw new Error(errMsg);
  }

  return res.json();
}

// Crea la preferencia de Checkout Pro (billetera "Pagar con Mercado Pago")
// con el access_token del prestador. Devuelve el preferenceId para el PaymentBrick.
export async function createPaymentPreference({ bookingId }) {
  return authedFetch('create-mp-preference', { bookingId });
}

// Procesa un pago con tarjeta: envía el cardData del PaymentBrick al backend,
// que crea el pago en /v1/payments con el access_token del prestador.
export async function createCardPayment({ bookingId, cardData }) {
  return authedFetch('create-mp-payment', { bookingId, cardData });
}

// Libera los fondos retenidos al prestador cuando el cliente confirma el trabajo.
export async function releaseBookingPayment({ bookingId }) {
  return authedFetch('mp-release', { bookingId });
}

export function calcCommission(totalAmount) {
  return Math.round(totalAmount * COMMISSION_RATE);
}

export function calcProviderPayout(totalAmount) {
  return totalAmount - calcCommission(totalAmount);
}