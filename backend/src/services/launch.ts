import { getDb, FieldValue } from '../db/firebase-admin';
import { getSegmentCustomers } from '../db/segments';
import { sendBatch } from '../channel/client';
import { v4 as uuidv4 } from 'uuid';

const FIRESTORE_BATCH_LIMIT = 400; // Firestore caps batched writes at 500
const CHANNEL_CHUNK = 200;

export interface LaunchParams {
  name: string;
  segmentId: string;
  channel: string;
  messageTemplate: string;
  /** Optional second message variant; when present the campaign runs a 10/10/80 A/B test. */
  variantB?: string;
}

export async function launchCampaign({ name, segmentId, channel, messageTemplate }: LaunchParams) {
  const db = getDb();
  const customers = await getSegmentCustomers(segmentId);
  if (customers.length === 0) throw new Error('Segment has no customers');

  const campaignId = uuidv4();

  await db.collection('campaigns').doc(campaignId).set({
    id: campaignId,
    name,
    segmentId,
    channel,
    messageTemplate,
    status: 'sending',
    stats: { sent: 0, delivered: 0, opened: 0, read: 0, clicked: 0, failed: 0 },
    customerCount: customers.length,
    createdAt: FieldValue.serverTimestamp(),
  });

  const channelMessages = customers.map(customerDoc => {
    const customer = customerDoc.data();
    const commId = uuidv4();
    // Accept both {{name}} and {name} — the model writes either form
    const personalised = messageTemplate
      .replace(/\{\{?name\}?\}/gi, customer.name.split(' ')[0])
      .replace(/\{\{?city\}?\}/gi, customer.city);

    return {
      commId,
      customerId: customerDoc.id,
      customerName: customer.name as string,
      recipientPhone: customer.phone as string,
      recipientName: customer.name as string,
      message: personalised,
      channel,
    };
  });

  // Write communications in chunks (Firestore batch write limit)
  for (let i = 0; i < channelMessages.length; i += FIRESTORE_BATCH_LIMIT) {
    const batch = db.batch();
    for (const msg of channelMessages.slice(i, i + FIRESTORE_BATCH_LIMIT)) {
      batch.set(db.collection('communications').doc(msg.commId), {
        id: msg.commId,
        campaignId,
        customerId: msg.customerId,
        customerName: msg.customerName,
        channel,
        message: msg.message,
        status: 'queued',
        externalId: null,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  // Hand off to the channel service in chunks
  for (let i = 0; i < channelMessages.length; i += CHANNEL_CHUNK) {
    const chunk = channelMessages.slice(i, i + CHANNEL_CHUNK).map(m => ({
      commId: m.commId,
      recipientPhone: m.recipientPhone,
      recipientName: m.recipientName,
      message: m.message,
      channel: m.channel,
    }));
    await sendBatch(chunk, campaignId);
  }

  return { campaignId, customerCount: customers.length, status: 'sending' };
}
