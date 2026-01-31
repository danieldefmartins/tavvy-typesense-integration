#!/bin/bash

# Parallel USA sync: All 46 states at once (excluding CA, TX, FL, NY)

cd /home/ubuntu/tavvy-typesense-integration

# Create logs directory
mkdir -p logs

# Load environment variables
source .env
export $(cat .env | xargs)

echo "🇺🇸 Starting PARALLEL USA state sync..."
echo "📊 Syncing 46 states simultaneously"
echo "⚠️  Excluding: CA, TX, FL, NY (will be split separately)"
echo ""

# Launch all 46 states in parallel
npx tsx sync-usa-by-state.ts AL > logs/sync-AL.log 2>&1 &
npx tsx sync-usa-by-state.ts AK > logs/sync-AK.log 2>&1 &
npx tsx sync-usa-by-state.ts AZ > logs/sync-AZ.log 2>&1 &
npx tsx sync-usa-by-state.ts AR > logs/sync-AR.log 2>&1 &
npx tsx sync-usa-by-state.ts CO > logs/sync-CO.log 2>&1 &
npx tsx sync-usa-by-state.ts CT > logs/sync-CT.log 2>&1 &
npx tsx sync-usa-by-state.ts DE > logs/sync-DE.log 2>&1 &
npx tsx sync-usa-by-state.ts GA > logs/sync-GA.log 2>&1 &
npx tsx sync-usa-by-state.ts HI > logs/sync-HI.log 2>&1 &
npx tsx sync-usa-by-state.ts ID > logs/sync-ID.log 2>&1 &
npx tsx sync-usa-by-state.ts IL > logs/sync-IL.log 2>&1 &
npx tsx sync-usa-by-state.ts IN > logs/sync-IN.log 2>&1 &
npx tsx sync-usa-by-state.ts IA > logs/sync-IA.log 2>&1 &
npx tsx sync-usa-by-state.ts KS > logs/sync-KS.log 2>&1 &
npx tsx sync-usa-by-state.ts KY > logs/sync-KY.log 2>&1 &
npx tsx sync-usa-by-state.ts LA > logs/sync-LA.log 2>&1 &
npx tsx sync-usa-by-state.ts ME > logs/sync-ME.log 2>&1 &
npx tsx sync-usa-by-state.ts MD > logs/sync-MD.log 2>&1 &
npx tsx sync-usa-by-state.ts MA > logs/sync-MA.log 2>&1 &
npx tsx sync-usa-by-state.ts MI > logs/sync-MI.log 2>&1 &
npx tsx sync-usa-by-state.ts MN > logs/sync-MN.log 2>&1 &
npx tsx sync-usa-by-state.ts MS > logs/sync-MS.log 2>&1 &
npx tsx sync-usa-by-state.ts MO > logs/sync-MO.log 2>&1 &
npx tsx sync-usa-by-state.ts MT > logs/sync-MT.log 2>&1 &
npx tsx sync-usa-by-state.ts NE > logs/sync-NE.log 2>&1 &
npx tsx sync-usa-by-state.ts NV > logs/sync-NV.log 2>&1 &
npx tsx sync-usa-by-state.ts NH > logs/sync-NH.log 2>&1 &
npx tsx sync-usa-by-state.ts NJ > logs/sync-NJ.log 2>&1 &
npx tsx sync-usa-by-state.ts NM > logs/sync-NM.log 2>&1 &
npx tsx sync-usa-by-state.ts NC > logs/sync-NC.log 2>&1 &
npx tsx sync-usa-by-state.ts ND > logs/sync-ND.log 2>&1 &
npx tsx sync-usa-by-state.ts OH > logs/sync-OH.log 2>&1 &
npx tsx sync-usa-by-state.ts OK > logs/sync-OK.log 2>&1 &
npx tsx sync-usa-by-state.ts OR > logs/sync-OR.log 2>&1 &
npx tsx sync-usa-by-state.ts PA > logs/sync-PA.log 2>&1 &
npx tsx sync-usa-by-state.ts RI > logs/sync-RI.log 2>&1 &
npx tsx sync-usa-by-state.ts SC > logs/sync-SC.log 2>&1 &
npx tsx sync-usa-by-state.ts SD > logs/sync-SD.log 2>&1 &
npx tsx sync-usa-by-state.ts TN > logs/sync-TN.log 2>&1 &
npx tsx sync-usa-by-state.ts UT > logs/sync-UT.log 2>&1 &
npx tsx sync-usa-by-state.ts VT > logs/sync-VT.log 2>&1 &
npx tsx sync-usa-by-state.ts VA > logs/sync-VA.log 2>&1 &
npx tsx sync-usa-by-state.ts WA > logs/sync-WA.log 2>&1 &
npx tsx sync-usa-by-state.ts WV > logs/sync-WV.log 2>&1 &
npx tsx sync-usa-by-state.ts WI > logs/sync-WI.log 2>&1 &
npx tsx sync-usa-by-state.ts WY > logs/sync-WY.log 2>&1 &

echo "⏳ All 46 states syncing in parallel..."
echo "📊 Monitor progress: tail -f logs/sync-*.log"
echo ""

# Wait for all to complete
wait

echo ""
echo "🎉 46-STATE SYNC COMPLETE!"
echo ""
echo "📊 Summary:"
grep "complete!" logs/sync-*.log | wc -l | xargs echo "  States completed:"
echo ""
echo "⚠️  Next: Sync large states with locality splits"
echo "    CA, TX, FL, NY need separate handling"
