import { Router, Request, Response } from 'express';
import { getDb } from '../db/firebase-admin';
import { launchCampaign } from '../services/launch';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const db = getDb();
  const snap = await db.collection('campaigns').orderBy('createdAt', 'desc').get();
  res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
});

router.get('/:id', async (req: Request, res: Response) => {
  const doc = await getDb().collection('campaigns').doc(req.params.id).get();
  if (!doc.exists) { res.status(404).json({ error: 'Not found' }); return; }
  res.json({ id: doc.id, ...doc.data() });
});

router.post('/', async (req: Request, res: Response) => {
  const { name, segmentId, channel, messageTemplate } = req.body;
  if (!name || !segmentId || !channel || !messageTemplate) {
    res.status(400).json({ error: 'name, segmentId, channel and messageTemplate are required' });
    return;
  }
  try {
    const result = await launchCampaign({ name, segmentId, channel, messageTemplate });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'launch failed' });
  }
});

router.get('/:id/communications', async (req: Request, res: Response) => {
  // No orderBy here — where + orderBy on different fields needs a composite index
  const snap = await getDb().collection('communications')
    .where('campaignId', '==', req.params.id)
    .limit(200)
    .get();
  const rows = snap.docs.map(d => ({ id: d.id, ...d.data() } as Record<string, unknown>));
  rows.sort((a, b) => String(a.customerName ?? '').localeCompare(String(b.customerName ?? '')));
  res.json(rows);
});

export default router;
