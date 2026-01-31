import { createClient } from '@supabase/supabase-js';
import { batchIndexPlaces } from './typesense-client';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function getLocalitiesForState(state: string): Promise<string[]> {
  console.log(`🔍 Finding all localities in ${state}...`);
  
  const { data, error } = await supabase
    .from('places')
    .select('locality')
    .eq('country', 'US')
    .eq('region', state)
    .not('locality', 'is', null);

  if (error) {
    console.error(`Error fetching localities for ${state}:`, error);
    return [];
  }

  // Get unique localities
  const localities = [...new Set(data.map(p => p.locality))].filter(Boolean) as string[];
  console.log(`✓ Found ${localities.length} unique localities in ${state}`);
  
  return localities;
}

async function syncLocalityToTypesense(state: string, locality: string) {
  const BATCH_SIZE = 1000;
  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const { data: places, error } = await supabase
        .from('places')
        .select('*')
        .eq('country', 'US')
        .eq('region', state)
        .eq('locality', locality)
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(`Error fetching places for ${state} - ${locality}:`, error);
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      // Index this batch to Typesense
      await batchIndexPlaces(places);
      
      totalSynced += places.length;

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        offset += BATCH_SIZE;
        // Small delay to avoid overwhelming Supabase
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error(`Error syncing ${state} - ${locality}:`, error);
      // Wait longer on error
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }

  return totalSynced;
}

async function syncLargeStateByLocality(state: string) {
  console.log(`\n🏛️ Starting locality-based sync for ${state}...`);
  
  // Get all localities in this state
  const localities = await getLocalitiesForState(state);
  
  if (localities.length === 0) {
    console.log(`⚠️  No localities found for ${state}`);
    return 0;
  }

  console.log(`📊 Will sync ${localities.length} localities`);
  console.log(`⏱️  Estimated time: ${Math.ceil(localities.length / 10)} minutes\n`);

  let grandTotal = 0;
  let completedLocalities = 0;

  for (const locality of localities) {
    const localityTotal = await syncLocalityToTypesense(state, locality);
    grandTotal += localityTotal;
    completedLocalities++;

    if (localityTotal > 0) {
      console.log(`✓ ${state} - ${locality}: ${localityTotal} places`);
    }

    // Progress update every 10 localities
    if (completedLocalities % 10 === 0) {
      const progress = ((completedLocalities / localities.length) * 100).toFixed(1);
      console.log(`\n📈 ${state} Progress: ${completedLocalities}/${localities.length} localities (${progress}%) - ${grandTotal} places total\n`);
    }
  }

  console.log(`\n✅ ${state} COMPLETE!`);
  console.log(`📊 Total: ${grandTotal} places across ${localities.length} localities\n`);
  
  return grandTotal;
}

// Get state from command line
const targetState = process.argv[2];

if (!targetState) {
  console.error('Usage: npx tsx sync-large-state-by-locality.ts <STATE>');
  console.error('Example: npx tsx sync-large-state-by-locality.ts CA');
  process.exit(1);
}

const state = targetState.toUpperCase();

syncLargeStateByLocality(state)
  .then((total) => {
    console.log(`🎉 ${state} sync complete! Total: ${total} places`);
    process.exit(0);
  })
  .catch(err => {
    console.error('Sync failed:', err);
    process.exit(1);
  });
