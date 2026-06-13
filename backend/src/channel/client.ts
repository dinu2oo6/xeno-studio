const CHANNEL_URL = process.env.CHANNEL_SERVICE_URL ?? 'http://localhost:3002';

export interface ChannelMessage {
  commId: string;
  recipientPhone: string;
  recipientName: string;
  message: string;
  channel: string;
}

export async function sendBatch(messages: ChannelMessage[], campaignId: string): Promise<void> {
  const res = await fetch(`${CHANNEL_URL}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, campaignId }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Channel service error ${res.status}: ${text}`);
  }
}

async function control(path: 'pause' | 'resume', campaignId: string): Promise<void> {
  const res = await fetch(`${CHANNEL_URL}/control/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ campaignId }),
  });
  if (!res.ok) throw new Error(`Channel ${path} error ${res.status}: ${await res.text()}`);
}

export const pauseDelivery = (campaignId: string) => control('pause', campaignId);
export const resumeDelivery = (campaignId: string) => control('resume', campaignId);
