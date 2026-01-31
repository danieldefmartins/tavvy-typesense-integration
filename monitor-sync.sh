#!/bin/bash
LOG_FILE="/home/ubuntu/tavvy-typesense-integration/usa-sync-final.log"
MONITOR_LOG="/home/ubuntu/tavvy-typesense-integration/monitor.log"

echo "=== Sync Monitor Started: $(date) ===" >> $MONITOR_LOG

while true; do
  # Check if process is still running
  if pgrep -f "tsx sync-service.ts countries US" > /dev/null; then
    # Get last line with progress
    PROGRESS=$(tail -1 $LOG_FILE | grep "Synced" || echo "Running...")
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $PROGRESS" >> $MONITOR_LOG
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $PROGRESS"
  else
    # Check if completed successfully
    if tail -20 $LOG_FILE | grep -q "Sync complete"; then
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✓ USA sync completed successfully!" >> $MONITOR_LOG
      echo "✓ USA sync completed successfully!"
      exit 0
    else
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✗ Sync process stopped unexpectedly" >> $MONITOR_LOG
      echo "✗ Sync process stopped unexpectedly"
      exit 1
    fi
  fi
  
  sleep 300  # Check every 5 minutes
done
