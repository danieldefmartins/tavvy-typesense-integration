/**
 * Verify fsq_places_raw table
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function verify() {
  console.log('Verifying fsq_places_raw table...\n');
  
  // Get total count
  const { count: totalCount, error: countError } = await supabase
    .from('fsq_places_raw')
    .select('*', { count: 'exact', head: true });
  
  if (countError) {
    console.error('Error getting total count:', countError);
    return;
  }
  
  console.log(`Total places in fsq_places_raw: ${totalCount?.toLocaleString()}\n`);
  
  // Get sample record to see structure
  const { data: sample, error: sampleError } = await supabase
    .from('fsq_places_raw')
    .select('*')
    .limit(1);
  
  if (sampleError) {
    console.error('Error getting sample:', sampleError);
  } else if (sample && sample.length > 0) {
    console.log('Sample record structure:');
    console.log(JSON.stringify(sample[0], null, 2));
  }
  
  // Get count for US
  const { count: usCount, error: usError } = await supabase
    .from('fsq_places_raw')
    .select('*', { count: 'exact', head: true })
    .eq('country', 'US');
  
  if (usError) {
    console.error('Error for US:', usError);
  } else {
    console.log(`\nUS places: ${usCount?.toLocaleString()}`);
  }
}

verify()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Failed:', err);
    process.exit(1);
  });
