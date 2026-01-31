#!/bin/bash

# Sync USA states in parallel batches to speed up the process

cd /home/ubuntu/tavvy-typesense-integration

# Load environment variables
source .env
export $(cat .env | xargs)

echo "🇺🇸 Starting parallel USA state sync..."
echo "📊 Syncing 50 states in batches of 10"

# Batch 1: Large states (CA, TX, FL, NY, PA)
echo ""
echo "🔵 Batch 1: Large states"
npx tsx sync-usa-by-state.ts CA > logs/sync-CA.log 2>&1 &
npx tsx sync-usa-by-state.ts TX > logs/sync-TX.log 2>&1 &
npx tsx sync-usa-by-state.ts FL > logs/sync-FL.log 2>&1 &
npx tsx sync-usa-by-state.ts NY > logs/sync-NY.log 2>&1 &
npx tsx sync-usa-by-state.ts PA > logs/sync-PA.log 2>&1 &

# Wait for batch 1 to complete
wait
echo "✅ Batch 1 complete"

# Batch 2: Medium states (IL, OH, GA, NC, MI)
echo ""
echo "🟢 Batch 2: Medium states"
npx tsx sync-usa-by-state.ts IL > logs/sync-IL.log 2>&1 &
npx tsx sync-usa-by-state.ts OH > logs/sync-OH.log 2>&1 &
npx tsx sync-usa-by-state.ts GA > logs/sync-GA.log 2>&1 &
npx tsx sync-usa-by-state.ts NC > logs/sync-NC.log 2>&1 &
npx tsx sync-usa-by-state.ts MI > logs/sync-MI.log 2>&1 &

wait
echo "✅ Batch 2 complete"

# Batch 3: Medium states (NJ, VA, WA, AZ, MA)
echo ""
echo "🟡 Batch 3: Medium states"
npx tsx sync-usa-by-state.ts NJ > logs/sync-NJ.log 2>&1 &
npx tsx sync-usa-by-state.ts VA > logs/sync-VA.log 2>&1 &
npx tsx sync-usa-by-state.ts WA > logs/sync-WA.log 2>&1 &
npx tsx sync-usa-by-state.ts AZ > logs/sync-AZ.log 2>&1 &
npx tsx sync-usa-by-state.ts MA > logs/sync-MA.log 2>&1 &

wait
echo "✅ Batch 3 complete"

# Batch 4: Smaller states (TN, IN, MO, MD, WI)
echo ""
echo "🟠 Batch 4: Smaller states"
npx tsx sync-usa-by-state.ts TN > logs/sync-TN.log 2>&1 &
npx tsx sync-usa-by-state.ts IN > logs/sync-IN.log 2>&1 &
npx tsx sync-usa-by-state.ts MO > logs/sync-MO.log 2>&1 &
npx tsx sync-usa-by-state.ts MD > logs/sync-MD.log 2>&1 &
npx tsx sync-usa-by-state.ts WI > logs/sync-WI.log 2>&1 &

wait
echo "✅ Batch 4 complete"

# Batch 5: Smaller states (CO, MN, SC, AL, LA)
echo ""
echo "🔴 Batch 5: Smaller states"
npx tsx sync-usa-by-state.ts CO > logs/sync-CO.log 2>&1 &
npx tsx sync-usa-by-state.ts MN > logs/sync-MN.log 2>&1 &
npx tsx sync-usa-by-state.ts SC > logs/sync-SC.log 2>&1 &
npx tsx sync-usa-by-state.ts AL > logs/sync-AL.log 2>&1 &
npx tsx sync-usa-by-state.ts LA > logs/sync-LA.log 2>&1 &

wait
echo "✅ Batch 5 complete"

# Batch 6: Smaller states (KY, OR, OK, CT, UT)
echo ""
echo "🟣 Batch 6: Smaller states"
npx tsx sync-usa-by-state.ts KY > logs/sync-KY.log 2>&1 &
npx tsx sync-usa-by-state.ts OR > logs/sync-OR.log 2>&1 &
npx tsx sync-usa-by-state.ts OK > logs/sync-OK.log 2>&1 &
npx tsx sync-usa-by-state.ts CT > logs/sync-CT.log 2>&1 &
npx tsx sync-usa-by-state.ts UT > logs/sync-UT.log 2>&1 &

wait
echo "✅ Batch 6 complete"

# Batch 7: Smaller states (IA, NV, AR, MS, KS)
echo ""
echo "🟤 Batch 7: Smaller states"
npx tsx sync-usa-by-state.ts IA > logs/sync-IA.log 2>&1 &
npx tsx sync-usa-by-state.ts NV > logs/sync-NV.log 2>&1 &
npx tsx sync-usa-by-state.ts AR > logs/sync-AR.log 2>&1 &
npx tsx sync-usa-by-state.ts MS > logs/sync-MS.log 2>&1 &
npx tsx sync-usa-by-state.ts KS > logs/sync-KS.log 2>&1 &

wait
echo "✅ Batch 7 complete"

# Batch 8: Smaller states (NM, NE, WV, ID, HI)
echo ""
echo "⚫ Batch 8: Smaller states"
npx tsx sync-usa-by-state.ts NM > logs/sync-NM.log 2>&1 &
npx tsx sync-usa-by-state.ts NE > logs/sync-NE.log 2>&1 &
npx tsx sync-usa-by-state.ts WV > logs/sync-WV.log 2>&1 &
npx tsx sync-usa-by-state.ts ID > logs/sync-ID.log 2>&1 &
npx tsx sync-usa-by-state.ts HI > logs/sync-HI.log 2>&1 &

wait
echo "✅ Batch 8 complete"

# Batch 9: Smaller states (NH, ME, MT, RI, DE)
echo ""
echo "⚪ Batch 9: Smaller states"
npx tsx sync-usa-by-state.ts NH > logs/sync-NH.log 2>&1 &
npx tsx sync-usa-by-state.ts ME > logs/sync-ME.log 2>&1 &
npx tsx sync-usa-by-state.ts MT > logs/sync-MT.log 2>&1 &
npx tsx sync-usa-by-state.ts RI > logs/sync-RI.log 2>&1 &
npx tsx sync-usa-by-state.ts DE > logs/sync-DE.log 2>&1 &

wait
echo "✅ Batch 9 complete"

# Batch 10: Smallest states (SD, ND, AK, VT, WY)
echo ""
echo "🔷 Batch 10: Smallest states"
npx tsx sync-usa-by-state.ts SD > logs/sync-SD.log 2>&1 &
npx tsx sync-usa-by-state.ts ND > logs/sync-ND.log 2>&1 &
npx tsx sync-usa-by-state.ts AK > logs/sync-AK.log 2>&1 &
npx tsx sync-usa-by-state.ts VT > logs/sync-VT.log 2>&1 &
npx tsx sync-usa-by-state.ts WY > logs/sync-WY.log 2>&1 &

wait
echo "✅ Batch 10 complete"

echo ""
echo "🎉 USA STATE-BY-STATE SYNC COMPLETE!"
echo "📊 Check individual state logs in logs/ directory"
