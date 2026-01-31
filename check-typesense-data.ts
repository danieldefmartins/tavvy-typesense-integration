/**
 * Check what data is currently in Typesense
 */

import { typesenseClient } from './typesense-client';

async function checkTypesenseData() {
  console.log('Checking Typesense data...\n');
  
  try {
    // Get collection stats
    const collection = await typesenseClient.collections('places').retrieve();
    console.log(`Total documents in Typesense: ${collection.num_documents?.toLocaleString()}\n`);
    
    // Check for specific countries
    const countries = ['US', 'BR', 'CA', 'GB', 'AU', 'MX', 'DE', 'FR'];
    
    for (const country of countries) {
      const searchResult = await typesenseClient
        .collections('places')
        .documents()
        .search({
          q: '*',
          filter_by: `location_country:${country}`,
          per_page: 0
        });
      
      console.log(`${country}: ${searchResult.found?.toLocaleString()} documents`);
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

checkTypesenseData()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Failed:', err);
    process.exit(1);
  });
