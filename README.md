# Tavvy Typesense Integration

**⚠️ CRITICAL: Before making ANY changes, read [DO_NOT_WIPE_TYPESENSE_SYNC.md](../projects/tavvy-5da2b47e/DO_NOT_WIPE_TYPESENSE_SYNC.md)**

## Overview

This service syncs places from Supabase (`fsq_places_raw`) to Typesense for fast search.

## Key Facts

- **Total places:** 65,686,201
- **Sync is resumable** - Never wipe and restart
- **Uses unique IDs** - No duplicates in Typesense
- **Progress tracked** in Supabase `sync_progress` table

## Current Status (as of Feb 4, 2026)

- **Completed:** AL, AK, AZ, AR, EC
- **In Progress:** CA (515K), NL (379K)
- **Speed:** ~150-200 docs/second
- **Geo-search:** ✅ Working with `location` geopoint field

## Important Files

- `resume-safe-sync.ts` - Main sync logic (resumable)
- `typesense-client.ts` - Typesense operations
- `sync_progress` table in Supabase - Tracks state

## Making Changes

### Schema Changes
```typescript
// ✅ DO: Update existing collection
await client.collections("places").update({
  fields: [/* add new field */]
});

// ❌ DON'T: Delete and recreate
await client.collections("places").delete(); // NEVER DO THIS!
```

### Code Changes
1. Make changes to `resume-safe-sync.ts` or `typesense-client.ts`
2. Commit and push to GitHub
3. Railway auto-deploys
4. Sync resumes from last checkpoint

### Verifying Progress
```typescript
// Check Typesense count
const collection = await client.collections("places").retrieve();
console.log(collection.num_documents);

// Check Supabase progress
SELECT progress FROM sync_progress WHERE sync_type = 'typesense_bulk';
```

## Recent Changes (Feb 4, 2026)

1. ✅ Added `location` geopoint field for geo-radius search
2. ✅ Optimized batch sizes (2x speed increase)
3. ✅ Fixed double-counting bug in progress tracking
4. ✅ Added comprehensive documentation

## Emergency Contacts

- **Primary:** Daniel de Martins
- **Documentation:** See `/home/ubuntu/projects/tavvy-5da2b47e/`

**Remember: The sync takes 5-7 days to complete. Never restart it.**
