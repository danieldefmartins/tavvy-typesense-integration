/**
 * Typesense Data Sync Service
 * Imports places from PostgreSQL to Typesense in batches
 * Handles 104M+ records efficiently
 */

import { createClient } from '@supabase/supabase-js';
import { typesenseClient, batchIndexPlaces, initializeCollection } from './typesense-client';

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://scasgwrikoqdwlwlwcff.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const BATCH_SIZE = 10000; // Import 10K places at a time
const DELAY_BETWEEN_BATCHES = 1000; // 1 second delay to avoid overwhelming Typesense

/**
 * Sync all places from PostgreSQL to Typesense
 * This will take several hours for 104M records
 */
export async function syncAllPlaces() {
  console.log('Starting full sync of places to Typesense...');
  
  // Initialize collection if it doesn't exist
  await initializeCollection();

  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;

  while (hasMore) {
    console.log(`\nFetching batch starting at offset ${offset}...`);
    
    try {
      // Fetch batch from PostgreSQL
      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('fsq_place_id, name, address, locality, region, country, latitude, longitude')
        .range(offset, offset + BATCH_SIZE - 1)
        .order('fsq_place_id');

      if (error) {
        console.error('Error fetching places:', error);
        throw error;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        console.log('No more places to sync');
        break;
      }

      // Filter out invalid records (missing required fields)
      const validPlaces = places.filter(
        (p) => p.fsq_place_id && p.name && p.country && p.latitude && p.longitude
      );

      console.log(`Fetched ${places.length} places, ${validPlaces.length} valid`);

      // Index batch in Typesense
      if (validPlaces.length > 0) {
        await batchIndexPlaces(validPlaces);
        totalSynced += validPlaces.length;
        console.log(`✓ Synced ${totalSynced} places total`);
      }

      // Move to next batch
      offset += BATCH_SIZE;

      // Delay to avoid overwhelming the system
      if (hasMore) {
        await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
      }
    } catch (error) {
      console.error(`Error syncing batch at offset ${offset}:`, error);
      // Continue with next batch instead of stopping
      offset += BATCH_SIZE;
    }
  }

  console.log(`\n✓ Sync complete! Total places synced: ${totalSynced}`);
  return totalSynced;
}

/**
 * Sync only places from specific countries (faster initial setup)
 * Useful for testing or prioritizing certain regions
 */
export async function syncPlacesByCountries(countries: string[]) {
  console.log(`Starting sync for countries: ${countries.join(', ')}`);
  
  await initializeCollection();

  let totalSynced = 0;

  for (const country of countries) {
    console.log(`\nSyncing places from ${country}...`);
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: places, error } = await supabase
        .from('fsq_places_raw')
        .select('fsq_place_id, name, address, locality, region, country, latitude, longitude')
        .eq('country', country)
        .range(offset, offset + BATCH_SIZE - 1)
        .order('fsq_place_id');

      if (error) {
        console.error(`Error fetching places for ${country}:`, error);
        break;
      }

      if (!places || places.length === 0) {
        hasMore = false;
        break;
      }

      const validPlaces = places.filter(
        (p) => p.fsq_place_id && p.name && p.latitude && p.longitude
      );

      if (validPlaces.length > 0) {
        await batchIndexPlaces(validPlaces);
        totalSynced += validPlaces.length;
        console.log(`✓ ${country}: Synced ${totalSynced} places total`);
      }

      offset += BATCH_SIZE;
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  console.log(`\n✓ Sync complete! Total places synced: ${totalSynced}`);
  return totalSynced;
}

/**
 * Incremental sync - only sync places updated since last sync
 * Run this periodically to keep Typesense up to date
 */
export async function incrementalSync(sinceDate: Date) {
  console.log(`Starting incremental sync since ${sinceDate.toISOString()}...`);
  
  let offset = 0;
  let totalSynced = 0;
  let hasMore = true;

  while (hasMore) {
    const { data: places, error } = await supabase
      .from('fsq_places_raw')
      .select('fsq_place_id, name, address, locality, region, country, latitude, longitude, date_refreshed')
      .gte('date_refreshed', sinceDate.toISOString())
      .range(offset, offset + BATCH_SIZE - 1)
      .order('date_refreshed');

    if (error || !places || places.length === 0) {
      hasMore = false;
      break;
    }

    const validPlaces = places.filter(
      (p) => p.fsq_place_id && p.name && p.country && p.latitude && p.longitude
    );

    if (validPlaces.length > 0) {
      await batchIndexPlaces(validPlaces);
      totalSynced += validPlaces.length;
      console.log(`✓ Synced ${totalSynced} updated places`);
    }

    offset += BATCH_SIZE;
    await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
  }

  console.log(`✓ Incremental sync complete! Synced ${totalSynced} places`);
  return totalSynced;
}

/**
 * Get sync statistics
 */
export async function getSyncStats() {
  try {
    // Get total count from PostgreSQL
    const { count: pgCount } = await supabase
      .from('fsq_places_raw')
      .select('*', { count: 'exact', head: true });

    // Get total count from Typesense
    const collection = await typesenseClient.collections('places').retrieve();
    const tsCount = collection.num_documents;

    return {
      postgresql_total: pgCount || 0,
      typesense_total: tsCount,
      sync_percentage: pgCount ? ((tsCount / pgCount) * 100).toFixed(2) : 0,
      remaining: (pgCount || 0) - tsCount,
    };
  } catch (error) {
    console.error('Error getting sync stats:', error);
    return null;
  }
}

// CLI interface
if (require.main === module) {
  const command = process.argv[2];

  switch (command) {
    case 'full':
      syncAllPlaces()
        .then(() => process.exit(0))
        .catch((err) => {
          console.error(err);
          process.exit(1);
        });
      break;

    case 'countries':
      const countries = process.argv.slice(3);
      if (countries.length === 0) {
        console.error('Usage: node sync-service.ts countries US CA GB');
        process.exit(1);
      }
      syncPlacesByCountries(countries)
        .then(() => process.exit(0))
        .catch((err) => {
          console.error(err);
          process.exit(1);
        });
      break;

    case 'incremental':
      const daysAgo = parseInt(process.argv[3] || '1');
      const since = new Date();
      since.setDate(since.getDate() - daysAgo);
      incrementalSync(since)
        .then(() => process.exit(0))
        .catch((err) => {
          console.error(err);
          process.exit(1);
        });
      break;

    case 'stats':
      getSyncStats()
        .then((stats) => {
          console.log('\nSync Statistics:');
          console.log(JSON.stringify(stats, null, 2));
          process.exit(0);
        })
        .catch((err) => {
          console.error(err);
          process.exit(1);
        });
      break;

    default:
      console.log(`
Typesense Sync Service

Usage:
  node sync-service.ts full                    # Sync all 104M places (takes hours)
  node sync-service.ts countries US CA GB      # Sync specific countries only
  node sync-service.ts incremental [days]      # Sync places updated in last N days
  node sync-service.ts stats                   # Show sync statistics

Examples:
  node sync-service.ts countries US            # Sync only US places (~30M)
  node sync-service.ts incremental 7           # Sync places updated in last 7 days
      `);
      process.exit(0);
  }
}
