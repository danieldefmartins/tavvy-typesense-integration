# 🚨 CRITICAL: TYPESENSE DATA PROTECTION RULES

**NEVER DELETE OR WIPE TYPESENSE DATA UNDER ANY CIRCUMSTANCES**

---

## ⚠️ ABSOLUTE RULES - NO EXCEPTIONS

### Rule #1: NEVER Delete Collections
```typescript
// ❌ FORBIDDEN - NEVER DO THIS
await client.collections('places').delete();

// ✅ ALLOWED - Always update/modify existing collection
await client.collections('places').update(schema);
```

### Rule #2: NEVER Create New Collections If One Exists
```typescript
// ❌ FORBIDDEN - Check first!
await client.collections().create(schema);

// ✅ REQUIRED - Always check if collection exists
const collections = await client.collections().retrieve();
const exists = collections.find(c => c.name === 'places');
if (!exists) {
  await client.collections().create(schema);
}
```

### Rule #3: ALWAYS Resume, NEVER Restart
```typescript
// ❌ FORBIDDEN - Restarting from scratch
const progress = { completedCountries: [], currentState: null, totalSynced: 0 };

// ✅ REQUIRED - Always load existing progress
const { data: existingProgress } = await supabase
  .from('sync_progress')
  .select('*')
  .eq('sync_type', 'typesense_bulk')
  .single();

const progress = existingProgress?.progress || { completedCountries: [], currentState: null, totalSynced: 0 };
```

### Rule #4: NEVER Truncate or Clear Documents
```typescript
// ❌ FORBIDDEN - Clearing all documents
await client.collections('places').documents().delete({ filter_by: '*' });

// ✅ ALLOWED - Update individual documents
await client.collections('places').documents().upsert(document);
```

---

## 🛡️ WHY THESE RULES EXIST

### The Sync Takes 3-7 Days
- **60+ million places** to sync from Supabase
- **Days of processing time** to complete
- **Cannot afford to restart** - would lose days of work

### Data Is Precious
- Each document represents a real place
- Users depend on search working
- Downtime = broken app experience

### Resume Is Always Possible
- Progress tracked in Supabase `sync_progress` table
- Checkpoint saved every 1000 documents
- Can always resume from last checkpoint

---

## ✅ SAFE OPERATIONS

### Adding Fields to Schema
```typescript
// ✅ SAFE - Adds field without deleting data
await client.collections('places').update({
  fields: [
    ...existingFields,
    { name: 'new_field', type: 'string', optional: true }
  ]
});
```

### Backfilling Data
```typescript
// ✅ SAFE - Updates existing documents
const docs = await client.collections('places').documents().export();
for (const doc of docs) {
  doc.new_field = calculateValue(doc);
  await client.collections('places').documents(doc.id).update(doc);
}
```

### Resuming Sync
```typescript
// ✅ SAFE - Always resumes from checkpoint
const progress = await loadProgressFromSupabase();
// Continue from progress.currentState and progress.totalSynced
```

---

## 🚨 EMERGENCY PROCEDURES

### If Collection Seems Missing
1. **DON'T PANIC** - Check if it actually exists
2. **DON'T CREATE NEW** - Verify with `collections().retrieve()`
3. **CHECK RAILWAY VOLUME** - Data persists across deployments
4. **CHECK SERVER STATUS** - May just be server down, not data lost

### If Sync Appears Stuck
1. **DON'T RESTART FROM ZERO** - Check progress in Supabase
2. **DON'T DELETE COLLECTION** - Just resume from checkpoint
3. **CHECK LOGS** - Identify actual error
4. **FIX ERROR** - Then resume, don't restart

### If Schema Needs Changes
1. **DON'T DELETE COLLECTION** - Use `update()` method
2. **ADD FIELDS AS OPTIONAL** - Backfill later
3. **BACKFILL GRADUALLY** - Update existing docs in batches
4. **VERIFY BEFORE DEPLOY** - Test on small dataset first

---

## 📋 CHECKLIST BEFORE ANY TYPESENSE OPERATION

Before running ANY code that touches Typesense:

- [ ] Does this delete or truncate data? → **FORBIDDEN**
- [ ] Does this create a new collection? → **Check if exists first**
- [ ] Does this restart sync from zero? → **Load progress first**
- [ ] Does this modify schema? → **Use update(), not delete+create**
- [ ] Have I verified data won't be lost? → **Required**

---

## 🔐 PROTECTION MECHANISMS IN PLACE

### 1. Progress Tracking in Supabase
- Table: `sync_progress`
- Checkpoint: Every 1000 documents
- Survives: Railway deployments, container restarts

### 2. Railway Volume Persistence
- Typesense data stored in persistent volume
- Survives: Deployments, restarts, crashes
- Only lost if: Volume explicitly deleted (NEVER DO THIS)

### 3. Resume-Safe Sync Script
- File: `resume-safe-sync.ts`
- Always loads progress before starting
- Never starts from zero

---

## 📞 WHAT TO DO IF UNSURE

**If you're not 100% certain an operation is safe:**

1. **STOP** - Don't execute the code
2. **ASK** - Consult this document
3. **VERIFY** - Check if collection/data exists
4. **TEST** - Try on a small subset first
5. **BACKUP** - Export data before risky operations

**When in doubt, ALWAYS choose to preserve existing data.**

---

## 🎯 GOLDEN RULE

> **"We can always add, update, or resume. We can NEVER recover deleted data without re-syncing for days."**

**PRESERVE. RESUME. NEVER DELETE.**

---

## 📝 VERSION HISTORY

- **Feb 4, 2026** - Created after accidental collection recreation incident
- **Purpose:** Ensure no future data loss from sync operations

---

**This document is CRITICAL. Read it before ANY Typesense operation.**
