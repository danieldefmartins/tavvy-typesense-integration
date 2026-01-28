/**
 * Test Typesense Search
 * Run this after deploying Typesense and syncing some data
 */

import { searchPlaces, getSyncStats } from './typesense-client';
import { getSyncStats as getFullStats } from './sync-service';

async function testSearch() {
  console.log('='.repeat(60));
  console.log('TYPESENSE SEARCH TEST');
  console.log('='.repeat(60));

  // Test 1: Get sync statistics
  console.log('\n📊 Sync Statistics:');
  try {
    const stats = await getFullStats();
    if (stats) {
      console.log(`  PostgreSQL: ${stats.postgresql_total.toLocaleString()} places`);
      console.log(`  Typesense: ${stats.typesense_total.toLocaleString()} places`);
      console.log(`  Synced: ${stats.sync_percentage}%`);
      console.log(`  Remaining: ${stats.remaining.toLocaleString()}`);
    }
  } catch (error) {
    console.log('  ⚠️  Could not get stats (collection may not exist yet)');
  }

  // Test 2: Simple search
  console.log('\n🔍 Test 1: Simple search for "starbucks"');
  try {
    const start = Date.now();
    const results = await searchPlaces({
      query: 'starbucks',
      limit: 10,
    });
    const duration = Date.now() - start;
    
    console.log(`  ✓ Found ${results.length} results in ${duration}ms`);
    if (results.length > 0) {
      console.log(`  First result: ${results[0].name} - ${results[0].locality}, ${results[0].region}`);
    }
  } catch (error: any) {
    console.log(`  ✗ Error: ${error.message}`);
  }

  // Test 3: Country-filtered search
  console.log('\n🔍 Test 2: Search "starbucks" in US only');
  try {
    const start = Date.now();
    const results = await searchPlaces({
      query: 'starbucks',
      userCountry: 'US',
      limit: 10,
    });
    const duration = Date.now() - start;
    
    console.log(`  ✓ Found ${results.length} results in ${duration}ms`);
    if (results.length > 0) {
      results.slice(0, 3).forEach((r, i) => {
        console.log(`  ${i + 1}. ${r.name} - ${r.locality}, ${r.region}`);
      });
    }
  } catch (error: any) {
    console.log(`  ✗ Error: ${error.message}`);
  }

  // Test 4: Geo search
  console.log('\n🔍 Test 3: Search "coffee" near New York (40.7128, -74.0060)');
  try {
    const start = Date.now();
    const results = await searchPlaces({
      query: 'coffee',
      userLat: 40.7128,
      userLng: -74.0060,
      radiusKm: 10,
      limit: 10,
    });
    const duration = Date.now() - start;
    
    console.log(`  ✓ Found ${results.length} results in ${duration}ms`);
    if (results.length > 0) {
      results.slice(0, 3).forEach((r, i) => {
        const dist = r.distance_km ? ` (${r.distance_km.toFixed(1)}km away)` : '';
        console.log(`  ${i + 1}. ${r.name}${dist} - ${r.locality}, ${r.region}`);
      });
    }
  } catch (error: any) {
    console.log(`  ✗ Error: ${error.message}`);
  }

  // Test 5: Typo tolerance
  console.log('\n🔍 Test 4: Typo tolerance - search "starbcks" (missing u)');
  try {
    const start = Date.now();
    const results = await searchPlaces({
      query: 'starbcks',
      limit: 5,
    });
    const duration = Date.now() - start;
    
    console.log(`  ✓ Found ${results.length} results in ${duration}ms`);
    if (results.length > 0) {
      console.log(`  Typesense corrected typo and found: ${results[0].name}`);
    }
  } catch (error: any) {
    console.log(`  ✗ Error: ${error.message}`);
  }

  console.log('\n' + '='.repeat(60));
  console.log('✓ Test complete!');
  console.log('='.repeat(60));
}

// Run tests
testSearch()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Test failed:', error);
    process.exit(1);
  });
