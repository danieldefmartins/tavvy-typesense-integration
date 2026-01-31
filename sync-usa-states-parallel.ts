/**
 * USA State-by-State Parallel Sync
 * Syncs all US states in parallel, with special handling for large states
 */

import { createClient } from '@supabase/supabase-js';
import { batchIndexPlaces } from './typesense-client';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const ALL_US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
];

// Large states that need special handling
const LARGE_STATES = ['CA', 'TX', 'FL', 'NY'];

// Small/medium states we can process in parallel
const REGULAR_STATES = ALL_US_STATES.filter(s => !LARGE_STATES.includes(s));

const BATCH_SIZE = 1000;
const MAX_PARALLEL_STATES = 10;

async function syncState(state: string): Promise<number> {
  console.log(`[${state}] Starting sync...`);
  
  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('*')
        .eq('country', 'US')
        .eq('region', state)
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(`[${state}] Error:`, error);
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      await batchIndexPlaces(places);
      
      totalSynced += places.length;
      
      if (totalSynced % 10000 === 0 || places.length < BATCH_SIZE) {
        console.log(`[${state}] Synced ${totalSynced.toLocaleString()} places`);
      }

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        offset += BATCH_SIZE;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } catch (error) {
      console.error(`[${state}] Error:`, error);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }

  console.log(`[${state}] ✅ Complete! Total: ${totalSynced.toLocaleString()} places`);
  return totalSynced;
}

async function syncLargeStateByLocality(state: string): Promise<number> {
  console.log(`[${state}] Starting large state sync (by locality)...`);
  
  // Get all unique localities in this state
  const { data: localities, error } = await supabase
    .from('fsq_places_raw')
    .select('locality')
    .eq('country', 'US')
    .eq('region', state)
    .not('locality', 'is', null);
  
  if (error) {
    console.error(`[${state}] Error getting localities:`, error);
    return 0;
  }
  
  const uniqueLocalities = [...new Set(localities?.map(l => l.locality) || [])];
  console.log(`[${state}] Found ${uniqueLocalities.length} localities`);
  
  let totalSynced = 0;
  
  // Process each locality
  for (const locality of uniqueLocalities) {
    let offset = 0;
    let hasMore = true;
    
    while (hasMore) {
      try {
        const { data: places, error } = await supabase
          .from('fsq_places_raw')
          .select('*')
          .eq('country', 'US')
          .eq('region', state)
          .eq('locality', locality)
          .range(offset, offset + BATCH_SIZE - 1);

        if (error || !places || places.length === 0) {
          hasMore = false;
          break;
        }

        await batchIndexPlaces(places);
        totalSynced += places.length;

        if (places.length < BATCH_SIZE) {
          hasMore = false;
        } else {
          offset += BATCH_SIZE;
        }
      } catch (error) {
        console.error(`[${state}/${locality}] Error:`, error);
        await new Promise(resolve => setTimeout(resolve, 3000));
        break;
      }
    }
  }
  
  console.log(`[${state}] ✅ Complete! Total: ${totalSynced.toLocaleString()} places`);
  return totalSynced;
}

async function syncUSAParallel(): Promise<void> {
  console.log('\n🇺🇸 Starting USA State-by-State Parallel Sync');
  console.log(`📊 Regular states: ${REGULAR_STATES.length}`);
  console.log(`📊 Large states (special handling): ${LARGE_STATES.length}\n`);

  const results: { state: string; count: number }[] = [];
  
  // Process regular states in parallel chunks
  console.log('🚀 Syncing regular states in parallel...\n');
  for (let i = 0; i < REGULAR_STATES.length; i += MAX_PARALLEL_STATES) {
    const chunk = REGULAR_STATES.slice(i, i + MAX_PARALLEL_STATES);
    console.log(`📦 Processing batch: ${chunk.join(', ')}\n`);
    
    const promises = chunk.map(state => 
      syncState(state)
        .then(count => ({ state, count }))
        .catch(error => {
          console.error(`[${state}] Failed:`, error);
          return { state, count: 0 };
        })
    );
    
    const batchResults = await Promise.all(promises);
    results.push(...batchResults);
    
    console.log(`\n✅ Batch complete!`);
    batchResults.forEach(({ state, count }) => {
      console.log(`   ${state}: ${count.toLocaleString()} places`);
    });
    console.log('');
  }

  // Process large states sequentially (by locality)
  console.log('\n🏙️ Syncing large states (by locality)...\n');
  for (const state of LARGE_STATES) {
    const count = await syncLargeStateByLocality(state);
    results.push({ state, count });
  }

  // Summary
  console.log(`\n${'='.repeat(60)}`);
  console.log('🎉 USA SYNC COMPLETE!');
  console.log(`${'='.repeat(60)}\n`);
  
  const totalPlaces = results.reduce((sum, r) => sum + r.count, 0);
  console.log(`📊 Summary:`);
  console.log(`   Total states: ${results.length}`);
  console.log(`   Total places synced: ${totalPlaces.toLocaleString()}`);
  
  // Top 10 states by count
  const top10 = results.sort((a, b) => b.count - a.count).slice(0, 10);
  console.log(`\n🏆 Top 10 states by place count:`);
  top10.forEach(({ state, count }, i) => {
    console.log(`   ${i + 1}. ${state}: ${count.toLocaleString()}`);
  });
  
  console.log(`\n✅ USA sync complete!\n`);
}

if (require.main === module) {
  const startTime = Date.now();
  
  syncUSAParallel()
    .then(() => {
      const duration = Math.round((Date.now() - startTime) / 1000 / 60);
      console.log(`⏱️  Total time: ${duration} minutes`);
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Sync failed:', error);
      process.exit(1);
    });
}

export { syncState, syncLargeStateByLocality, syncUSAParallel };
