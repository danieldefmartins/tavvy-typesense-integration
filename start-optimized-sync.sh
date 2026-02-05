#!/bin/bash

# ============================================
# OPTIMIZED Typesense Sync Starter
# ============================================
# 
# SAFETY: This script NEVER deletes data
# - Always resumes from last checkpoint
# - Progress saved to Supabase
# - Uses upsert (safe to re-run)
#
# PERFORMANCE: 2-3x faster than original
# - Parallel state/country processing
# - Larger batch sizes
# - Adaptive delays
# - Prefetching
# ============================================

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  Starting OPTIMIZED Typesense Sync                         ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check environment variables
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
  echo "❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set"
  exit 1
fi

if [ -z "$TYPESENSE_HOST" ] || [ -z "$TYPESENSE_API_KEY" ]; then
  echo "❌ Error: TYPESENSE_HOST and TYPESENSE_API_KEY must be set"
  exit 1
fi

echo "✅ Environment variables configured"
echo "   TYPESENSE_HOST: $TYPESENSE_HOST"
echo "   SUPABASE_URL: ${SUPABASE_URL:0:30}..."
echo ""

# Run the optimized sync
echo "🚀 Starting optimized sync..."
echo ""

npx ts-node resume-safe-sync-optimized.ts 2>&1 | tee optimized-sync.log

echo ""
echo "✅ Sync completed. Log saved to optimized-sync.log"
