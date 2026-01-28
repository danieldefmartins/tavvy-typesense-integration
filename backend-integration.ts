/**
 * Backend API Integration for Typesense Search
 * Add this to your admin portal backend (tavvy-admin-portal/server/)
 */

import { searchPlaces, PlaceSearchParams } from './typesense-client';

/**
 * tRPC procedure for place search
 * Add this to your routers
 */
export const searchFsqPlaces = async (input: {
  searchTerm: string;
  userLat?: number;
  userLng?: number;
  userCountry?: string;
  limit?: number;
}) => {
  const { searchTerm, userLat, userLng, userCountry, limit = 50 } = input;

  if (!searchTerm || searchTerm.trim().length === 0) {
    return [];
  }

  try {
    // Use Typesense for search
    const results = await searchPlaces({
      query: searchTerm,
      userLat,
      userLng,
      userCountry,
      radiusKm: 50,
      limit,
    });

    return results;
  } catch (error) {
    console.error('Typesense search error:', error);
    
    // Fallback to PostgreSQL if Typesense fails
    // (Keep your existing PostgreSQL search as backup)
    throw error;
  }
};

/**
 * Example: Update existing search router
 * 
 * In your server/routers.ts or similar:
 */

/*
import { searchPlaces } from './typesense-client';

// Replace existing searchFsqPlaces function with:
export const fsqRouter = router({
  searchPlaces: publicProcedure
    .input(
      z.object({
        searchTerm: z.string(),
        userLat: z.number().optional(),
        userLng: z.number().optional(),
        userCountry: z.string().optional(),
        limit: z.number().optional(),
      })
    )
    .query(async ({ input }) => {
      const results = await searchPlaces({
        query: input.searchTerm,
        userLat: input.userLat,
        userLng: input.userLng,
        userCountry: input.userCountry,
        radiusKm: 50,
        limit: input.limit || 50,
      });
      
      return results;
    }),
});
*/

/**
 * Environment variables to add to your backend:
 * 
 * TYPESENSE_HOST=your-railway-url.railway.app
 * TYPESENSE_PORT=443
 * TYPESENSE_PROTOCOL=https
 * TYPESENSE_API_KEY=231eb42383d0a3a2832f47ec44b817e33692211d9cf2d158f49e5c3e608e6277
 */
