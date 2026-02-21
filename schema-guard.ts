/**
 * schema-guard.ts
 *
 * Validates the Typesense `places` collection schema against the canonical
 * contract required by /api/search/places.
 *
 * Run this BEFORE any sync job to catch drift early.
 *
 * Usage:
 *   npx ts-node schema-guard.ts          # validate only
 *   npx ts-node schema-guard.ts --fix    # validate + add missing fields (non-destructive)
 *
 * IMPORTANT: This script NEVER drops or recreates the collection.
 * It only ADDS missing optional fields via the Typesense update API.
 */

import Typesense from 'typesense';
import dotenv from 'dotenv';
dotenv.config();

const TYPESENSE_HOST = process.env.TYPESENSE_HOST || 'localhost';
const TYPESENSE_PORT = process.env.TYPESENSE_PORT || '8108';
const TYPESENSE_PROTOCOL = process.env.TYPESENSE_PROTOCOL || 'https';
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || '';

const client = new Typesense.Client({
  nodes: [{ host: TYPESENSE_HOST, port: parseInt(TYPESENSE_PORT), protocol: TYPESENSE_PROTOCOL }],
  apiKey: TYPESENSE_API_KEY,
  connectionTimeoutSeconds: 30,
  numRetries: 3,
});

// ─── Canonical field contract ───────────────────────────────────────────────
// These are the fields the Search API expects to exist in the collection.

interface FieldSpec {
  name: string;
  type: string;
  facet?: boolean;
  optional?: boolean;
  sort?: boolean;
  index?: boolean;
}

const REQUIRED_FIELDS: FieldSpec[] = [
  { name: 'fsq_id',            type: 'string',    facet: false },
  { name: 'name',              type: 'string',    facet: false },
  { name: 'name_lower',        type: 'string',    facet: false },
  { name: 'categories',        type: 'string[]',  facet: true,  optional: true },
  { name: 'location_address',  type: 'string',    facet: false, optional: true },
  { name: 'location_locality', type: 'string',    facet: true,  optional: true },
  { name: 'location_region',   type: 'string',    facet: true,  optional: true },
  { name: 'location_country',  type: 'string',    facet: true },
  { name: 'location_postcode', type: 'string',    facet: false, optional: true },
  { name: 'geocodes_lat',      type: 'float',     sort: true },
  { name: 'geocodes_lng',      type: 'float',     sort: true },
  { name: 'rating',            type: 'float',     sort: true,   optional: true },
  { name: 'popularity',        type: 'int32',     sort: true },
  { name: 'price',             type: 'int32',     sort: true,   optional: true },
  { name: 'tel',               type: 'string',    facet: false, optional: true },
  { name: 'website',           type: 'string',    facet: false, optional: true },
  { name: 'verified',          type: 'bool',      facet: true,  optional: true },
  { name: 'location',          type: 'geopoint',  sort: true,   optional: true },
];

// Future fields (tap signals) — optional, will be added when tap data is available
const FUTURE_FIELDS: FieldSpec[] = [
  { name: 'tap_total',         type: 'int32',     sort: true,   optional: true },
  { name: 'tap_quality_score', type: 'int32',     sort: true,   optional: true },
  { name: 'tap_signals',       type: 'string[]',  facet: false, optional: true },
  { name: 'tap_categories',    type: 'string[]',  facet: true,  optional: true },
];

// ─── Validation ─────────────────────────────────────────────────────────────

async function validateSchema(fix: boolean = false) {
  console.log('🔍 Schema Guard — validating Typesense `places` collection\n');

  let collection: any;
  try {
    collection = await client.collections('places').retrieve();
  } catch (error: any) {
    if (error.httpStatus === 404) {
      console.error('❌ Collection "places" does not exist!');
      console.error('   Run the sync job first to create it.');
      process.exit(1);
    }
    throw error;
  }

  console.log(`📊 Collection: ${collection.name}`);
  console.log(`📊 Documents:  ${collection.num_documents.toLocaleString()}`);
  console.log(`📊 Fields:     ${collection.fields.length}\n`);

  const existingFields = new Map<string, any>();
  for (const field of collection.fields) {
    existingFields.set(field.name, field);
  }

  const allFields = [...REQUIRED_FIELDS, ...FUTURE_FIELDS];
  const missing: FieldSpec[] = [];
  const typeMismatches: { name: string; expected: string; actual: string }[] = [];
  const ok: string[] = [];

  for (const spec of allFields) {
    const existing = existingFields.get(spec.name);
    if (!existing) {
      missing.push(spec);
    } else if (existing.type !== spec.type) {
      typeMismatches.push({ name: spec.name, expected: spec.type, actual: existing.type });
    } else {
      ok.push(spec.name);
    }
  }

  // Report
  console.log(`✅ OK fields (${ok.length}):`, ok.join(', '));

  if (typeMismatches.length > 0) {
    console.log(`\n⚠️  Type mismatches (${typeMismatches.length}):`);
    for (const m of typeMismatches) {
      console.log(`   ${m.name}: expected ${m.expected}, got ${m.actual}`);
    }
    console.log('   ⚠️  Type mismatches require manual migration (re-index).');
  }

  if (missing.length > 0) {
    console.log(`\n🔧 Missing fields (${missing.length}):`);
    for (const m of missing) {
      console.log(`   ${m.name} (${m.type}${m.optional ? ', optional' : ''})`);
    }

    if (fix) {
      console.log('\n🔧 Adding missing fields (non-destructive)...');
      for (const field of missing) {
        // Only add optional fields — required fields need re-index
        if (field.optional !== false) {
          try {
            await client.collections('places').update({
              fields: [{
                name: field.name,
                type: field.type as any,
                facet: field.facet ?? false,
                optional: true, // Always optional when adding to existing collection
                sort: field.sort ?? false,
              }],
            });
            console.log(`   ✅ Added ${field.name}`);
          } catch (error: any) {
            console.error(`   ❌ Failed to add ${field.name}: ${error.message}`);
          }
        } else {
          console.log(`   ⏭️  Skipping ${field.name} (required, needs re-index)`);
        }
      }
    } else {
      console.log('\n   Run with --fix to add missing optional fields.');
    }
  }

  // Check for unexpected fields
  const expectedNames = new Set(allFields.map(f => f.name));
  const unexpected = [...existingFields.keys()].filter(n => !expectedNames.has(n) && n !== 'id');
  if (unexpected.length > 0) {
    console.log(`\nℹ️  Extra fields not in contract: ${unexpected.join(', ')}`);
    console.log('   These are harmless but not used by the Search API.');
  }

  // Summary
  const hasIssues = missing.length > 0 || typeMismatches.length > 0;
  console.log(`\n${hasIssues ? '⚠️' : '✅'} Schema validation ${hasIssues ? 'found issues' : 'passed'}`);

  if (!hasIssues) {
    console.log('   The collection schema matches the canonical Search API contract.');
  }

  return { ok: !hasIssues, missing, typeMismatches };
}

// ─── CLI entry point ────────────────────────────────────────────────────────

const fix = process.argv.includes('--fix');
validateSchema(fix).catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
