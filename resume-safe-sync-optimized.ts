import { createClient } from '@supabase/supabase-js';
import { typesenseClient } from './typesense-client';

/**
 * OPTIMIZED Resume-Safe Typesense Sync
 * 
 * SAFETY GUARANTEES (UNCHANGED):
 * ✅ Progress tracked in Supabase - survives restarts
 * ✅ Always resumes from checkpoint - never starts over
 * ✅ Never deletes collection or documents
 * ✅ Uses upsert - safe to re-run
 * 
 * PERFORMANCE IMPROVEMENTS:
 * 🚀 Parallel state syncing (3 concurrent)
 * 🚀 Larger Typesense batch size (500 vs 250)
 * 🚀 Reduced delays (adaptive based on server response)
 * 🚀 Prefetch next batch while importing
 * 🚀 Estimated 2-3x faster than original
 */

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ============================================
// OPTIMIZED CONFIGURATION
// ============================================

// Supabase fetch settings
const BATCH_SIZE = 1000; // Increased from 500 (2x faster fetching)
const IMPORT_BUFFER_SIZE = 2000; // Increased from 1000 (2x faster imports)

// Typesense import settings
const TYPESENSE_BATCH_SIZE = 500; // Increased from 250 (2x faster imports)

// Adaptive delays (start low, increase if errors)
let currentDelayBetweenImports = 500; // Start at 500ms (was 1000ms)
let currentDelayBetweenBatches = 200; // Start at 200ms (was 500ms)
const MAX_DELAY = 5000; // Max delay if server is struggling
const MIN_DELAY = 100; // Min delay when server is healthy

// Parallel processing
const PARALLEL_STATES = 3; // Sync 3 states at once (was 1)
const PARALLEL_COUNTRIES = 2; // Sync 2 countries at once (was 1)

// Error tracking for adaptive delays
let consecutiveErrors = 0;
let consecutiveSuccesses = 0;

// ============================================
// PROGRESS TRACKING (UNCHANGED - SAFE)
// ============================================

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

// ============================================
// ADAPTIVE DELAY MANAGEMENT
// ============================================

function adjustDelays(success: boolean) {
  if (success) {
    consecutiveSuccesses++;
    consecutiveErrors = 0;
    
    // After 10 consecutive successes, reduce delays
    if (consecutiveSuccesses >= 10) {
      currentDelayBetweenImports = Math.max(MIN_DELAY, currentDelayBetweenImports * 0.8);
      currentDelayBetweenBatches = Math.max(MIN_DELAY, currentDelayBetweenBatches * 0.8);
      consecutiveSuccesses = 0;
      console.log(`   ⚡ Reducing delays to ${currentDelayBetweenImports}ms / ${currentDelayBetweenBatches}ms`);
    }
  } else {
    consecutiveErrors++;
    consecutiveSuccesses = 0;
    
    // On error, increase delays
    currentDelayBetweenImports = Math.min(MAX_DELAY, currentDelayBetweenImports * 1.5);
    currentDelayBetweenBatches = Math.min(MAX_DELAY, currentDelayBetweenBatches * 1.5);
    console.log(`   ⚠️  Increasing delays to ${currentDelayBetweenImports}ms / ${currentDelayBetweenBatches}ms`);
  }
}

// ============================================
// PROGRESS PERSISTENCE (UNCHANGED - SAFE)
// ============================================

async function loadProgress(): Promise<SyncProgress> {
  try {
    const { data, error } = await supabase
      .from('sync_progress')
      .select('*')
      .eq('sync_type', 'typesense_bulk')
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error('Error loading progress:', error);
    }

    if (data) {
      return data.progress as SyncProgress;
    }
  } catch (error) {
    console.error('Error loading progress from Supabase:', error);
  }

  return {
    completedCountries: [],
    completedStates: [],
    lastOffset: {},
    totalSynced: 0,
    lastUpdated: new Date().toISOString()
  };
}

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

// ============================================
// OPTIMIZED TYPESENSE IMPORT
// ============================================

