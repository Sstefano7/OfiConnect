import { supabase } from '../lib/supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

async function getSessionToken() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    throw new Error('No hay sesión activa. Iniciá sesión e intentá de nuevo.');
  }
  return session.access_token;
}

export async function getMpLink(providerId) {
  const { data, error } = await supabase
    .from('mp_links')
    .select('provider_id, mp_user_id, mp_email, expires_at, updated_at')
    .eq('provider_id', providerId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching mp_links:', error);
    return null;
  }
  return data;
}

export async function getMpOauthUrl() {
  const token = await getSessionToken();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/mp-oauth-link`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    let errMsg = 'Error al iniciar la vinculación con MercadoPago.';
    try {
      const err = await res.json();
      errMsg = err.error || errMsg;
    } catch { }
    throw new Error(errMsg);
  }

  const data = await res.json();
  return data.auth_url;
}

export async function refreshMpLink() {
  const token = await getSessionToken();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/mp-refresh-link`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    let errMsg = 'Error al renovar la vinculación con MercadoPago.';
    try {
      const err = await res.json();
      errMsg = err.error || errMsg;
    } catch { }
    throw new Error(errMsg);
  }

  return res.json();
}
