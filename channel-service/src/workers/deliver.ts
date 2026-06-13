import { simulateEvents } from '../simulator';

const CONCURRENCY = 10;
const CRM_RECEIPT_URL = process.env.CRM_RECEIPT_URL ?? 'http://localhost:3001/api/receipts';

interface Job {
  campaignId: string;
  run: () => Promise<void>;
}

let active = 0;
const queue: Job[] = [];

// Pause support: when a campaign is paused, its not-yet-started jobs are moved out of the
// live queue into a hold area. Resuming re-enqueues them. In-flight messages finish — we
// only hold what hasn't started, which is how a real ESP "pause" behaves.
const pausedCampaigns = new Set<string>();
const heldJobs = new Map<string, Job[]>();

function hold(job: Job) {
  const list = heldJobs.get(job.campaignId) ?? [];
  list.push(job);
  heldJobs.set(job.campaignId, list);
}

function drain() {
  while (active < CONCURRENCY && queue.length > 0) {
    const job = queue.shift()!;
    if (pausedCampaigns.has(job.campaignId)) {
      hold(job);
      continue;
    }
    active++;
    job.run().finally(() => {
      active--;
      drain();
    });
  }
}

export function enqueue(data: {
  commId: string;
  externalId: string;
  recipientName: string;
  campaignId: string;
  [key: string]: unknown;
}) {
  queue.push({ campaignId: data.campaignId, run: () => processJob(data) });
  drain();
}

export function pauseCampaign(campaignId: string): { held: number } {
  pausedCampaigns.add(campaignId);
  // Proactively move any already-queued jobs for this campaign into the hold area.
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].campaignId === campaignId) {
      hold(queue[i]);
      queue.splice(i, 1);
    }
  }
  return { held: heldJobs.get(campaignId)?.length ?? 0 };
}

export function resumeCampaign(campaignId: string): { resumed: number } {
  pausedCampaigns.delete(campaignId);
  const held = heldJobs.get(campaignId) ?? [];
  heldJobs.delete(campaignId);
  queue.push(...held);
  drain();
  return { resumed: held.length };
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
  campaignId: string;
  [key: string]: unknown;
}) {
  const { commId, externalId, recipientName, campaignId } = data;
  const events = simulateEvents(commId, externalId);

  for (const event of events) {
    await new Promise(r => setTimeout(r, event.delayMs));
    // If the campaign was paused mid-lifecycle, stop emitting further events for it.
    if (pausedCampaigns.has(campaignId)) break;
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
