// src/services/mercadopago.js
// Servicio para interactuar con MercadoPago vía Supabase Edge Function.
// El Access Token privado NUNCA llega al cliente — vive en el servidor como secreto.

import { supabase } from '../lib/supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/**
 * Crea una preferencia de pago llamando a la Edge Function de Supabase.
 * El servidor verifica la sesión, la reserva y llama a MercadoPago con el token privado.
 *
 * @param {Object} params
 * @param {string} params.bookingId - ID de la reserva en Supabase
 * @returns {Promise<{init_point: string, id: string}>}
 */
export async function createPaymentPreference({ bookingId }) {
  // Obtener el JWT del usuario para autenticar la Edge Function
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
    } catch { /* ignorar error de parseo */ }
    throw new Error(errMsg);
  }

  return res.json(); // { id, init_point, sandbox_init_point }
}

/**
 * Consulta el estado de un pago por su ID.
 * NOTA: Esta llamada sigue siendo frontend-only porque solo usa el Public Key.
 * Para mayor seguridad, también se puede mover a una Edge Function.
 */
export async function getPaymentStatus(paymentId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('No hay sesión activa');

  const res = await fetch(`${SUPABASE_URL}/functions/v1/get-payment-status`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paymentId }),
  });

  if (!res.ok) throw new Error('Error consultando estado del pago');
  return res.json();
}

/** Calcula la señal (30% del monto total, mínimo $500 ARS) */
export function calcDeposit(totalAmount) {
  const raw = totalAmount * 0.3;
  return Math.max(Math.round(raw), 500);
}
