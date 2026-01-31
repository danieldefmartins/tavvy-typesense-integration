/**
 * CSV Bulk Sync by Country
 * Syncs each country separately to avoid timeout issues
 */

import { createClient } from '@supabase/supabase-js';
import { typesenseClient } from './typesense-client';
import * as fs from 'fs';
import * as path from 'path';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const CHUNK_SIZE = 1000; // Supabase max per query
const CSV_DIR = '/tmp/typesense-csv';

// Ensure CSV directory exists
if (!fs.existsSync(CSV_DIR)) {
  fs.mkdirSync(CSV_DIR, { recursive: true });
}

// All countries to sync
const ALL_COUNTRIES = [
  'US', 'GB', 'AU', 'CA', 'NZ', 'IE',
  'MX', 'BR', 'DE', 'FR', 'ES', 'IT', 'JP', 'KR', 'IN', 'CN',
  'AR', 'CL', 'CO', 'PE', 'VE', 'EC',
  'NL', 'BE', 'CH', 'AT', 'PT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'GR', 'TR'
];

/**
 * Sync a single country
 */
async function syncCountry(country: string): Promise<number> {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🌍 Syncing ${country}...`);
  console.log(`${'='.repeat(60)}`);
  
  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;
  let buffer: any[] = [];
  const BUFFER_SIZE = 10000; // Import every 10K records

  while (hasMore) {
    try {
      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('*')
        .eq('country', country)
        .range(offset, offset + CHUNK_SIZE - 1);

      if (error) {
        console.error(`   ❌ Error:`, error.message);
        if (error.message.includes('timeout')) {
          console.log(`   ⏸️  Timeout - will retry in 10 seconds...`);
          await new Promise(resolve => setTimeout(resolve, 10000));
          continue;
        }
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      // Add to buffer
      buffer.push(...places);
      totalSynced += places.length;

      // Import when buffer is full or no more data
      if (buffer.length >= BUFFER_SIZE || places.length < CHUNK_SIZE) {
        await importBatch(buffer);
        console.log(`   ✓ Synced ${totalSynced.toLocaleString()} places`);
        buffer = [];
      }

      if (places.length < CHUNK_SIZE) {
        hasMore = false;
      } else {
        offset += CHUNK_SIZE;
      }
      
      // Small delay
      await new Promise(resolve => setTimeout(resolve, 200));
      
    } catch (error: any) {
      console.error(`   ❌ Error:`, error.message);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  // Import any remaining records
  if (buffer.length > 0) {
    await importBatch(buffer);
  }

  console.log(`✅ ${country} complete! Total: ${totalSynced.toLocaleString()} places\n`);
  return totalSynced;
}

/**
 * Import a batch to Typesense
 */
async function importBatch(places: any[]): Promise<void> {
  const jsonlContent = places.map(place => {
    return JSON.stringify({
      fsq_id: place.fsq_place_id || `place_${place.latitude}_${place.longitude}`,
      name: place.name || 'Unknown',
      categories: place.fsq_category_labels ? place.fsq_category_labels.split(',') : [],
      location_address: place.address || '',
      location_locality: place.locality || '',
      location_region: place.region || '',
      location_country: place.country || '',
      location_postcode: place.postcode || '',
      geocodes_lat: place.latitude || 0,
      geocodes_lng: place.longitude || 0,
      rating: 0,
      popularity: 0,
      price: 0,
      tel: place.tel || '',
      website: place.website || '',
      verified: false
    });
  }).join('\n');

  await typesenseClient
    .collections('places')
    .documents()
    .import(jsonlContent, { action: 'upsert' });
}

/**
 * Main function
 */
async function bulkSyncAllCountries(): Promise<void> {
  const startTime = Date.now();
  
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║   Typesense Country-by-Country Bulk Sync              ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');
  
  const results: { country: string; count: number }[] = [];
  
  for (const country of ALL_COUNTRIES) {
    try {
      const count = await syncCountry(country);
      results.push({ country, count });
    } catch (error) {
      console.error(`❌ Failed to sync ${country}:`, error);
      results.push({ country, count: 0 });
    }
  }

  const duration = Math.round((Date.now() - startTime) / 1000 / 60);
  const totalPlaces = results.reduce((sum, r) => sum + r.count, 0);
  
  console.log(`\n${'='.repeat(60)}`);
  console.log('🎉 ALL COUNTRIES SYNCED!');
  console.log(`${'='.repeat(60)}\n`);
  console.log(`📊 Summary:`);
  console.log(`   Total countries: ${results.length}`);
  console.log(`   Total places synced: ${totalPlaces.toLocaleString()}`);
  console.log(`   Duration: ${duration} minutes\n`);
  
  // Top 10 countries
  const top10 = results.sort((a, b) => b.count - a.count).slice(0, 10);
  console.log(`🏆 Top 10 countries:`);
  top10.forEach(({ country, count }, i) => {
    console.log(`   ${i + 1}. ${country}: ${count.toLocaleString()}`);
  });
  
  console.log(`\n✅ Sync complete!\n`);
}

// Run the script
if (require.main === module) {
  bulkSyncAllCountries()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Fatal error:', err);
      process.exit(1);
    });
}

export { syncCountry, bulkSyncAllCountries };
