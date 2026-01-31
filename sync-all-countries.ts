/**
 * Sync All Countries Script
 * Syncs all remaining countries to Typesense in prioritized batches
 */

import { syncPlacesByCountries, getSyncStats } from './sync-service';

// Prioritized country list
const TIER_1_COUNTRIES = ['US', 'GB', 'AU', 'NZ', 'IE'];
const TIER_2_COUNTRIES = ['MX', 'DE', 'FR', 'ES', 'IT', 'JP', 'KR', 'IN', 'CN'];
const TIER_3_COUNTRIES = ['AR', 'CL', 'CO', 'PE', 'VE', 'EC'];
const TIER_4_COUNTRIES = ['NL', 'BE', 'CH', 'AT', 'PT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'GR', 'TR'];

// Countries already synced (skip these)
const COMPLETED_COUNTRIES = ['BR', 'CA'];

async function syncTier(tierName: string, countries: string[]) {
  console.log(`\n========================================`);
  console.log(`Starting ${tierName}`);
  console.log(`Countries: ${countries.join(', ')}`);
  console.log(`========================================\n`);

  const startTime = Date.now();

  try {
    // Filter out already completed countries
    const remainingCountries = countries.filter(c => !COMPLETED_COUNTRIES.includes(c));
    
    if (remainingCountries.length === 0) {
      console.log(`All countries in ${tierName} already synced!`);
      return;
    }

    await syncPlacesByCountries(remainingCountries);
    
    const duration = Math.round((Date.now() - startTime) / 1000 / 60);
    console.log(`\n✓ ${tierName} completed in ${duration} minutes`);
  } catch (error) {
    console.error(`\n✗ ${tierName} failed:`, error);
    throw error;
  }
}

async function main() {
  console.log('========================================');
  console.log('Tavvy Typesense - Sync All Countries');
  console.log('========================================\n');

  // Show current stats
  console.log('Fetching current sync stats...');
  const stats = await getSyncStats();
  if (stats) {
    console.log(`\nCurrent Status:`);
    console.log(`- PostgreSQL Total: ${stats.postgresql_total.toLocaleString()}`);
    console.log(`- Typesense Total: ${stats.typesense_total.toLocaleString()}`);
    console.log(`- Sync Progress: ${stats.sync_percentage}%`);
    console.log(`- Remaining: ${stats.remaining.toLocaleString()}\n`);
  }

  const totalStartTime = Date.now();

  // Sync each tier sequentially
  await syncTier('TIER 1: English-speaking Countries', TIER_1_COUNTRIES);
  await syncTier('TIER 2: Major Markets', TIER_2_COUNTRIES);
  await syncTier('TIER 3: Latin America', TIER_3_COUNTRIES);
  await syncTier('TIER 4: Europe', TIER_4_COUNTRIES);

  // Show final stats
  console.log('\n========================================');
  console.log('Fetching final sync stats...');
  const finalStats = await getSyncStats();
  if (finalStats) {
    console.log(`\nFinal Status:`);
    console.log(`- PostgreSQL Total: ${finalStats.postgresql_total.toLocaleString()}`);
    console.log(`- Typesense Total: ${finalStats.typesense_total.toLocaleString()}`);
    console.log(`- Sync Progress: ${finalStats.sync_percentage}%`);
    console.log(`- Remaining: ${finalStats.remaining.toLocaleString()}`);
  }

  const totalDuration = Math.round((Date.now() - totalStartTime) / 1000 / 60);
  console.log(`\n✓ All tiers completed in ${totalDuration} minutes`);
  console.log('========================================\n');
}

// Run the script
if (require.main === module) {
  main()
    .then(() => {
      console.log('✓ Sync complete!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('✗ Sync failed:', error);
      process.exit(1);
    });
}

export { syncTier };
