import { createClient } from '@supabase/supabase-js';
import { batchIndexPlaces } from './typesense-client';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
];

async function syncStateToTypesense(state: string) {
  console.log(`\n🏛️ Starting sync for ${state}...`);
  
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
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(`Error fetching places for ${state}:`, error);
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      // Index this batch to Typesense
      await batchIndexPlaces(places);
      
      totalSynced += places.length;
      console.log(`✓ ${state}: Synced ${totalSynced} places total`);

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        offset += BATCH_SIZE;
        // Small delay to avoid overwhelming Supabase
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error(`Error syncing ${state}:`, error);
      // Wait a bit longer on error
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  console.log(`✅ ${state} complete! Total: ${totalSynced} places`);
  return totalSynced;
}

async function syncAllStates() {
  console.log('🇺🇸 Starting USA state-by-state sync...');
  console.log(`📊 Total states to sync: ${US_STATES.length}`);
  
  let grandTotal = 0;
  
  for (const state of US_STATES) {
    const stateTotal = await syncStateToTypesense(state);
    grandTotal += stateTotal;
    console.log(`\n📈 Progress: ${grandTotal} places synced across all states so far\n`);
  }
  
  console.log(`\n🎉 USA SYNC COMPLETE!`);
  console.log(`📊 Total places synced: ${grandTotal}`);
}

// Get state from command line argument
const targetState = process.argv[2];

if (targetState) {
  // Sync single state
  if (US_STATES.includes(targetState.toUpperCase())) {
    syncStateToTypesense(targetState.toUpperCase())
      .then(() => process.exit(0))
      .catch(err => {
        console.error('Sync failed:', err);
        process.exit(1);
      });
  } else {
    console.error(`Invalid state: ${targetState}`);
    console.log(`Valid states: ${US_STATES.join(', ')}`);
    process.exit(1);
  }
} else {
  // Sync all states sequentially
  syncAllStates()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Sync failed:', err);
      process.exit(1);
    });
}
