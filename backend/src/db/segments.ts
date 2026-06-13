import { getDb, FieldValue } from './firebase-admin';
import { v4 as uuidv4 } from 'uuid';

export interface SegmentFilters {
  minTotalSpent?: number;
  maxTotalSpent?: number;
  minDaysSinceLastOrder?: number;
  maxDaysSinceLastOrder?: number;
  minOrderCount?: number;
  maxOrderCount?: number;
  cities?: string[];
  gender?: string;
  tags?: string[];
}

export type RuleField = 'totalSpent' | 'orderCount' | 'daysSinceLastOrder' | 'city' | 'gender';
export type RuleOp = '>' | '>=' | '<' | '<=' | '==' | 'in';

export interface RuleCondition {
  field: RuleField;
  op: RuleOp;
  value: number | string | string[];
}

export interface RuleFilters {
  logic: 'AND' | 'OR';
  conditions: RuleCondition[];
}

export type AnyFilters = SegmentFilters | RuleFilters;

function isRuleFilters(f: AnyFilters): f is RuleFilters {
  return Array.isArray((f as RuleFilters).conditions);
}

// Legacy min/max shape (used by the AI tools) → condition list, so one
// evaluator covers both the rule builder and the chat agent
export function legacyToConditions(f: SegmentFilters): RuleCondition[] {
  const conds: RuleCondition[] = [];
  if (f.minTotalSpent !== undefined) conds.push({ field: 'totalSpent', op: '>=', value: f.minTotalSpent });
  if (f.maxTotalSpent !== undefined) conds.push({ field: 'totalSpent', op: '<=', value: f.maxTotalSpent });
  if (f.minOrderCount !== undefined) conds.push({ field: 'orderCount', op: '>=', value: f.minOrderCount });
  if (f.maxOrderCount !== undefined) conds.push({ field: 'orderCount', op: '<=', value: f.maxOrderCount });
  if (f.minDaysSinceLastOrder !== undefined) conds.push({ field: 'daysSinceLastOrder', op: '>=', value: f.minDaysSinceLastOrder });
  if (f.maxDaysSinceLastOrder !== undefined) conds.push({ field: 'daysSinceLastOrder', op: '<=', value: f.maxDaysSinceLastOrder });
  if (f.gender) conds.push({ field: 'gender', op: '==', value: f.gender });
  if (f.cities?.length) conds.push({ field: 'city', op: 'in', value: f.cities });
  return conds;
}

function matchesCondition(data: FirebaseFirestore.DocumentData, cond: RuleCondition): boolean {
  const raw = data[cond.field];
  switch (cond.op) {
    case '>':  return Number(raw ?? 0) > Number(cond.value);
    case '>=': return Number(raw ?? 0) >= Number(cond.value);
    case '<':  return Number(raw ?? 0) < Number(cond.value);
    case '<=': return Number(raw ?? 0) <= Number(cond.value);
    case '==': return String(raw ?? '').toLowerCase() === String(cond.value).toLowerCase();
    case 'in': {
      const list = Array.isArray(cond.value) ? cond.value : [cond.value];
      return list.map(v => String(v).toLowerCase()).includes(String(raw ?? '').toLowerCase());
    }
    default: return false;
  }
}

// In-process cache of the customer collection. Segmentation evaluates rule trees in memory,
// so it needs the whole set — but re-reading 1k docs on every preview / create / launch
// (and 3× in suggest_opportunities) burns Firestore reads fast. Caching it for a short TTL,
// invalidated on ingest, turns "1k reads per segment op" into ~1k reads per minute — which
// keeps the app comfortably inside the Firestore free-tier daily read quota. At scale this
// becomes a shared cache / materialized view; the in-memory eval logic is unchanged.
let customerCache: { docs: FirebaseFirestore.QueryDocumentSnapshot[]; at: number } | null = null;
const CUSTOMER_CACHE_TTL = 60_000; // 60s

async function getAllCustomers(): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  if (customerCache && Date.now() - customerCache.at < CUSTOMER_CACHE_TTL) {
    return customerCache.docs;
  }
  const snap = await getDb().collection('customers').get();
  customerCache = { docs: snap.docs, at: Date.now() };
  return snap.docs;
}

/** Drop the cache so freshly ingested customers/aggregates are reflected immediately. */
export function invalidateCustomerCache() {
  customerCache = null;
}

export async function queryCustomers(filters: AnyFilters): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  const snapshot = { docs: await getAllCustomers() };

  let logic: 'AND' | 'OR' = 'AND';
  let conditions: RuleCondition[];
  let legacyTags: string[] | undefined;

  if (isRuleFilters(filters)) {
    logic = filters.logic === 'OR' ? 'OR' : 'AND';
    conditions = filters.conditions;
  } else {
    conditions = legacyToConditions(filters);
    legacyTags = filters.tags;
  }

  let docs = snapshot.docs;

  if (conditions.length > 0) {
    docs = docs.filter(d => {
      const data = d.data();
      return logic === 'AND'
        ? conditions.every(c => matchesCondition(data, c))
        : conditions.some(c => matchesCondition(data, c));
    });
  }

  if (legacyTags?.length) {
    docs = docs.filter(d => {
      const customerTags: string[] = d.data().tags ?? [];
      return legacyTags!.some(t => customerTags.includes(t));
    });
  }

  return docs;
}

export async function createSegment(name: string, description: string, filters: AnyFilters, createdByAi = true) {
  const db = getDb();
  const docs = await queryCustomers(filters);
  const samples = docs.slice(0, 5).map(d => ({ id: d.id, name: d.data().name, city: d.data().city }));

  const segmentId = uuidv4();
  await db.collection('segments').doc(segmentId).set({
    id: segmentId,
    name,
    description: description ?? '',
    filterJson: JSON.stringify(filters),
    customerCount: docs.length,
    createdByAi,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { segmentId, customerCount: docs.length, samples };
}

export async function getSegmentCustomers(segmentId: string) {
  const db = getDb();
  const segDoc = await db.collection('segments').doc(segmentId).get();
  if (!segDoc.exists) throw new Error(`Segment ${segmentId} not found`);
  const filters: AnyFilters = JSON.parse(segDoc.data()!.filterJson);
  return queryCustomers(filters);
}
