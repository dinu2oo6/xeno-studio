import { Router, Request, Response, NextFunction } from 'express';
import { getDb, FieldValue, Timestamp } from '../db/firebase-admin';
import { v4 as uuidv4 } from 'uuid';
import { attributeOrder } from '../services/attribution';
import { invalidateCustomerCache } from '../db/segments';

const router = Router();

// Server-to-server auth: ingestion is for backend systems (POS, e-commerce),
// so it uses an API key instead of a user OAuth session
function requireApiKey(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.INGEST_API_KEY;
  if (!expected) {
    res.status(503).json({ error: 'Ingestion disabled: INGEST_API_KEY not configured' });
    return;
  }
  if (req.headers['x-api-key'] !== expected) {
    res.status(401).json({ error: 'Invalid or missing x-api-key header' });
    return;
  }
  next();
}

router.use(requireApiKey);

interface CustomerInput {
  name?: unknown; email?: unknown; phone?: unknown; city?: unknown;
  gender?: unknown; tags?: unknown;
}

function validateCustomer(c: CustomerInput): string | null {
  if (!c.name || typeof c.name !== 'string' || c.name.trim().length < 2) return 'name is required (min 2 chars)';
  if (!c.email || typeof c.email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) return 'valid email is required';
  if (!c.phone || typeof c.phone !== 'string' || c.phone.replace(/\D/g, '').length < 10) return 'valid phone is required (min 10 digits)';
  if (!c.city || typeof c.city !== 'string') return 'city is required';
  if (c.gender !== undefined && !['Male', 'Female', 'Other'].includes(c.gender as string)) return 'gender must be Male, Female or Other';
  return null;
}

/**
 * POST /api/ingest/customers
 * Accepts a single customer object or an array (batch ingest).
 */
router.post('/customers', async (req: Request, res: Response) => {
  const input = Array.isArray(req.body) ? req.body : [req.body];
  if (input.length === 0 || input.length > 500) {
    res.status(400).json({ error: 'Provide 1–500 customers per request' });
    return;
  }

  const errors: { index: number; error: string }[] = [];
  input.forEach((c, i) => {
    const err = validateCustomer(c);
    if (err) errors.push({ index: i, error: err });
  });
  if (errors.length > 0) {
    res.status(422).json({ error: 'Validation failed', details: errors });
    return;
  }

  const db = getDb();
  const batch = db.batch();
  const created: string[] = [];

  for (const c of input) {
    const id = uuidv4();
    created.push(id);
    batch.set(db.collection('customers').doc(id), {
      id,
      name: (c.name as string).trim(),
      email: (c.email as string).toLowerCase(),
      phone: c.phone,
      city: c.city,
      gender: c.gender ?? 'Other',
      tags: Array.isArray(c.tags) ? c.tags : [],
      totalSpent: 0,
      orderCount: 0,
      lastOrderDate: null,
      daysSinceLastOrder: 9999,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();
  invalidateCustomerCache(); // new customers must show up in segmentation immediately
  res.status(201).json({ ingested: created.length, customerIds: created });
});

/**
 * POST /api/ingest/orders
 * Single order. Transactionally updates the customer's pre-computed
 * aggregates (totalSpent, orderCount, lastOrderDate, daysSinceLastOrder)
 * so segment range queries stay fast.
 */
router.post('/orders', async (req: Request, res: Response) => {
  const { customerId, amount, items, orderDate } = req.body as {
    customerId?: string; amount?: number; items?: unknown[]; orderDate?: string;
  };

  if (!customerId || typeof customerId !== 'string') {
    res.status(422).json({ error: 'customerId is required' });
    return;
  }
  if (typeof amount !== 'number' || amount <= 0) {
    res.status(422).json({ error: 'amount must be a positive number' });
    return;
  }
  const placedAt = orderDate ? new Date(orderDate) : new Date();
  if (isNaN(placedAt.getTime())) {
    res.status(422).json({ error: 'orderDate must be a valid date' });
    return;
  }

  const db = getDb();
  const customerRef = db.collection('customers').doc(customerId);
  const orderId = uuidv4();

  try {
    await db.runTransaction(async tx => {
      const customer = await tx.get(customerRef);
      if (!customer.exists) throw new Error('CUSTOMER_NOT_FOUND');

      tx.set(db.collection('orders').doc(orderId), {
        id: orderId,
        customerId,
        amount,
        items: Array.isArray(items) ? items : [],
        orderDate: Timestamp.fromDate(placedAt),
        createdAt: FieldValue.serverTimestamp(),
      });

      const prevLast = customer.data()!.lastOrderDate as FirebaseFirestore.Timestamp | null;
      const newLast = !prevLast || prevLast.toDate() < placedAt ? placedAt : prevLast.toDate();

      tx.update(customerRef, {
        totalSpent: FieldValue.increment(amount),
        orderCount: FieldValue.increment(1),
        lastOrderDate: Timestamp.fromDate(newLast),
        daysSinceLastOrder: Math.max(0, Math.floor((Date.now() - newLast.getTime()) / 86400000)),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'CUSTOMER_NOT_FOUND') {
      res.status(404).json({ error: `Customer ${customerId} not found` });
      return;
    }
    throw err;
  }

  invalidateCustomerCache(); // updated aggregates (totalSpent, daysSinceLastOrder) must be fresh

  // Close the loop: credit this order to the campaign that drove it, if any.
  // Best-effort — attribution must never fail the order ingest itself.
  let attribution: { campaignId: string; amount: number } | null = null;
  try {
    attribution = await attributeOrder(customerId, amount, orderId);
  } catch (err) {
    console.error('[attribution]', err instanceof Error ? err.message : err);
  }

  res.status(201).json({ ingested: 1, orderId, attributedTo: attribution?.campaignId ?? null });
});

export default router;
