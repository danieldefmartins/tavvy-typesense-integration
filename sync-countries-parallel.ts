/**
 * Parallel Country Sync Script
 * Syncs multiple countries to Typesense simultaneously
 * Optimized for high-compute Supabase instances
 */

import { createClient } from '@supabase/supabase-js';
import { batchIndexPlaces } from './typesense-client';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// All countries to sync (prioritized list)
// NOTE: US is excluded - handled separately by sync-usa-states-parallel.ts
const ALL_COUNTRIES = [
  // Tier 1: English-speaking (excluding US)
  'GB', 'AU', 'NZ', 'IE', 'CA',
  // Tier 2: Major markets
  'MX', 'DE', 'FR', 'ES', 'IT', 'JP', 'KR', 'IN', 'CN',
  // Tier 3: Latin America
  'AR', 'CL', 'CO', 'PE', 'VE', 'EC',
  // Tier 4: Europe
  'NL', 'BE', 'CH', 'AT', 'PT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'GR', 'TR'
];

const BATCH_SIZE = 1000;
const MAX_PARALLEL_COUNTRIES = 10; // Process 10 countries at once

async function syncCountry(country: string): Promise<number> {
  console.log(`[${country}] Starting sync...`);
  
  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('*')
        .eq('country', country)
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(`[${country}] Error fetching places:`, error);
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      // Index this batch to Typesense
      await batchIndexPlaces(places);
      
      totalSynced += places.length;
      console.log(`[${country}] Synced ${totalSynced} places`);

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        offset += BATCH_SIZE;
        // Small delay to avoid overwhelming the system
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error(`[${country}] Error syncing:`, error);
      // Wait longer on error
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }

  console.log(`[${country}] ✅ Complete! Total: ${totalSynced} places`);
  return totalSynced;
}

async function syncCountriesInParallel(countries: string[]): Promise<void> {
  console.log(`\n🚀 Starting parallel sync for ${countries.length} countries`);
  console.log(`📊 Processing ${MAX_PARALLEL_COUNTRIES} countries at a time\n`);

  const results: { country: string; count: number }[] = [];
  
  // Process countries in chunks
  for (let i = 0; i < countries.length; i += MAX_PARALLEL_COUNTRIES) {
    const chunk = countries.slice(i, i + MAX_PARALLEL_COUNTRIES);
    console.log(`\n📦 Processing batch: ${chunk.join(', ')}\n`);
    
    // Sync all countries in this chunk in parallel
    const promises = chunk.map(country => 
      syncCountry(country)
        .then(count => ({ country, count }))
        .catch(error => {
          console.error(`[${country}] Failed:`, error);
          return { country, count: 0 };
        })
    );
    
    const batchResults = await Promise.all(promises);
    results.push(...batchResults);
    
    console.log(`\n✅ Batch complete!`);
    batchResults.forEach(({ country, count }) => {
      console.log(`   ${country}: ${count.toLocaleString()} places`);
    });
  }

  // Final summary
  console.log(`\n${'='.repeat(50)}`);
  console.log('🎉 ALL COUNTRIES SYNCED!');
  console.log(`${'='.repeat(50)}\n`);
  
  const totalPlaces = results.reduce((sum, r) => sum + r.count, 0);
  console.log(`📊 Summary:`);
  console.log(`   Total countries: ${results.length}`);
  console.log(`   Total places synced: ${totalPlaces.toLocaleString()}`);
  console.log(`\n✅ Sync complete!\n`);
}

// Run the script
if (require.main === module) {
  const startTime = Date.now();
  
  syncCountriesInParallel(ALL_COUNTRIES)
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

export { syncCountry, syncCountriesInParallel };
