import { typesenseClient } from './typesense-client';

async function checkNow() {
  try {
    console.log('🔍 Checking Typesense collection...\n');
    
    // Get collection info
    const collection = await typesenseClient.collections('places').retrieve();
    console.log('📊 Collection Info:');
    console.log(`   Name: ${collection.name}`);
    console.log(`   Documents: ${collection.num_documents}`);
    console.log('');
    
    // Try a search to verify
    const searchResult = await typesenseClient.collections('places').documents().search({
      q: '*',
      per_page: 1
    });
    
    console.log('🔎 Search Test:');
    console.log(`   Found: ${searchResult.found} documents`);
    console.log(`   Search time: ${searchResult.search_time_ms}ms`);
    
    if (searchResult.hits && searchResult.hits.length > 0) {
      console.log('\n📍 Sample document:');
      console.log(JSON.stringify(searchResult.hits[0].document, null, 2).substring(0, 500));
    }
    
  } catch (error: any) {
    console.error('❌ Error:', error.message);
  }
}

checkNow();
