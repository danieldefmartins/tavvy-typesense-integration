/**
 * Typesense Client Configuration for Tavvy (OPTIMIZED)
 * Handles search for 104M+ places with improved error handling
 */

import Typesense from 'typesense';

// Environment variables (set in your backend)
const TYPESENSE_HOST = process.env.TYPESENSE_HOST || 'localhost';
const TYPESENSE_PORT = process.env.TYPESENSE_PORT || '8108';
const TYPESENSE_PROTOCOL = process.env.TYPESENSE_PROTOCOL || 'https';
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || '';

// ✅ OPTIMIZED: Better retry configuration with exponential backoff
export const typesenseClient = new Typesense.Client({
  nodes: [
    {
      host: TYPESENSE_HOST,
      port: parseInt(TYPESENSE_PORT),
      protocol: TYPESENSE_PROTOCOL,
    },
  ],
  apiKey: TYPESENSE_API_KEY,
  connectionTimeoutSeconds: 30, // Increased from 10 to 30
  retryIntervalSeconds: 2, // Increased from 0.1 to 2 (exponential backoff)
  numRetries: 3,
  sendApiKeyAsQueryParam: true, // Better for some deployments
});

// Collection schema for places
// Fields with index:false are stored on disk (returned in results) but NOT loaded into RAM.
// This saves ~40-50% memory for 65M+ docs.
export const PLACES_COLLECTION_SCHEMA = {
  name: 'places',
  fields: [
    // Indexed fields (used in query_by, filter_by, sort_by)
    { name: 'fsq_id', type: 'string', facet: false },
    { name: 'name', type: 'string', facet: false },
    { name: 'categories', type: 'string[]', facet: true, optional: true },
    { name: 'location_locality', type: 'string', facet: true, optional: true },
    { name: 'location_region', type: 'string', facet: true, optional: true },
    { name: 'location_country', type: 'string', facet: true },
    { name: 'geocodes_lat', type: 'float', facet: false },
    { name: 'geocodes_lng', type: 'float', facet: false },
    { name: 'popularity', type: 'int32', facet: false, optional: true },
    { name: 'verified', type: 'bool', facet: true, optional: true },
    // Display-only fields (stored on disk, not in RAM)
    { name: 'location_address', type: 'string', facet: false, optional: true, index: false },
    { name: 'location_postcode', type: 'string', facet: false, optional: true, index: false },
    { name: 'tel', type: 'string', facet: false, optional: true, index: false },
    { name: 'website', type: 'string', facet: false, optional: true, index: false },
    { name: 'email', type: 'string', facet: false, optional: true, index: false },
    { name: 'instagram', type: 'string', facet: false, optional: true, index: false },
    { name: 'facebook_id', type: 'string', facet: false, optional: true, index: false },
  ],
  default_sorting_field: 'popularity',
};

/**
 * Initialize Typesense collection
 * Run this once to create the collection
 */
export async function initializeCollection() {
  try {
    // Try to get existing collection
    await typesenseClient.collections('places').retrieve();
    console.log('Collection "places" already exists');
  } catch (error: any) {
    if (error.httpStatus === 404) {
      // Collection doesn't exist, create it
      console.log('Creating collection "places"...');
      await typesenseClient.collections().create(PLACES_COLLECTION_SCHEMA);
      console.log('Collection "places" created successfully');
    } else {
      throw error;
    }
  }
}

/**
 * Search places with Typesense
 */
export interface PlaceSearchParams {
  query: string;
  userLat?: number;
  userLng?: number;
  userCountry?: string;
  radiusKm?: number;
  limit?: number;
}

export interface PlaceSearchResult {
  fsq_place_id: string;
  name: string;
  address?: string;
  locality?: string;
  region?: string;
  country: string;
  latitude: number;
  longitude: number;
  distance_km?: number;
}

