import { Router, Request, Response } from 'express';
import { getDb } from '../db/firebase-admin';
import { createSegment, queryCustomers } from '../db/segments';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const db = getDb();
  const snap = await db.collection('segments').orderBy('createdAt', 'desc').get();
  res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
});

router.post('/preview', async (req: Request, res: Response) => {
  const { filters } = req.body;
  const docs = await queryCustomers(filters);
  const samples = docs.slice(0, 5).map(d => ({ id: d.id, name: d.data().name, city: d.data().city, totalSpent: d.data().totalSpent }));
  res.json({ customerCount: docs.length, samples });
});

router.post('/', async (req: Request, res: Response) => {
  const { name, description, filters, createdByAi } = req.body;
  if (!name || !filters) {
    res.status(400).json({ error: 'name and filters are required' });
    return;
  }
  const result = await createSegment(name, description, filters, Boolean(createdByAi));
  res.json(result);
});

router.delete('/:id', async (req: Request, res: Response) => {
  await getDb().collection('segments').doc(req.params.id).delete();
  res.json({ deleted: true });
});

export default router;
