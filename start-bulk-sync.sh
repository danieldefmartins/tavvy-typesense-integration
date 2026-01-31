#!/bin/bash

echo "🚀 Starting Typesense Bulk Sync Service"
echo "========================================"

# Kill any old sync processes
echo "🛑 Stopping old sync processes..."
pkill -f sync-usa-states-parallel || true
pkill -f sync-countries-parallel || true
pkill -f sync-all-countries || true

# Wait a moment
sleep 2

# Start the new CSV bulk sync
echo "📦 Starting CSV bulk sync..."
npx tsx csv-bulk-sync.ts

echo "✅ Sync process complete!"
