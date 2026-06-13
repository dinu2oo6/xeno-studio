import { Router, Request, Response } from 'express';
import { getDb } from '../db/firebase-admin';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  const db = getDb();
  const limit = Math.min(parseInt(req.query.limit as string ?? '50', 10), 2000);
  const snap = await db.collection('customers').limit(limit).get();
  res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
});

router.get('/:id/orders', async (req: Request, res: Response) => {
  const db = getDb();
  // No orderBy — where + orderBy on different fields needs a composite index
  const snap = await db.collection('orders')
    .where('customerId', '==', req.params.id)
    .limit(100)
    .get();
  const toMillis = (v: unknown) =>
    v && typeof (v as { toMillis?: () => number }).toMillis === 'function'
      ? (v as { toMillis: () => number }).toMillis()
      : 0;
  const orders = snap.docs
    .map(d => d.data())
    .sort((a, b) => toMillis(b.orderDate) - toMillis(a.orderDate))
    .map(o => ({ ...o, orderDate: toMillis(o.orderDate) }));
  res.json(orders);
});

router.get('/stats', async (_req: Request, res: Response) => {
  const db = getDb();
  const [total, snap] = await Promise.all([
    db.collection('customers').count().get(),
    db.collection('customers').orderBy('totalSpent', 'desc').limit(5).get(),
  ]);
  res.json({
    totalCustomers: total.data().count,
    topCustomers: snap.docs.map(d => ({ name: d.data().name, totalSpent: d.data().totalSpent })),
  });
});

export default router;
