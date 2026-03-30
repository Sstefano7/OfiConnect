import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Flag to check if Supabase is properly configured
export const supabaseConfigured = !!(supabaseUrl && supabaseAnonKey);

if (!supabaseConfigured) {
  console.warn('⚠️ Credenciales de Supabase no encontradas en las variables de entorno (.env.local)');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    // Persiste la sesión en localStorage (funciona en producción bajo HTTPS)
    persistSession: true,
    storageKey: 'oficonnect-auth',
    // El flow PKCE es requerido para las nuevas API keys sb_publishable_*
    flowType: 'pkce',
    // Detecta automáticamente si hay una sesión activa en la URL (para OAuth)
    detectSessionInUrl: true,
    // Auto-refresh del token antes de que expire
    autoRefreshToken: true,
  },
});
