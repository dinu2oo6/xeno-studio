import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { enqueue } from '../workers/deliver';

const router = Router();

export interface MessagePayload {
  commId: string;
  recipientPhone: string;
  recipientName: string;
  message: string;
  channel: string;
}

router.post('/', async (req: Request, res: Response) => {
  const { messages, campaignId } = req.body as {
    messages: MessagePayload[];
    campaignId: string;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'messages array required' });
    return;
  }

  const jobIds: string[] = [];

  for (const msg of messages) {
    const externalId = uuidv4();
    jobIds.push(externalId);
    enqueue({ ...msg, externalId, campaignId });
  }

  res.json({ accepted: messages.length, jobIds });
});

export default router;
