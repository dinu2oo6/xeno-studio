import { simulateEvents } from '../simulator';

const CONCURRENCY = 10;
const CRM_RECEIPT_URL = process.env.CRM_RECEIPT_URL ?? 'http://localhost:3001/api/receipts';

let active = 0;
const queue: (() => Promise<void>)[] = [];

function drain() {
  while (active < CONCURRENCY && queue.length > 0) {
    const job = queue.shift()!;
    active++;
    job().finally(() => {
      active--;
      drain();
    });
  }
}

export function enqueue(data: {
  commId: string;
  externalId: string;
  recipientName: string;
  [key: string]: unknown;
}) {
  queue.push(() => processJob(data));
  drain();
}

async function sendCallback(payload: object, retries = 3): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(CRM_RECEIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return;
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (attempt === retries) {
        console.error(`[callback] Failed after ${retries} attempts:`, err);
        return;
      }
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
    }
  }
}

async function processJob(data: {
  commId: string;
  externalId: string;
  recipientName: string;
  [key: string]: unknown;
}) {
  const { commId, externalId, recipientName } = data;
  const events = simulateEvents(commId, externalId);

  for (const event of events) {
    await new Promise(r => setTimeout(r, event.delayMs));
    await sendCallback({
      commId: event.commId,
      externalId: event.externalId,
      eventType: event.eventType,
      metadata: { ...event.metadata, customerName: recipientName },
      timestamp: new Date().toISOString(),
    });
    console.log(`[deliver] ${recipientName} → ${event.eventType}`);
  }
}

console.log(`[worker] In-memory delivery worker started (concurrency: ${CONCURRENCY})`);
