import { supabase } from '../lib/supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

const COMMISSION_RATE = 0.10;

export async function createPaymentPreference({ bookingId }) {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    throw new Error('No hay sesión activa. Iniciá sesión e intentá de nuevo.');
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/create-mp-preference`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookingId }),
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

export function calcCommission(totalAmount) {
  return Math.round(totalAmount * COMMISSION_RATE);
}

export function calcProviderPayout(totalAmount) {
  return totalAmount - calcCommission(totalAmount);
}
