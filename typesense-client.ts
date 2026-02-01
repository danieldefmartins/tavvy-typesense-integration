/**
 * Typesense Client Configuration for Tavvy
 * Handles search for 104M+ places
 */

import Typesense from 'typesense';

// Environment variables (set in your backend)
const TYPESENSE_HOST = process.env.TYPESENSE_HOST || 'localhost';
const TYPESENSE_PORT = process.env.TYPESENSE_PORT || '8108';
const TYPESENSE_PROTOCOL = process.env.TYPESENSE_PROTOCOL || 'https';
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || '';

// Initialize Typesense client
export const typesenseClient = new Typesense.Client({
  nodes: [
    {
      host: TYPESENSE_HOST,
      port: parseInt(TYPESENSE_PORT),
      protocol: TYPESENSE_PROTOCOL,
    },
  ],
  apiKey: TYPESENSE_API_KEY,
  connectionTimeoutSeconds: 10,
  retryIntervalSeconds: 0.1,
  numRetries: 3,
});

// Collection schema for places
export const PLACES_COLLECTION_SCHEMA = {
  name: 'places',
  fields: [
    { name: 'fsq_place_id', type: 'string', facet: false },
    { name: 'name', type: 'string', facet: false },
    { name: 'name_lower', type: 'string', facet: false }, // For case-insensitive search
    { name: 'address', type: 'string', facet: false, optional: true },
    { name: 'locality', type: 'string', facet: true, optional: true }, // City
    { name: 'region', type: 'string', facet: true, optional: true }, // State
    { name: 'country', type: 'string', facet: true },
    { name: 'latitude', type: 'float', facet: false },
    { name: 'longitude', type: 'float', facet: false },
    { name: 'category', type: 'string', facet: true, optional: true },
    { name: 'location', type: 'geopoint' }, // For geo search: [lat, lng]
  ],
  default_sorting_field: 'name_lower', // Sort by name by default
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
    query_by: 'name,locality,address',
    per_page: limit,
    page: 1,
  };

  // Add geo filtering if coordinates provided
  if (userLat !== undefined && userLng !== undefined) {
    searchParameters.filter_by = `location:(${userLat}, ${userLng}, ${radiusKm} km)`;
    searchParameters.sort_by = `location(${userLat}, ${userLng}):asc`; // Sort by distance
  } else if (userCountry) {
    // Filter by country if no coordinates
    searchParameters.filter_by = `country:=${userCountry}`;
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
        fsq_place_id: doc.fsq_place_id,
        name: doc.name,
        address: doc.address,
        locality: doc.locality,
        region: doc.region,
        country: doc.country,
        latitude: doc.latitude,
        longitude: doc.longitude,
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
    categories: place.category ? [place.category] : [],
    location_address: place.address || '',
    location_locality: place.locality || '',
    location_region: place.region || '',
    location_country: place.country,
    location_postcode: place.postcode || '',
    geocodes_lat: place.latitude,
    geocodes_lng: place.longitude,
    rating: place.rating || 0,
    popularity: place.popularity || 0,
    price: place.price || 0,
    tel: place.tel || '',
    website: place.website || '',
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
 * Batch index places (for bulk import)
 */
export async function batchIndexPlaces(places: any[]) {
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
    rating: 0,
    popularity: 0,
    price: 0,
    tel: place.tel || '',
    website: place.website || '',
    verified: false
  }));

  // Import in batches of 1000
  const batchSize = 1000;
  for (let i = 0; i < documents.length; i += batchSize) {
    const batch = documents.slice(i, i + batchSize);
    await typesenseClient
      .collections('places')
      .documents()
      .import(batch, { action: 'upsert' });
    console.log(`Indexed ${Math.min(i + batchSize, documents.length)} / ${documents.length} places`);
  }
}
