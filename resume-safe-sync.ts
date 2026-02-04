import { createClient } from '@supabase/supabase-js';
import { typesenseClient, batchIndexPlaces } from './typesense-client';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ✅ OPTIMIZED: Batch sizes optimized for speed while maintaining stability
const BATCH_SIZE = 500; // Fetch size from Supabase
const IMPORT_BUFFER_SIZE = 1000; // Increased from 500 to 1000 (2x speed)
const DELAY_BETWEEN_IMPORTS = 1000; // Reduced from 2000ms to 1000ms (2x speed)
const DELAY_BETWEEN_BATCHES = 500; // 0.5 seconds delay between fetches

interface SyncProgress {
  completedCountries: string[];
  completedStates: string[];
  lastOffset: { [key: string]: number };
  totalSynced: number;
  lastUpdated: string;
}

// US states for state-by-state sync
const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC'
];

// Other countries to sync
const OTHER_COUNTRIES = [
  'GB', 'AU', 'NZ', 'IE', 'CA', // English-speaking
  'MX', 'BR', 'DE', 'FR', 'ES', 'IT', 'JP', 'KR', 'IN', 'CN', // Major markets
  'AR', 'CL', 'CO', 'PE', 'VE', 'EC', // Latin America
  'NL', 'BE', 'CH', 'AT', 'PT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'GR', 'TR' // Europe
];

// ✅ NEW: Store progress in Supabase instead of file (persists across deployments)
async function loadProgress(): Promise<SyncProgress> {
  try {
    const { data, error } = await supabase
      .from('sync_progress')
      .select('*')
      .eq('sync_type', 'typesense_bulk')
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows found
      console.error('Error loading progress:', error);
    }

    if (data) {
      return data.progress as SyncProgress;
    }
  } catch (error) {
    console.error('Error loading progress from Supabase:', error);
  }

  // Return default progress
  return {
    completedCountries: [],
    completedStates: [],
    lastOffset: {},
    totalSynced: 0,
    lastUpdated: new Date().toISOString()
  };
}

// ✅ NEW: Save progress to Supabase
async function saveProgress(progress: SyncProgress) {
  try {
    progress.lastUpdated = new Date().toISOString();
    
    const { error } = await supabase
      .from('sync_progress')
      .upsert({
        sync_type: 'typesense_bulk',
        progress: progress,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'sync_type'
      });

    if (error) {
      console.error('Error saving progress to Supabase:', error);
    }
  } catch (error) {
    console.error('Error saving progress:', error);
  }
}

async function checkTypesenseCount(country?: string, state?: string): Promise<number> {
  try {
    let filterBy = '';
    if (country && state) {
      filterBy = `country:=${country} && region:=${state}`;
    } else if (country) {
      filterBy = `country:=${country}`;
    }

    const result = await typesenseClient.collections('places').documents().search({
      q: '*',
      filter_by: filterBy,
      per_page: 0
    });

    return result.found || 0;
  } catch (error: any) {
    if (error.message && error.message.includes('503')) {
      console.error('⚠️  Typesense server is overloaded (503), skipping count check');
      return -1; // Return -1 to indicate server is overloaded
    }
    console.error('Error checking Typesense count:', error);
    return 0;
  }
}

async function syncUSState(state: string, progress: SyncProgress): Promise<number> {
  console.log(`\n🇺🇸 Syncing US state: ${state}`);
  
  // Check if already synced
  if (progress.completedStates.includes(state)) {
    console.log(`   ✓ ${state} already completed, skipping`);
    return 0;
  }

  const offset = progress.lastOffset[`US-${state}`] || 0;
  let totalSynced = 0;
  let buffer: any[] = [];

  try {
    let hasMore = true;
    let currentOffset = offset;

    while (hasMore) {
      console.log(`   Fetching ${state} batch (offset: ${currentOffset})...`);

      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('*')
        .eq('country', 'US')
        .eq('region', state)
        .range(currentOffset, currentOffset + BATCH_SIZE - 1);

      if (error) {
        if (error.message.includes('timeout')) {
          console.log(`   ⚠️  Timeout at offset ${currentOffset}, saving progress and retrying...`);
          progress.lastOffset[`US-${state}`] = currentOffset;
          await saveProgress(progress);
          await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5s
          continue;
        }
        throw error;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      // Add to buffer
      buffer.push(...places);
      currentOffset += places.length;
      totalSynced += places.length;

      // ✅ OPTIMIZED: Add delay between fetches
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));

      // Import when buffer is full
      if (buffer.length >= IMPORT_BUFFER_SIZE) {
        await importToTypesense(buffer);
        console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${state})`);
        buffer = [];
        
        // Save progress
        progress.lastOffset[`US-${state}`] = currentOffset;
        // Note: totalSynced will be added at state completion, not here
        await saveProgress(progress);

        // ✅ OPTIMIZED: Add delay after import to let server recover
        await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_IMPORTS));
      }

      // Check if we got less than BATCH_SIZE (means we're done)
      if (places.length < BATCH_SIZE) {
        hasMore = false;
      }
    }

    // Import remaining buffer
    if (buffer.length > 0) {
      await importToTypesense(buffer);
      console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${state})`);
      
      // ✅ OPTIMIZED: Add delay after final import
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_IMPORTS));
    }

    // Mark state as completed
    progress.completedStates.push(state);
    delete progress.lastOffset[`US-${state}`];
    progress.totalSynced += totalSynced;
    await saveProgress(progress);

    console.log(`   ✅ ${state} complete! Synced ${totalSynced} places`);
    return totalSynced;

  } catch (error: any) {
    console.error(`   ❌ Error syncing ${state}:`, error.message);
    progress.lastOffset[`US-${state}`] = progress.lastOffset[`US-${state}`] || 0;
    await saveProgress(progress);
    
    // ✅ OPTIMIZED: If 503 error, wait longer before continuing
    if (error.message && error.message.includes('503')) {
      console.log(`   ⚠️  Server overloaded, waiting 30 seconds before continuing...`);
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
    
    return 0; // Return 0 instead of throwing to continue with other states
  }
}