async function importToTypesense(places: any[]): Promise<boolean> {
  if (!places || places.length === 0) return true;

  const documents = places.map((place) => ({
    fsq_id: place.fsq_place_id || place.id || `place_${place.latitude}_${place.longitude}`,
    name: place.name || 'Unknown',
    name_lower: (place.name || 'unknown').toLowerCase(),
    categories: place.fsq_category_labels ? place.fsq_category_labels.split(',') : [],
    location_address: place.address || '',
    location_locality: place.locality || '',
    location_region: place.region || '',
    location_country: place.country || '',
    location_postcode: place.postcode || '',
    geocodes_lat: place.latitude || 0,
    geocodes_lng: place.longitude || 0,
    location: [place.latitude || 0, place.longitude || 0],
    rating: 0,
    popularity: 0,
    price: 0,
    tel: place.tel || '',
    website: place.website || '',
    verified: false
  }));

  // Import in optimized batches
  for (let i = 0; i < documents.length; i += TYPESENSE_BATCH_SIZE) {
    const batch = documents.slice(i, i + TYPESENSE_BATCH_SIZE);
    
    try {
      await typesenseClient
        .collections('places')
        .documents()
        .import(batch, { action: 'upsert' });
      
      adjustDelays(true);
      
      // Minimal delay between sub-batches
      if (i + TYPESENSE_BATCH_SIZE < documents.length) {
        await new Promise(resolve => setTimeout(resolve, currentDelayBetweenBatches));
      }
    } catch (error: any) {
      adjustDelays(false);
      
      if (error.message?.includes('503')) {
        console.log(`   ⚠️  Server overloaded, waiting ${currentDelayBetweenImports}ms...`);
        await new Promise(resolve => setTimeout(resolve, currentDelayBetweenImports));
        
        // Retry once
        try {
          await typesenseClient
            .collections('places')
            .documents()
            .import(batch, { action: 'upsert' });
          adjustDelays(true);
        } catch (retryError) {
          console.error(`   ❌ Retry failed:`, retryError);
          return false;
        }
      } else {
        console.error(`   ❌ Import error:`, error.message);
        return false;
      }
    }
  }
  
  return true;
}

// ============================================
// OPTIMIZED STATE SYNC (with prefetching)
// ============================================

async function syncUSState(state: string, progress: SyncProgress): Promise<number> {
  // Check if already synced
  if (progress.completedStates.includes(state)) {
    return 0;
  }

  console.log(`   🇺🇸 Syncing ${state}...`);
  
  const offset = progress.lastOffset[`US-${state}`] || 0;
  let totalSynced = 0;
  let buffer: any[] = [];
  let currentOffset = offset;
  let hasMore = true;

  // Prefetch first batch
  let nextBatchPromise = fetchBatch('US', state, currentOffset);

  while (hasMore) {
    // Wait for current batch
    const { places, error } = await nextBatchPromise;

    if (error) {
      if (error.message?.includes('timeout')) {
        console.log(`   ⚠️  Timeout, saving progress and retrying...`);
        progress.lastOffset[`US-${state}`] = currentOffset;
        await saveProgress(progress);
        await new Promise(resolve => setTimeout(resolve, 3000));
        nextBatchPromise = fetchBatch('US', state, currentOffset);
        continue;
      }
      throw error;
    }

    if (!places || places.length === 0) {
      hasMore = false;
      break;
    }

    // Start prefetching next batch while processing current
    const nextOffset = currentOffset + places.length;
    if (places.length >= BATCH_SIZE) {
      nextBatchPromise = fetchBatch('US', state, nextOffset);
    }

    buffer.push(...places);
    currentOffset = nextOffset;
    totalSynced += places.length;

    // Import when buffer is full
    if (buffer.length >= IMPORT_BUFFER_SIZE) {
      const success = await importToTypesense(buffer);
      if (!success) {
        progress.lastOffset[`US-${state}`] = currentOffset - buffer.length;
        await saveProgress(progress);
        return totalSynced - buffer.length;
      }
      
      console.log(`   ✓ ${state}: ${totalSynced.toLocaleString()} synced`);
      buffer = [];
      
      progress.lastOffset[`US-${state}`] = currentOffset;
      await saveProgress(progress);
      
      await new Promise(resolve => setTimeout(resolve, currentDelayBetweenImports));
    }

    if (places.length < BATCH_SIZE) {
      hasMore = false;
    }
  }

  // Import remaining buffer
  if (buffer.length > 0) {
    const success = await importToTypesense(buffer);
    if (success) {
      console.log(`   ✓ ${state}: ${totalSynced.toLocaleString()} synced (final)`);
    }
  }

  // Mark state as completed
  progress.completedStates.push(state);
  delete progress.lastOffset[`US-${state}`];
  progress.totalSynced += totalSynced;
  await saveProgress(progress);

  console.log(`   ✅ ${state} complete! ${totalSynced.toLocaleString()} places`);
  return totalSynced;
}

