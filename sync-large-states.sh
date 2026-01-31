#!/bin/bash

# Sync the 4 largest states by locality to avoid timeouts

cd /home/ubuntu/tavvy-typesense-integration

# Create logs directory
mkdir -p logs

# Load environment variables
source .env
export $(cat .env | xargs)

echo "🏛️ Starting LARGE STATE sync (CA, TX, FL, NY)"
echo "📊 Strategy: Split by locality to avoid timeouts"
echo "⏳ This will take several hours..."
echo ""

# Launch all 4 large states in parallel
echo "🔵 Starting California..."
npx tsx sync-large-state-by-locality.ts CA > logs/sync-CA-locality.log 2>&1 &
CA_PID=$!

echo "🔵 Starting Texas..."
npx tsx sync-large-state-by-locality.ts TX > logs/sync-TX-locality.log 2>&1 &
TX_PID=$!

echo "🔵 Starting Florida..."
npx tsx sync-large-state-by-locality.ts FL > logs/sync-FL-locality.log 2>&1 &
FL_PID=$!

echo "🔵 Starting New York..."
npx tsx sync-large-state-by-locality.ts NY > logs/sync-NY-locality.log 2>&1 &
NY_PID=$!

echo ""
echo "✅ All 4 large states syncing in parallel"
echo ""
echo "📊 Monitor progress:"
echo "  CA: tail -f logs/sync-CA-locality.log"
echo "  TX: tail -f logs/sync-TX-locality.log"
echo "  FL: tail -f logs/sync-FL-locality.log"
echo "  NY: tail -f logs/sync-NY-locality.log"
echo ""
echo "⏳ Waiting for all to complete..."

# Wait for all to finish
wait $CA_PID
echo "✅ California complete!"

wait $TX_PID
echo "✅ Texas complete!"

wait $FL_PID
echo "✅ Florida complete!"

wait $NY_PID
echo "✅ New York complete!"

echo ""
echo "🎉 ALL LARGE STATES COMPLETE!"
echo ""
echo "📊 Summary:"
grep "COMPLETE!" logs/sync-*-locality.log
