/**
 * CSV Bulk Sync for Typesense
 * Much faster approach: Export from Supabase to CSV, then bulk import to Typesense
 */

import { createClient } from '@supabase/supabase-js';
import { typesenseClient } from './typesense-client';
import * as fs from 'fs';
import * as path from 'path';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const CHUNK_SIZE = 1000; // Supabase max limit per query
const RECORDS_PER_FILE = 100000; // Group 100K records per JSONL file
const CSV_DIR = '/tmp/typesense-csv';

// Ensure CSV directory exists
if (!fs.existsSync(CSV_DIR)) {
  fs.mkdirSync(CSV_DIR, { recursive: true });
}

/**
 * Export data from Supabase to CSV files in chunks
 */
async function exportToCSV(country?: string): Promise<string[]> {
  console.log(`\n📤 Exporting data to CSV...`);
  if (country) {
    console.log(`   Country: ${country}`);
  } else {
    console.log(`   All countries`);
  }
  
  const csvFiles: string[] = [];
  let offset = 0;
  let chunkIndex = 0;
  let hasMore = true;
  let totalExported = 0;

  while (hasMore) {
    try {
      console.log(`\n   Fetching chunk ${chunkIndex + 1} (offset: ${offset})...`);
      
      let query = supabase
        .from('fsq_places_raw')
        .select('*')
        .range(offset, offset + CHUNK_SIZE - 1);
      
      if (country) {
        query = query.eq('country', country);
      }
      
      const { data: places, error } = await query;

      if (error) {
        console.error(`   ❌ Error fetching data:`, error);
        break;
      }

      if (!places || places.length === 0) {
        console.log(`   ✓ No more data to export`);
        hasMore = false;
        break;
      }

      // Convert to JSONL format (one JSON object per line)
      const filename = country 
        ? `${country}_chunk_${chunkIndex}.jsonl`
        : `all_chunk_${chunkIndex}.jsonl`;
      const filepath = path.join(CSV_DIR, filename);
      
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

      fs.writeFileSync(filepath, jsonlContent);
      csvFiles.push(filepath);
      
      totalExported += places.length;
      console.log(`   ✓ Exported ${places.length} records to ${filename}`);
      console.log(`   📊 Total exported so far: ${totalExported.toLocaleString()}`);

      if (places.length < CHUNK_SIZE) {
        hasMore = false;
      } else {
        offset += CHUNK_SIZE;
        chunkIndex++;
      }
      
      // Small delay to avoid overwhelming Supabase
      await new Promise(resolve => setTimeout(resolve, 1000));
      
    } catch (error) {
      console.error(`   ❌ Error in export:`, error);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  console.log(`\n✅ Export complete! Total records: ${totalExported.toLocaleString()}`);
  console.log(`   Files created: ${csvFiles.length}`);
  
  return csvFiles;
}

/**
 * Import JSONL files to Typesense
 */
async function importToTypesense(jsonlFiles: string[]): Promise<void> {
  console.log(`\n📥 Importing to Typesense...`);
  console.log(`   Files to import: ${jsonlFiles.length}`);
  
  let totalImported = 0;

  for (let i = 0; i < jsonlFiles.length; i++) {
    const file = jsonlFiles[i];
    const filename = path.basename(file);
    
    console.log(`\n   [${i + 1}/${jsonlFiles.length}] Importing ${filename}...`);
    
    try {
      const fileContent = fs.readFileSync(file, 'utf-8');
      
      // Import to Typesense using the import API
      const result = await typesenseClient
        .collections('places')
        .documents()
        .import(fileContent, { action: 'upsert' });
      
      // Count successful imports
      const lines = fileContent.split('\n').filter(line => line.trim());
      totalImported += lines.length;
      
      console.log(`   ✓ Imported ${lines.length} documents`);
      console.log(`   📊 Total imported so far: ${totalImported.toLocaleString()}`);
      
      // Delete the file after successful import to save space
      fs.unlinkSync(file);
      console.log(`   🗑️  Deleted ${filename}`);
      
    } catch (error) {
      console.error(`   ❌ Error importing ${filename}:`, error);
    }
  }

  console.log(`\n✅ Import complete! Total documents: ${totalImported.toLocaleString()}`);
}

/**
 * Main function - export and import
 */
async function bulkSync(country?: string): Promise<void> {
  const startTime = Date.now();
  
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║     Typesense CSV Bulk Sync - Fast & Efficient        ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  
  try {
    // Step 1: Export to JSONL files
    const jsonlFiles = await exportToCSV(country);
    
    if (jsonlFiles.length === 0) {
      console.log('\n❌ No data exported. Exiting.');
      return;
    }
    
    // Step 2: Import to Typesense
    await importToTypesense(jsonlFiles);
    
    const duration = Math.round((Date.now() - startTime) / 1000 / 60);
    console.log(`\n⏱️  Total time: ${duration} minutes`);
    console.log('\n🎉 Bulk sync complete!');
    
  } catch (error) {
    console.error('\n❌ Bulk sync failed:', error);
    throw error;
  }
}

// Run the script
if (require.main === module) {
  const country = process.argv[2]; // Optional: specify country as argument
  
  bulkSync(country)
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Fatal error:', err);
      process.exit(1);
    });
}

export { bulkSync, exportToCSV, importToTypesense };
