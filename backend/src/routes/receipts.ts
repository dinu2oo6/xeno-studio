import { Router, Request, Response } from 'express';
import { getDb, FieldValue } from '../db/firebase-admin';
import { maybeTripWatchdog } from '../services/campaignControl';
import { generateDebrief } from '../services/debrief';

const router = Router();

const STAT_MAP: Record<string, string> = {
  delivered: 'delivered',
  opened: 'opened',
  read: 'read',
  clicked: 'clicked',
  failed: 'failed',
  sent: 'sent',
};

router.post('/', async (req: Request, res: Response) => {
  const { commId, externalId, eventType, metadata, timestamp } = req.body as {
    commId: string; externalId: string; eventType: string;
    metadata: Record<string, unknown>; timestamp: string;
  };

  if (!commId || !eventType) {
    res.status(400).json({ error: 'commId and eventType required' });
    return;
  }

  const db = getDb();

  try {
    // Write event — idempotency via unique eventId keyed on commId+eventType
    const eventId = `${commId}_${eventType}`;
    const eventRef = db.collection('comm_events').doc(eventId);
    const existing = await eventRef.get();

    if (existing.exists) {
      // Duplicate — safe to ignore
      res.json({ status: 'duplicate', eventId });
      return;
    }

    const batch = db.batch();

    // Append event
    batch.set(eventRef, {
      id: eventId, commId, externalId, eventType,
      metadata: metadata ?? {}, timestamp: timestamp ?? new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp(),
    });

    // Update communication status
    const commRef = db.collection('communications').doc(commId);
    batch.update(commRef, { status: eventType, updatedAt: FieldValue.serverTimestamp() });

    await batch.commit();

    // Update campaign stats counter
    const commDoc = await commRef.get();
    if (commDoc.exists) {
      const campaignId = commDoc.data()!.campaignId;
      const variant = commDoc.data()!.variant as 'A' | 'B' | null;
      const statField = STAT_MAP[eventType];
      if (statField && campaignId) {
        const update: Record<string, FirebaseFirestore.FieldValue> = {
          [`stats.${statField}`]: FieldValue.increment(1),
        };
        // Per-variant tally for A/B campaigns (delivered/opened/clicked/failed only).
        if (variant && ['delivered', 'opened', 'clicked', 'failed'].includes(eventType)) {
          update[`variantStats.${variant}.${eventType}`] = FieldValue.increment(1);
        }
        await db.collection('campaigns').doc(campaignId).update(update);

        // Anomaly watchdog: a failed delivery may indicate a vendor outage. Check the
        // running failure rate and auto-pause if it crosses the threshold (race-safe).
        if (eventType === 'failed') {
          await maybeTripWatchdog(campaignId);
        }

        // Mark campaign complete if all sent/delivered/failed — but never override a pause.
        if (['delivered', 'failed', 'sent'].includes(eventType)) {
          const campaignDoc = await db.collection('campaigns').doc(campaignId).get();
          const stats = campaignDoc.data()?.stats;
          const status = campaignDoc.data()?.status;
          const total = campaignDoc.data()?.customerCount ?? 0;
          if (status === 'sending' && stats && (stats.delivered + stats.failed) >= total && total > 0) {
            await db.collection('campaigns').doc(campaignId).update({ status: 'complete' });
            // Closed loop: the agent debriefs itself and stores a learning for next time.
            generateDebrief(campaignId).catch(() => {});
          }
        }
      }
    }

    res.json({ status: 'ok', eventId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'error';
    console.error('[receipts]', message);
    res.status(500).json({ error: message });
  }
});

export default router;
