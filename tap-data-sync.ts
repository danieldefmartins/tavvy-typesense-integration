/**
 * Tap Data Sync Helper
 * Fetches tap aggregation data from Supabase and formats for Typesense
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Fetch tap data for a specific place from place_signal_aggregates
 */
export async function fetchTapDataForPlace(placeId: string) {
  try {
    const { data, error } = await supabase
      .from('place_signal_aggregates')
      .select('*')
      .eq('place_id', placeId);
    
    if (error) {
      console.error(`Error fetching tap data for place ${placeId}:`, error);
      return null;
    }
    
    if (!data || data.length === 0) {
      return null; // No tap data for this place
    }
    
    // Aggregate tap data
    const signals: string[] = [];
    const categories: string[] = [];
    let totalTaps = 0;
    let qualityScore = 0;
    
    // Signal weights for quality score calculation
    const signalWeights: Record<string, number> = {
      'quality': 5,
      'value': 3,
      'vibe': 4,
      'service': 4,
      'authentic': 5,
      'hidden_gem': 4,
      'tourist_trap': -3,
      'overrated': -2
    };
    
    for (const aggregate of data) {
      const signalName = aggregate.signal_name || '';
      const signalCategory = aggregate.signal_category || '';
      const tapCount = aggregate.tap_count || 0;
      
      if (signalName) signals.push(signalName);
      if (signalCategory && !categories.includes(signalCategory)) {
        categories.push(signalCategory);
      }
      
      totalTaps += tapCount;
      
      // Calculate weighted quality score
      const weight = signalWeights[signalCategory] || 1;
      qualityScore += tapCount * weight;
    }
    
    return {
      signals,
      categories,
      total: totalTaps,
      quality_score: qualityScore
    };
    
  } catch (error) {
    console.error(`Error fetching tap data for place ${placeId}:`, error);
    return null;
  }
}

/**
 * Sync tap data for a place to Typesense
 * Call this when a new tap is added or tap data changes
 */
export async function syncPlaceTapData(placeId: string) {
  const { indexPlace } = await import('./typesense-client');
  
  // Fetch place data from Supabase
  const { data: place, error: placeError } = await supabase
    .from('places')
    .select('*')
    .eq('id', placeId)
    .single();
  
  if (placeError || !place) {
    console.error(`Error fetching place ${placeId}:`, placeError);
    return false;
  }
  
  // Fetch tap data
  const tapData = await fetchTapDataForPlace(placeId);
  
  // Update Typesense
  try {
    await indexPlace(place, tapData);
    console.log(`✅ Synced tap data for place ${placeId} to Typesense`);
    return true;
  } catch (error) {
    console.error(`Error syncing place ${placeId} to Typesense:`, error);
    return false;
  }
}

/**
 * Batch sync tap data for multiple places
 * Useful for initial sync or periodic updates
 */
export async function batchSyncTapData(placeIds: string[]) {
  console.log(`Starting batch sync for ${placeIds.length} places...`);
  
  let successCount = 0;
  let errorCount = 0;
  
  for (const placeId of placeIds) {
    const success = await syncPlaceTapData(placeId);
    if (success) {
      successCount++;
    } else {
      errorCount++;
    }
    
    // Rate limiting: wait 100ms between requests
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  console.log(`✅ Batch sync complete: ${successCount} success, ${errorCount} errors`);
  return { successCount, errorCount };
}
