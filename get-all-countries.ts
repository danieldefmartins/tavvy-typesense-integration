/**
 * Get All Countries Script
 * Fetches all distinct countries from the database
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://scasgwrikoqdwlwlwcff.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function getAllCountries() {
  console.log('Fetching all distinct countries from database...\n');

  try {
    // Get distinct countries with counts
    const { data, error } = await supabase
      .from('fsq_places_raw')
      .select('country')
      .not('country', 'is', null);

    if (error) {
      console.error('Error fetching countries:', error);
      return;
    }

    // Count occurrences
    const countryCounts: { [key: string]: number } = {};
    data?.forEach((row: any) => {
      const country = row.country;
      if (country) {
        countryCounts[country] = (countryCounts[country] || 0) + 1;
      }
    });

    // Sort by count (descending)
    const sortedCountries = Object.entries(countryCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([country, count]) => ({ country, count }));

    console.log(`Found ${sortedCountries.length} countries:\n`);
    console.log('Country | Places Count');
    console.log('--------|-------------');
    
    sortedCountries.forEach(({ country, count }) => {
      console.log(`${country.padEnd(8)} | ${count.toLocaleString()}`);
    });

    console.log(`\nTotal countries: ${sortedCountries.length}`);
    console.log(`Total places: ${sortedCountries.reduce((sum, c) => sum + c.count, 0).toLocaleString()}`);

    // Generate country list for sync script
    console.log('\n========================================');
    console.log('Country codes for sync script:');
    console.log('========================================');
    const countryCodes = sortedCountries.map(c => c.country);
    console.log(JSON.stringify(countryCodes, null, 2));

  } catch (error) {
    console.error('Error:', error);
  }
}

// Run the script
if (require.main === module) {
  getAllCountries()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

export { getAllCountries };
