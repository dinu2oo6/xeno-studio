import { Router, Request, Response } from 'express';
import { getDb } from '../db/firebase-admin';
import { approveProposal, rejectProposal } from '../services/proposals';

const router = Router();

type AuthedRequest = Request & { user?: { uid: string; email?: string } };

router.get('/', async (_req: Request, res: Response) => {
  const snap = await getDb().collection('proposals').orderBy('createdAt', 'desc').limit(50).get();
  res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
});

// Human-only launch path — this is the one verified action that turns a proposal into a send.
router.post('/:id/approve', async (req: AuthedRequest, res: Response) => {
  try {
    const { messageTemplate } = (req.body ?? {}) as { messageTemplate?: string };
    const result = await approveProposal(req.params.id, {
      messageTemplate,
      approvedBy: req.user?.email ?? 'marketer',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'approve failed' });
  }
});

router.post('/:id/reject', async (req: AuthedRequest, res: Response) => {
  try {
    const result = await rejectProposal(req.params.id, req.user?.email ?? 'marketer');
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'reject failed' });
  }
});

export default router;
