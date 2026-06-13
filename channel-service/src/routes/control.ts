import { Router, Request, Response } from 'express';
import { pauseCampaign, resumeCampaign } from '../workers/deliver';
import { setFailRateOverride } from '../simulator';

const router = Router();

// Pause/resume a campaign's delivery. The CRM calls these when a human (or the watchdog)
// pauses a send; in-flight messages finish, not-yet-started ones are held.
router.post('/pause', (req: Request, res: Response) => {
  const { campaignId } = req.body as { campaignId?: string };
  if (!campaignId) { res.status(400).json({ error: 'campaignId required' }); return; }
  res.json(pauseCampaign(campaignId));
});

router.post('/resume', (req: Request, res: Response) => {
  const { campaignId } = req.body as { campaignId?: string };
  if (!campaignId) { res.status(400).json({ error: 'campaignId required' }); return; }
  res.json(resumeCampaign(campaignId));
});

// Demo-only: inject a temporary failure spike to exercise the anomaly watchdog.
router.post('/chaos', (req: Request, res: Response) => {
  const { failRate = 0.6, durationMs = 30000 } = (req.body ?? {}) as { failRate?: number; durationMs?: number };
  setFailRateOverride(failRate, durationMs);
  res.json({ ok: true, failRate, durationMs });
});

export default router;
