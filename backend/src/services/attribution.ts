import { getDb, FieldValue } from '../db/firebase-admin';
import { logActivity } from './activity';

const ATTRIBUTION_WINDOW_MS = 7 * 86_400_000; // 7 days
// Prefer the strongest signal of intent when crediting a conversion.
const ENGAGEMENT_RANK: Record<string, number> = { clicked: 4, read: 3, opened: 2, delivered: 1 };

/**
 * Last-touch attribution: when a customer places an order, credit it to their most-engaged
 * communication within the attribution window. Single-field Firestore query (no composite
 * index) + in-memory ranking, matching how segmentation is done elsewhere. Idempotent: a
 * given communication can earn at most one conversion (doc id `${commId}_converted`), so
 * re-ingesting orders never double-counts revenue.
 */
export async function attributeOrder(customerId: string, amount: number, orderId: string) {
  const db = getDb();
  const snap = await db.collection('communications').where('customerId', '==', customerId).get();
  if (snap.empty) return null;

  const now = Date.now();
  let best: { commId: string; campaignId: string; rank: number; ts: number; status: string } | null = null;

  for (const d of snap.docs) {
    const data = d.data();
    const rank = ENGAGEMENT_RANK[data.status];
    if (!rank || !data.campaignId) continue;
    const created = data.createdAt?.toMillis?.() ?? 0;
    if (created && now - created > ATTRIBUTION_WINDOW_MS) continue;
    if (!best || rank > best.rank || (rank === best.rank && created > best.ts)) {
      best = { commId: d.id, campaignId: data.campaignId, rank, ts: created, status: data.status };
    }
  }
  if (!best) return null;

  // Idempotency guard: one conversion credit per communication.
  const eventRef = db.collection('comm_events').doc(`${best.commId}_converted`);
  if ((await eventRef.get()).exists) return null;

  const batch = db.batch();
  batch.set(eventRef, {
    id: `${best.commId}_converted`,
    commId: best.commId,
    eventType: 'converted',
    metadata: { orderId, amount, attributedFrom: best.status },
    timestamp: new Date().toISOString(),
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.update(db.collection('communications').doc(best.commId), { converted: true });
  batch.update(db.collection('campaigns').doc(best.campaignId), {
    'stats.converted': FieldValue.increment(1),
    'stats.revenue': FieldValue.increment(amount),
  });
  await batch.commit();

  await logActivity({
    actor: 'system',
    action: 'Attributed revenue',
    detail: `₹${amount.toLocaleString()} order credited to a campaign (customer had ${best.status} the message)`,
    campaignId: best.campaignId,
  });

  return { campaignId: best.campaignId, amount };
}
