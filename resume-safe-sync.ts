import { createClient } from '@supabase/supabase-js';
import { typesenseClient } from './typesense-client';
import * as fs from 'fs';
import * as path from 'path';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const PROGRESS_FILE = path.join(__dirname, 'sync-progress.json');
const BATCH_SIZE = 1000; // Small batches to avoid timeouts
const IMPORT_BUFFER_SIZE = 5000; // Import every 5K records

interface SyncProgress {
  completedCountries: string[];
  completedStates: string[];
  lastOffset: { [key: string]: number };
  totalSynced: number;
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

function loadProgress(): SyncProgress {
  if (fs.existsSync(PROGRESS_FILE)) {
    return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf-8'));
  }
  return {
    completedCountries: [],
    completedStates: [],
    lastOffset: {},
    totalSynced: 0
  };
}

function saveProgress(progress: SyncProgress) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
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
  } catch (error) {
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
          saveProgress(progress);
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

      // Import when buffer is full
      if (buffer.length >= IMPORT_BUFFER_SIZE) {
        await importToTypesense(buffer);
        console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${state})`);
        buffer = [];
        
        // Save progress
        progress.lastOffset[`US-${state}`] = currentOffset;
        progress.totalSynced += totalSynced;
        saveProgress(progress);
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
    }

    // Mark state as completed
    progress.completedStates.push(state);
    delete progress.lastOffset[`US-${state}`];
    progress.totalSynced += totalSynced;
    saveProgress(progress);

    console.log(`   ✅ ${state} complete! Synced ${totalSynced} places`);
    return totalSynced;

  } catch (error: any) {
    console.error(`   ❌ Error syncing ${state}:`, error.message);
    progress.lastOffset[`US-${state}`] = progress.lastOffset[`US-${state}`] || 0;
    saveProgress(progress);
    throw error;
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
          saveProgress(progress);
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

      if (buffer.length >= IMPORT_BUFFER_SIZE) {
        await importToTypesense(buffer);
        console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${country})`);
        buffer = [];
        
        progress.lastOffset[country] = currentOffset;
        progress.totalSynced += totalSynced;
        saveProgress(progress);
      }

      if (places.length < BATCH_SIZE) {
        hasMore = false;
      }
    }

    if (buffer.length > 0) {
      await importToTypesense(buffer);
      console.log(`   ✓ Imported ${buffer.length} documents (${totalSynced} total for ${country})`);
    }

    progress.completedCountries.push(country);
    delete progress.lastOffset[country];
    progress.totalSynced += totalSynced;
    saveProgress(progress);

    console.log(`   ✅ ${country} complete! Synced ${totalSynced} places`);
    return totalSynced;

  } catch (error: any) {
    console.error(`   ❌ Error syncing ${country}:`, error.message);
    progress.lastOffset[country] = progress.lastOffset[country] || 0;
    saveProgress(progress);
    throw error;
  }
}

async function importToTypesense(places: any[]) {
  const documents = places.map(place => ({
    id: place.id || place.fsq_place_id || `place_${place.latitude}_${place.longitude}`,
    fsq_place_id: place.fsq_place_id || place.id || '',
    name: place.name || 'Unknown',
    name_lower: (place.name || 'unknown').toLowerCase(),
    address: place.address || '',
    locality: place.locality || '',
    region: place.region || '',
    country: place.country || '',
    latitude: parseFloat(place.latitude) || 0,
    longitude: parseFloat(place.longitude) || 0,
    location: [parseFloat(place.latitude) || 0, parseFloat(place.longitude) || 0],
    category: place.fsq_category_labels ? place.fsq_category_labels.split(',')[0] : '',
  }));

  // Use upsert mode to avoid deleting existing data
  await typesenseClient.collections('places').documents().import(documents, {
    action: 'upsert'
  });
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║     Resume-Safe Typesense Sync                        ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  const progress = loadProgress();
  
  console.log('📊 Current progress:');
  console.log(`   Completed countries: ${progress.completedCountries.length}`);
  console.log(`   Completed US states: ${progress.completedStates.length}/51`);
  console.log(`   Total synced so far: ${progress.totalSynced.toLocaleString()}`);

  // Check current Typesense count
  const currentCount = await checkTypesenseCount();
  console.log(`   Current Typesense count: ${currentCount.toLocaleString()}\n`);

  let grandTotal = 0;

  // Sync US states
  console.log('🇺🇸 Starting US state-by-state sync...');
  for (const state of US_STATES) {
    try {
      const synced = await syncUSState(state, progress);
      grandTotal += synced;
    } catch (error) {
      console.error(`Failed to sync ${state}, will retry on next run`);
    }
  }

  // Sync other countries
  console.log('\n🌍 Starting other countries sync...');
  for (const country of OTHER_COUNTRIES) {
    try {
      const synced = await syncCountry(country, progress);
      grandTotal += synced;
    } catch (error) {
      console.error(`Failed to sync ${country}, will retry on next run`);
    }
  }

  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║     Sync Complete!                                     ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  console.log(`📊 Total synced this run: ${grandTotal.toLocaleString()}`);
  console.log(`📊 Total synced overall: ${progress.totalSynced.toLocaleString()}`);
  
  const finalCount = await checkTypesenseCount();
  console.log(`📊 Final Typesense count: ${finalCount.toLocaleString()}`);
}

main().catch(console.error);
