#!/bin/bash

# Start USA State-by-State Sync on Railway
# This script runs all 46 small/medium states in parallel

echo "🇺🇸 Starting USA State-by-State Sync on Railway"
echo "================================================"
echo ""
echo "📊 Syncing 46 states in parallel"
echo "⚠️  Excluding: CA, TX, FL, NY (too large, need separate handling)"
echo ""

# Create logs directory
mkdir -p logs

# List of states to sync (excluding CA, TX, FL, NY)
STATES=(
  "AL" "AK" "AZ" "AR" "CO" "CT" "DE" "GA" "HI" "ID"
  "IL" "IN" "IA" "KS" "KY" "LA" "ME" "MD" "MA" "MI"
  "MN" "MS" "MO" "MT" "NE" "NV" "NH" "NJ" "NM" "NC"
  "ND" "OH" "OK" "OR" "PA" "RI" "SC" "SD" "TN" "UT"
  "VT" "VA" "WA" "WV" "WI" "WY"
)

# Start all states in parallel
for STATE in "${STATES[@]}"; do
  echo "🚀 Starting sync for $STATE..."
  npx tsx sync-usa-by-state.ts "$STATE" > "logs/sync-$STATE.log" 2>&1 &
done

echo ""
echo "✅ All 46 states started!"
echo "📊 Monitor logs in Railway dashboard"
echo ""

# Wait for all background processes to complete
wait

echo ""
echo "🎉 USA SYNC COMPLETE!"
echo "📊 Check logs for individual state results"
