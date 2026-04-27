import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkSchema() {
  const { data: bData, error: bError } = await supabase.from('bookings').select('*').limit(1);
  console.log('Bookings columns:', bData && bData.length ? Object.keys(bData[0]) : 'no data');
  
  const { data: cData, error: cError } = await supabase.from('conversations').select('*').limit(1);
  console.log('Conversations columns:', cData && cData.length ? Object.keys(cData[0]) : 'no data');
}

checkSchema();
