#!/bin/sh

echo "🚀 Starting Typesense Bulk Sync Service"
echo "========================================"

# Kill any old sync processes
echo "🛑 Stopping old sync processes..."
pkill -f sync-usa-states-parallel || true
pkill -f sync-countries-parallel || true
pkill -f sync-all-countries || true

# Wait a moment
sleep 2

# Start the resume-safe sync
echo "📦 Starting resume-safe sync..."
npx tsx resume-safe-sync.ts

echo "✅ Sync process complete!"