export async function searchPlaces(
  params: PlaceSearchParams
): Promise<PlaceSearchResult[]> {
  const {
    query,
    userLat,
    userLng,
    userCountry,
    radiusKm = 50,
    limit = 50,
  } = params;

  // Build search parameters
  const searchParameters: any = {
    q: query,
    query_by: 'name,location_locality,categories',
    per_page: limit,
    page: 1,
  };

  // Add geo filtering if coordinates provided
  if (userLat !== undefined && userLng !== undefined) {
    searchParameters.filter_by = `location:(${userLat}, ${userLng}, ${radiusKm} km)`;
    searchParameters.sort_by = `location(${userLat}, ${userLng}):asc`; // Sort by distance
  } else if (userCountry) {
    // Filter by country if no coordinates
    searchParameters.filter_by = `location_country:=${userCountry}`;
  }

  try {
    const searchResults = await typesenseClient
      .collections('places')
      .documents()
      .search(searchParameters);

    // Transform results
    const places: PlaceSearchResult[] = (searchResults.hits || []).map((hit: any) => {
      const doc = hit.document;
      const result: PlaceSearchResult = {
        fsq_place_id: doc.fsq_id,
        name: doc.name,
        address: doc.location_address,
        locality: doc.location_locality,
        region: doc.location_region,
        country: doc.location_country,
        latitude: doc.geocodes_lat,
        longitude: doc.geocodes_lng,
      };

      // Add distance if geo search was used
      if (hit.geo_distance_meters) {
        result.distance_km = hit.geo_distance_meters.location / 1000;
      }

      return result;
    });

    return places;
  } catch (error) {
    console.error('Typesense search error:', error);
    throw error;
  }
}

/**
 * Index a single place document
 * Includes tap-based ranking data from place_signal_aggregates if available
 */
export async function indexPlace(place: any, tapData?: any) {
  const document: any = {
    fsq_id: place.fsq_place_id,
    name: place.name,
    categories: place.fsq_category_labels ? place.fsq_category_labels.split(',') : [],
    location_address: place.address || '',
    location_locality: place.locality || '',
    location_region: place.region || '',
    location_country: place.country || '',
    location_postcode: place.postcode || '',
    geocodes_lat: place.latitude || 0,
    geocodes_lng: place.longitude || 0,
    location: [place.latitude || 0, place.longitude || 0],
    popularity: place.popularity || 0,
    tel: place.tel || '',
    website: place.website || '',
    email: place.email || '',
    instagram: place.instagram || '',
    facebook_id: place.facebook_id || '',
    verified: place.verified || false
  };
  
  // Add tap-based ranking fields if tap data is provided
  if (tapData) {
    document.tap_signals = tapData.signals || [];
    document.tap_categories = tapData.categories || [];
    document.tap_total = tapData.total || 0;
    document.tap_quality_score = tapData.quality_score || 0;
  }
  
  await typesenseClient.collections('places').documents().upsert(document);
}

/**
 * Batch index places (for bulk import) - OPTIMIZED
 */
export async function batchIndexPlaces(places: any[]) {
  if (!places || places.length === 0) {
    return;
  }

  const documents = places.map((place) => ({
    fsq_id: place.fsq_place_id || place.id || `place_${place.latitude}_${place.longitude}`,
    name: place.name || 'Unknown',
    categories: place.fsq_category_labels ? place.fsq_category_labels.split(',') : [],
    location_address: place.address || '',
    location_locality: place.locality || '',
    location_region: place.region || '',
    location_country: place.country || '',
    location_postcode: place.postcode || '',
    geocodes_lat: place.latitude || 0,
    geocodes_lng: place.longitude || 0,
    location: [place.latitude || 0, place.longitude || 0],
    popularity: 0,
    tel: place.tel || '',
    website: place.website || '',
    email: place.email || '',
    instagram: place.instagram || '',
    facebook_id: place.facebook_id || '',
    verified: false
  }));

  // ✅ OPTIMIZED: Smaller batches to prevent 503 errors
  const batchSize = 250; // Reduced from 1000 to 250
  const delayBetweenBatches = 1000; // 1 second delay between batches
  
  for (let i = 0; i < documents.length; i += batchSize) {
    const batch = documents.slice(i, i + batchSize);
    
    try {
      await typesenseClient
        .collections('places')
        .documents()
        .import(batch, { action: 'upsert' });
      
      console.log(`   Indexed ${Math.min(i + batchSize, documents.length)} / ${documents.length} places`);
      
      // ✅ OPTIMIZED: Add delay between batches to prevent overload
      if (i + batchSize < documents.length) {
        await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
      }
    } catch (error: any) {
      console.error(`   ⚠️  Error importing batch at offset ${i}:`, error.message);
      
      // ✅ OPTIMIZED: If 503 error, wait longer and retry once
      if (error.message && error.message.includes('503')) {
        console.log(`   ⚠️  Server overloaded, waiting 10 seconds and retrying...`);
        await new Promise(resolve => setTimeout(resolve, 10000));
        
        try {
          await typesenseClient
            .collections('places')
            .documents()
            .import(batch, { action: 'upsert' });
          console.log(`   ✓ Retry successful for batch at offset ${i}`);
        } catch (retryError: any) {
          console.error(`   ❌ Retry failed for batch at offset ${i}:`, retryError.message);
          throw retryError; // Throw to trigger outer error handling
        }
      } else {
        throw error;
      }
    }
  }
}
