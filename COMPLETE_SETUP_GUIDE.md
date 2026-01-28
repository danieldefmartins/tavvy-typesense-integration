# Complete Typesense Setup Guide for Tavvy

## 🎯 Goal
Enable fast search across 104M+ places with sub-50ms response times.

---

## 📋 Prerequisites

- Railway account (or any Docker hosting)
- Supabase credentials
- Node.js 18+ installed

---

## 🚀 Step-by-Step Setup

### Step 1: Deploy Typesense to Railway

1. **Go to Railway Dashboard**
   - Visit: https://railway.app/new
   - Click "Deploy from GitHub repo"
   - Select: `danieldefmartins/tavvy-typesense`

2. **Set Environment Variables**
   ```
   TYPESENSE_API_KEY=231eb42383d0a3a2832f47ec44b817e33692211d9cf2d158f49e5c3e608e6277
   PORT=8108
   ```

3. **Generate Public Domain**
   - In Railway dashboard → Settings → Generate Domain
   - Copy the URL (e.g., `https://tavvy-typesense-production.up.railway.app`)

4. **Verify Deployment**
   ```bash
   curl https://your-typesense-url.railway.app/health
   # Should return: {"ok":true}
   ```

---

### Step 2: Install Dependencies

```bash
cd /home/ubuntu/typesense-integration
npm install
```

---

### Step 3: Configure Environment

Create `.env` file:

```bash
# Typesense Configuration
TYPESENSE_HOST=your-typesense-url.railway.app
TYPESENSE_PORT=443
TYPESENSE_PROTOCOL=https
TYPESENSE_API_KEY=231eb42383d0a3a2832f47ec44b817e33692211d9cf2d158f49e5c3e608e6277

# Supabase Configuration
SUPABASE_URL=https://scasgwrikoqdwlwlwcff.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-key
```

---

### Step 4: Initial Data Sync

**Option A: Sync US Places Only (Fastest - ~30M records, ~3 hours)**
```bash
npm run sync:us
```

**Option B: Sync All Places (Slowest - 104M records, ~10 hours)**
```bash
npm run sync:full
```

**Option C: Sync Multiple Countries**
```bash
ts-node sync-service.ts countries US CA GB AU
```

**Recommended:** Start with Option A (US only) to get search working quickly, then sync other countries incrementally.

---

### Step 5: Test Search

```bash
npm run test:search
```

Expected output:
```
✓ Found 10 results in 45ms
First result: Starbucks - Seattle, WA
```

---

### Step 6: Integrate with Backend

#### For Admin Portal (tavvy-admin-portal)

1. **Install Typesense client**
   ```bash
   cd /home/ubuntu/tavvy-admin-portal/server
   npm install typesense
   ```

2. **Copy integration files**
   ```bash
   cp /home/ubuntu/typesense-integration/typesense-client.ts \
      /home/ubuntu/tavvy-admin-portal/server/lib/
   ```

3. **Add environment variables to Railway**
   ```
   TYPESENSE_HOST=your-typesense-url.railway.app
   TYPESENSE_PORT=443
   TYPESENSE_PROTOCOL=https
   TYPESENSE_API_KEY=231eb42383d0a3a2832f47ec44b817e33692211d9cf2d158f49e5c3e608e6277
   ```

4. **Update search API**
   
   In `server/supabaseDb.ts`, replace `searchFsqPlaces` function:

   ```typescript
   import { searchPlaces } from './lib/typesense-client';

   export async function searchFsqPlaces(
     searchTerm: string,
     userLat?: number,
     userLng?: number,
     userCountry?: string
   ) {
     return await searchPlaces({
       query: searchTerm,
       userLat,
       userLng,
       userCountry,
       limit: 50,
     });
   }
   ```

5. **Deploy updated backend**
   ```bash
   git add .
   git commit -m "Integrate Typesense for fast place search"
   git push
   ```

---

### Step 7: Ongoing Maintenance

#### Daily Incremental Sync
Run this daily to sync new/updated places:

```bash
npm run sync:incremental
```

Or set up a cron job:
```bash
0 2 * * * cd /home/ubuntu/typesense-integration && npm run sync:incremental
```

#### Monitor Sync Status
```bash
npm run sync:stats
```

---

## 📊 Performance Expectations

| Search Type | Expected Time | Records Searched |
|-------------|---------------|------------------|
| Simple search | 20-50ms | All indexed |
| Country filtered | 30-60ms | ~30M (US) |
| Geo search (50km) | 40-80ms | ~10K nearby |
| Typo-tolerant | 50-100ms | All indexed |

---

## 🔧 Troubleshooting

### Search returns no results
- Check if data is synced: `npm run sync:stats`
- Verify Typesense is running: `curl https://your-url/health`
- Check environment variables are set correctly

### Sync is slow
- This is normal for 104M records
- Start with US only, then expand
- Run sync during off-peak hours

### Typesense crashes
- Increase Railway memory (upgrade plan)
- Reduce batch size in sync-service.ts
- Check Typesense logs in Railway dashboard

---

## 💰 Cost Estimate

### Railway Hosting
- **Hobby Plan**: $5/month (good for testing)
- **Pro Plan**: $20/month (recommended for production)
- **Scale Plan**: $50/month (for heavy usage)

### Storage
- 104M places ≈ 15-20GB indexed data
- Railway includes storage in plan

### Total Monthly Cost
- **Initial**: $20-50/month
- **At scale**: $50-100/month

---

## 🎉 Success Criteria

✅ Typesense deployed and accessible  
✅ At least 1M places synced  
✅ Search returns results in < 100ms  
✅ Backend integrated and deployed  
✅ Admin portal search working  

---

## 📞 Next Steps After Setup

1. Monitor search performance in production
2. Set up daily incremental sync
3. Gradually sync remaining countries
4. Add search analytics
5. Consider adding autocomplete/suggestions

---

## 🔗 Useful Links

- Typesense Docs: https://typesense.org/docs/
- Railway Docs: https://docs.railway.app/
- GitHub Repo: https://github.com/danieldefmartins/tavvy-typesense
