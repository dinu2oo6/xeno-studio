import { getDb, FieldValue } from '../db/firebase-admin';
import { pauseDelivery, resumeDelivery } from '../channel/client';
import { logActivity } from './activity';

// Watchdog thresholds: only judge once enough has been sent to be meaningful, then trip
// if failures cross 20%. Deterministic — no LLM in this path, so it can never hallucinate
// a reason to stop (or fail to stop) a send.
const WATCHDOG_MIN_PROCESSED = 20;
const WATCHDOG_FAIL_THRESHOLD = 0.20;

/** Human- or agent-initiated pause. */
export async function pauseCampaignById(campaignId: string, by: string, reason: string) {
  const db = getDb();
  const ref = db.collection('campaigns').doc(campaignId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Campaign not found');

  await pauseDelivery(campaignId);
  await ref.update({
    status: 'paused',
    pausedBy: by,
    pauseReason: reason,
    pausedAt: FieldValue.serverTimestamp(),
  });
  await logActivity({ actor: by, action: 'Paused campaign', detail: reason, campaignId });
  return { status: 'paused' };
}

export async function resumeCampaignById(campaignId: string, by: string) {
  const db = getDb();
  const ref = db.collection('campaigns').doc(campaignId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Campaign not found');

  await resumeDelivery(campaignId);
  await ref.update({
    status: 'sending',
    pausedBy: FieldValue.delete(),
    pauseReason: FieldValue.delete(),
    watchdogTripped: FieldValue.delete(),
  });
  await logActivity({
    actor: by,
    action: 'Resumed campaign',
    detail: `"${snap.data()!.name}" delivery resumed`,
    campaignId,
  });
  return { status: 'sending' };
}

/**
 * Autonomous anomaly watchdog. Called on every failed-delivery receipt. Uses a transaction
 * to decide-and-mark atomically so a burst of failures trips the pause exactly once, then
 * pauses delivery and records its reasoning to the activity feed. Returns whether it tripped.
 */
export async function maybeTripWatchdog(campaignId: string): Promise<boolean> {
  const db = getDb();
  const ref = db.collection('campaigns').doc(campaignId);
  let detail = '';

  const tripped = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const d = snap.data()!;
    if (d.status !== 'sending' || d.watchdogTripped) return false;

    const failed = d.stats?.failed ?? 0;
    const delivered = d.stats?.delivered ?? 0;
    const processed = failed + delivered;
    if (processed < WATCHDOG_MIN_PROCESSED || failed / processed <= WATCHDOG_FAIL_THRESHOLD) {
      return false;
    }

    const pct = Math.round((failed / processed) * 100);
    detail = `Failure rate hit ${pct}% after ${processed} deliveries — paused automatically to stop a bad send.`;
    tx.update(ref, {
      status: 'paused',
      pausedBy: 'watchdog',
      pauseReason: detail,
      watchdogTripped: true,
      pausedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

  if (tripped) {
    await pauseDelivery(campaignId);
    await logActivity({ actor: 'watchdog', action: 'Auto-paused campaign', detail, campaignId });
  }
  return tripped;
}
