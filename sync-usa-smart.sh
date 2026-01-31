#!/bin/bash

# Smart USA sync: Small states first, large states split by locality

cd /home/ubuntu/tavvy-typesense-integration

# Create logs directory
mkdir -p logs

# Load environment variables
source .env
export $(cat .env | xargs)

echo "🇺🇸 Starting SMART USA state sync..."
echo "📊 Strategy: Small states first, then split large states"
echo ""

# Batch 1: Smallest states (quick wins)
echo "🔷 Batch 1: Smallest states (WY, VT, AK, ND, SD, DE, RI, MT)"
npx tsx sync-usa-by-state.ts WY > logs/sync-WY.log 2>&1 &
npx tsx sync-usa-by-state.ts VT > logs/sync-VT.log 2>&1 &
npx tsx sync-usa-by-state.ts AK > logs/sync-AK.log 2>&1 &
npx tsx sync-usa-by-state.ts ND > logs/sync-ND.log 2>&1 &
npx tsx sync-usa-by-state.ts SD > logs/sync-SD.log 2>&1 &
npx tsx sync-usa-by-state.ts DE > logs/sync-DE.log 2>&1 &
npx tsx sync-usa-by-state.ts RI > logs/sync-RI.log 2>&1 &
npx tsx sync-usa-by-state.ts MT > logs/sync-MT.log 2>&1 &
wait
echo "✅ Batch 1 complete"
echo ""

# Batch 2: Small states
echo "⚪ Batch 2: Small states (ME, NH, HI, ID, WV, NE, NM)"
npx tsx sync-usa-by-state.ts ME > logs/sync-ME.log 2>&1 &
npx tsx sync-usa-by-state.ts NH > logs/sync-NH.log 2>&1 &
npx tsx sync-usa-by-state.ts HI > logs/sync-HI.log 2>&1 &
npx tsx sync-usa-by-state.ts ID > logs/sync-ID.log 2>&1 &
npx tsx sync-usa-by-state.ts WV > logs/sync-WV.log 2>&1 &
npx tsx sync-usa-by-state.ts NE > logs/sync-NE.log 2>&1 &
npx tsx sync-usa-by-state.ts NM > logs/sync-NM.log 2>&1 &
wait
echo "✅ Batch 2 complete"
echo ""

# Batch 3: Small-medium states
echo "🟤 Batch 3: Small-medium states (KS, MS, AR, NV, IA, UT)"
npx tsx sync-usa-by-state.ts KS > logs/sync-KS.log 2>&1 &
npx tsx sync-usa-by-state.ts MS > logs/sync-MS.log 2>&1 &
npx tsx sync-usa-by-state.ts AR > logs/sync-AR.log 2>&1 &
npx tsx sync-usa-by-state.ts NV > logs/sync-NV.log 2>&1 &
npx tsx sync-usa-by-state.ts IA > logs/sync-IA.log 2>&1 &
npx tsx sync-usa-by-state.ts UT > logs/sync-UT.log 2>&1 &
wait
echo "✅ Batch 3 complete"
echo ""

# Batch 4: Medium states
echo "🟣 Batch 4: Medium states (CT, OK, OR, KY, LA, AL)"
npx tsx sync-usa-by-state.ts CT > logs/sync-CT.log 2>&1 &
npx tsx sync-usa-by-state.ts OK > logs/sync-OK.log 2>&1 &
npx tsx sync-usa-by-state.ts OR > logs/sync-OR.log 2>&1 &
npx tsx sync-usa-by-state.ts KY > logs/sync-KY.log 2>&1 &
npx tsx sync-usa-by-state.ts LA > logs/sync-LA.log 2>&1 &
npx tsx sync-usa-by-state.ts AL > logs/sync-AL.log 2>&1 &
wait
echo "✅ Batch 4 complete"
echo ""

# Batch 5: Medium states
echo "🔴 Batch 5: Medium states (SC, MN, CO, WI, MD, MO)"
npx tsx sync-usa-by-state.ts SC > logs/sync-SC.log 2>&1 &
npx tsx sync-usa-by-state.ts MN > logs/sync-MN.log 2>&1 &
npx tsx sync-usa-by-state.ts CO > logs/sync-CO.log 2>&1 &
npx tsx sync-usa-by-state.ts WI > logs/sync-WI.log 2>&1 &
npx tsx sync-usa-by-state.ts MD > logs/sync-MD.log 2>&1 &
npx tsx sync-usa-by-state.ts MO > logs/sync-MO.log 2>&1 &
wait
echo "✅ Batch 5 complete"
echo ""

# Batch 6: Medium states
echo "🟠 Batch 6: Medium states (IN, TN, MA, AZ, WA, VA)"
npx tsx sync-usa-by-state.ts IN > logs/sync-IN.log 2>&1 &
npx tsx sync-usa-by-state.ts TN > logs/sync-TN.log 2>&1 &
npx tsx sync-usa-by-state.ts MA > logs/sync-MA.log 2>&1 &
npx tsx sync-usa-by-state.ts AZ > logs/sync-AZ.log 2>&1 &
npx tsx sync-usa-by-state.ts WA > logs/sync-WA.log 2>&1 &
npx tsx sync-usa-by-state.ts VA > logs/sync-VA.log 2>&1 &
wait
echo "✅ Batch 6 complete"
echo ""

# Batch 7: Larger states
echo "🟡 Batch 7: Larger states (NJ, MI, NC, GA, OH)"
npx tsx sync-usa-by-state.ts NJ > logs/sync-NJ.log 2>&1 &
npx tsx sync-usa-by-state.ts MI > logs/sync-MI.log 2>&1 &
npx tsx sync-usa-by-state.ts NC > logs/sync-NC.log 2>&1 &
npx tsx sync-usa-by-state.ts GA > logs/sync-GA.log 2>&1 &
npx tsx sync-usa-by-state.ts OH > logs/sync-OH.log 2>&1 &
wait
echo "✅ Batch 7 complete"
echo ""

# Batch 8: Large state (PA, IL)
echo "🟢 Batch 8: Large states (PA, IL)"
npx tsx sync-usa-by-state.ts PA > logs/sync-PA.log 2>&1 &
npx tsx sync-usa-by-state.ts IL > logs/sync-IL.log 2>&1 &
wait
echo "✅ Batch 8 complete"
echo ""

# Note: CA, TX, FL, NY will need to be split by locality
echo "⚠️  Large states (CA, TX, FL, NY) need to be synced separately with locality splits"
echo "    Run: ./sync-large-state.sh CA"
echo "    Run: ./sync-large-state.sh TX"
echo "    Run: ./sync-large-state.sh FL"
echo "    Run: ./sync-large-state.sh NY"

echo ""
echo "🎉 SMALL/MEDIUM STATE SYNC COMPLETE!"
echo "📊 Check individual state logs in logs/ directory"