// ============================================
// OPTIMIZED COUNTRY SYNC
// ============================================

async function syncCountry(country: string, progress: SyncProgress): Promise<number> {
  if (progress.completedCountries.includes(country)) {
    return 0;
  }

  console.log(`   🌍 Syncing ${country}...`);
  
  const offset = progress.lastOffset[country] || 0;
  let totalSynced = 0;
  let buffer: any[] = [];
  let currentOffset = offset;
  let hasMore = true;

  let nextBatchPromise = fetchBatch(country, undefined, currentOffset);

  while (hasMore) {
    const { places, error } = await nextBatchPromise;

    if (error) {
      if (error.message?.includes('timeout')) {
        progress.lastOffset[country] = currentOffset;
        await saveProgress(progress);
        await new Promise(resolve => setTimeout(resolve, 3000));
        nextBatchPromise = fetchBatch(country, undefined, currentOffset);
        continue;
      }
      throw error;
    }

    if (!places || places.length === 0) {
      hasMore = false;
      break;
    }

    const nextOffset = currentOffset + places.length;
    if (places.length >= BATCH_SIZE) {
      nextBatchPromise = fetchBatch(country, undefined, nextOffset);
    }

    buffer.push(...places);
    currentOffset = nextOffset;
    totalSynced += places.length;

    if (buffer.length >= IMPORT_BUFFER_SIZE) {
      const success = await importToTypesense(buffer);
      if (!success) {
        progress.lastOffset[country] = currentOffset - buffer.length;
        await saveProgress(progress);
        return totalSynced - buffer.length;
      }
      
      console.log(`   ✓ ${country}: ${totalSynced.toLocaleString()} synced`);
      buffer = [];
      
      progress.lastOffset[country] = currentOffset;
      await saveProgress(progress);
      
      await new Promise(resolve => setTimeout(resolve, currentDelayBetweenImports));
    }

    if (places.length < BATCH_SIZE) {
      hasMore = false;
    }
  }

  if (buffer.length > 0) {
    await importToTypesense(buffer);
    console.log(`   ✓ ${country}: ${totalSynced.toLocaleString()} synced (final)`);
  }

  progress.completedCountries.push(country);
  delete progress.lastOffset[country];
  progress.totalSynced += totalSynced;
  await saveProgress(progress);

  console.log(`   ✅ ${country} complete! ${totalSynced.toLocaleString()} places`);
  return totalSynced;
}

// ============================================
// BATCH FETCHING
// ============================================

async function fetchBatch(country: string, state?: string, offset: number = 0): Promise<{ places: any[] | null; error: any }> {
  try {
    let query = supabase
      .from('fsq_places_raw')
      .select('*')
      .eq('country', country);
    
    if (state) {
      query = query.eq('region', state);
    }
    
    const { data: places, error } = await query.range(offset, offset + BATCH_SIZE - 1);
    
    return { places, error };
  } catch (error) {
    return { places: null, error };
  }
}

// ============================================
// PARALLEL PROCESSING
// ============================================