async function syncCountry(country: string, progress: SyncProgress): Promise<number> {
  console.log(`\n🌍 Syncing country: ${country}`);
  
  // Check if already synced
  if (progress.completedCountries.includes(country)) {
    console.log(`   ✓ ${country} already completed, skipping`);
    return 0;
  }

  const offset = progress.lastOffset[country] || 0;
  let totalSynced = 0;
  let buffer: any[] = [];

  try {
    let hasMore = true;
    let currentOffset = offset;

    while (hasMore) {
      console.log(`   Fetching ${country} batch (offset: ${currentOffset})...`);

      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('*')
        .eq('country', country)
        .range(currentOffset, currentOffset + BATCH_SIZE - 1);

      if (error) {
        if (error.message.includes('timeout')) {
          console.log(`   ⚠️  Timeout at offset ${currentOffset}, saving progress and retrying...`);
          progress.lastOffset[country] = currentOffset;
          await saveProgress(progress);
          await new Promise(resolve => setTimeout(resolve, 5000));
          continue;
        }
        throw error;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      buffer.push(...places);
      currentOffset += places.length;
      totalSynced += places.length;

      // ✅ OPTIMIZED: Add delay between fetches
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));

      if (buffer.length >= IMPORT_BUFFER_SIZE) {
        await importToTypesense(buffer);
        console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${country})`);
        buffer = [];
        
        progress.lastOffset[country] = currentOffset;
        // Note: totalSynced will be added at country completion, not here
        await saveProgress(progress);

        // ✅ OPTIMIZED: Add delay after import
        await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_IMPORTS));
      }

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      }
    }

    if (buffer.length > 0) {
      await importToTypesense(buffer);
      console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${country})`);
      
      // ✅ OPTIMIZED: Add delay after final import
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_IMPORTS));
    }

    progress.completedCountries.push(country);
    delete progress.lastOffset[country];
    progress.totalSynced += totalSynced;
    await saveProgress(progress);

    console.log(`   ✅ ${country} complete! Synced ${totalSynced} places`);
    return totalSynced;

  } catch (error: any) {
    console.error(`   ❌ Error syncing ${country}:`, error.message);
    progress.lastOffset[country] = progress.lastOffset[country] || 0;
    await saveProgress(progress);
    
    // ✅ OPTIMIZED: If 503 error, wait longer before continuing
    if (error.message && error.message.includes('503')) {
      console.log(`   ⚠️  Server overloaded, waiting 30 seconds before continuing...`);
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
    
    return 0; // Return 0 instead of throwing to continue with other countries
  }
}

async function importToTypesense(places: any[]) {
  // Use the existing batchIndexPlaces function which has the correct schema
  await batchIndexPlaces(places);
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║     Resume-Safe Typesense Sync (OPTIMIZED)           ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  const progress = await loadProgress();
  
  console.log('📊 Current progress:');
  console.log(`   Completed countries: ${progress.completedCountries.length}`);
  console.log(`   Completed US states: ${progress.completedStates.length}/51`);
  console.log(`   Total synced so far: ${progress.totalSynced.toLocaleString()}`);
  console.log(`   Last updated: ${progress.lastUpdated}`);

  // Check current Typesense count
  const currentCount = await checkTypesenseCount();
  if (currentCount >= 0) {
    console.log(`   Current Typesense count: ${currentCount.toLocaleString()}\n`);
  } else {
    console.log(`   ⚠️  Typesense server overloaded, skipping count check\n`);
  }

  let grandTotal = 0;

  // Sync US states
  console.log('🇺🇸 Starting US state-by-state sync...');
  for (const state of US_STATES) {
    const synced = await syncUSState(state, progress);
    grandTotal += synced;
  }

  // Sync other countries
  console.log('\n🌍 Starting other countries sync...');
  for (const country of OTHER_COUNTRIES) {
    const synced = await syncCountry(country, progress);
    grandTotal += synced;
  }

  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║     Sync Complete!                                     ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  console.log(`📊 Total synced this run: ${grandTotal.toLocaleString()}`);
  console.log(`📊 Total synced overall: ${progress.totalSynced.toLocaleString()}`);
  
  const finalCount = await checkTypesenseCount();
  if (finalCount >= 0) {
    console.log(`📊 Final Typesense count: ${finalCount.toLocaleString()}`);
  } else {
    console.log(`⚠️  Typesense server still recovering, count unavailable`);
  }
}

main().catch(console.error);
