import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { providers as mockProviders } from './src/data/mockData.js';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
);

async function seed() {
  console.log('Iniciando migración de prestadores mock a Supabase...');
  
  for (let i = 0; i < mockProviders.length; i++) {
    const p = mockProviders[i];
    const email = `provider${String(p.id).replace('p', '')}@oficonnect.com`;
    
    console.log(`Registrando: ${p.full_name} (${email})...`);
    
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password: 'password123',
        options: {
          data: {
            full_name: p.full_name,
            user_type: 'provider'
          }
        }
      });

      if (authError) {
        console.error(`Error registrando a ${p.full_name}:`, authError.message);
        continue;
      }

      if (!authData?.user?.id) {
        console.error(`No se devolvió ID para ${p.full_name}`);
        continue;
      }

      const userId = authData.user.id;
      console.log(`Usuario creado ID: ${userId}, actualizando perfil y prestador...`);

      // Actualizar profile (avatar)
      await supabase.from('profiles').update({
        avatar_url: p.avatar_url
      }).eq('id', userId);

      // Actualizar provider info
      const { error: provError } = await supabase.from('providers').update({
        category_id: p.category_id || 1,
        description: p.description || '',
        experience_years: p.experience_years || 0,
        rating: parseFloat(p.rating || 0),
        review_count: p.review_count || 0,
        is_available: p.is_available !== false,
        lat: p.location?.lat || 0, // Fallback if location object is named different
        lng: p.location?.lng || 0,
        phone: '+5491112345678',
        photos: p.photos || []
      }).eq('id', userId);

      if (provError) {
        console.error(`Error actualizando provider ${p.full_name}:`, provError.message);
      } else {
        console.log(`✅ ${p.full_name} migrado exitosamente.`);
      }
      
      // Sign out para crear la siguiente cuenta
      await supabase.auth.signOut();
    } catch(err) {
      console.error(`Excepción procesando a ${p.full_name}: `, err);
    }
  }
  
  console.log('Migración completada.');
}

seed();