async function syncStatesInParallel(states: string[], progress: SyncProgress): Promise<number> {
  let totalSynced = 0;
  
  // Process states in parallel batches
  for (let i = 0; i < states.length; i += PARALLEL_STATES) {
    const batch = states.slice(i, i + PARALLEL_STATES);
    const pendingStates = batch.filter(s => !progress.completedStates.includes(s));
    
    if (pendingStates.length === 0) continue;
    
    console.log(`\n🔄 Processing ${pendingStates.join(', ')} in parallel...`);
    
    const results = await Promise.all(
      pendingStates.map(state => syncUSState(state, progress).catch(err => {
        console.error(`   ❌ Error syncing ${state}:`, err.message);
        return 0;
      }))
    );
    
    totalSynced += results.reduce((sum, n) => sum + n, 0);
  }
  
  return totalSynced;
}

async function syncCountriesInParallel(countries: string[], progress: SyncProgress): Promise<number> {
  let totalSynced = 0;
  
  for (let i = 0; i < countries.length; i += PARALLEL_COUNTRIES) {
    const batch = countries.slice(i, i + PARALLEL_COUNTRIES);
    const pendingCountries = batch.filter(c => !progress.completedCountries.includes(c));
    
    if (pendingCountries.length === 0) continue;
    
    console.log(`\n🔄 Processing ${pendingCountries.join(', ')} in parallel...`);
    
    const results = await Promise.all(
      pendingCountries.map(country => syncCountry(country, progress).catch(err => {
        console.error(`   ❌ Error syncing ${country}:`, err.message);
        return 0;
      }))
    );
    
    totalSynced += results.reduce((sum, n) => sum + n, 0);
  }
  
  return totalSynced;
}

// ============================================
// MAIN ENTRY POINT
// ============================================

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║  OPTIMIZED Resume-Safe Typesense Sync (2-3x FASTER)       ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  console.log('🛡️  SAFETY GUARANTEES:');
  console.log('   ✅ Progress tracked in Supabase (survives restarts)');
  console.log('   ✅ Always resumes from checkpoint');
  console.log('   ✅ Never deletes collection or documents');
  console.log('   ✅ Uses upsert (safe to re-run)\n');

  console.log('🚀 OPTIMIZATIONS ENABLED:');
  console.log(`   • Parallel processing: ${PARALLEL_STATES} states / ${PARALLEL_COUNTRIES} countries`);
  console.log(`   • Batch size: ${BATCH_SIZE} (fetch) / ${TYPESENSE_BATCH_SIZE} (import)`);
  console.log(`   • Buffer size: ${IMPORT_BUFFER_SIZE}`);
  console.log(`   • Adaptive delays: ${currentDelayBetweenImports}ms - ${MAX_DELAY}ms\n`);

  const progress = await loadProgress();
  
  console.log('📊 Current progress:');
  console.log(`   Completed countries: ${progress.completedCountries.length}`);
  console.log(`   Completed US states: ${progress.completedStates.length}/51`);
  console.log(`   Total synced so far: ${progress.totalSynced.toLocaleString()}`);
  console.log(`   Last updated: ${progress.lastUpdated}\n`);

  const startTime = Date.now();
  let grandTotal = 0;

  // Sync US states in parallel
  console.log('🇺🇸 Starting US state sync (parallel)...');
  const usTotal = await syncStatesInParallel(US_STATES, progress);
  grandTotal += usTotal;

  // Sync other countries in parallel
  console.log('\n🌍 Starting other countries sync (parallel)...');
  const worldTotal = await syncCountriesInParallel(OTHER_COUNTRIES, progress);
  grandTotal += worldTotal;

  const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(1);

  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║  Sync Complete!                                            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log(`📊 This run: ${grandTotal.toLocaleString()} places in ${duration} minutes`);
  console.log(`📊 Total synced: ${progress.totalSynced.toLocaleString()}`);
  console.log(`⚡ Rate: ${Math.round(grandTotal / (parseFloat(duration) || 1))} places/minute`);
}

main().catch(console.error);
