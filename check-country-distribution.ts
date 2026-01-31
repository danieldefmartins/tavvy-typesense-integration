/**
 * Check Place Distribution by Country
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function checkDistribution() {
  console.log('Checking place distribution by country...\n');
  
  // Get count by country
  const { data, error } = await supabase
    .from('places')
    .select('country')
    .limit(1);
  
  if (error) {
    console.error('Error:', error);
    return;
  }
  
  // Get total count
  const { count: totalCount, error: countError } = await supabase
    .from('places')
    .select('*', { count: 'exact', head: true });
  
  if (countError) {
    console.error('Error getting total count:', countError);
  } else {
    console.log(`Total places in database: ${totalCount?.toLocaleString()}\n`);
  }
  
  // Get count for specific countries
  const countries = ['US', 'GB', 'AU', 'CA', 'MX', 'BR', 'DE', 'FR', 'ES', 'IT'];
  
  for (const country of countries) {
    const { count, error } = await supabase
      .from('places')
      .select('*', { count: 'exact', head: true })
      .eq('country', country);
    
    if (error) {
      console.error(`Error for ${country}:`, error);
    } else {
      console.log(`${country}: ${count?.toLocaleString()} places`);
    }
  }
}

checkDistribution()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Failed:', err);
    process.exit(1);
  });
