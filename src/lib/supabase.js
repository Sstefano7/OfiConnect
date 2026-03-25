import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Flag to check if Supabase is properly configured
export const supabaseConfigured = !!(supabaseUrl && supabaseAnonKey);

if (!supabaseConfigured) {
  console.warn('⚠️ Credenciales de Supabase no encontradas en las variables de entorno (.env.local)');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');
