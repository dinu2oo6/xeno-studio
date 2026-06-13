import { getDb, FieldValue } from '../db/firebase-admin';
import { getSegmentCustomers } from '../db/segments';
import { launchCampaign } from './launch';
import { logActivity } from './activity';
import { v4 as uuidv4 } from 'uuid';

// Known channel-simulator rates (see channel-service/src/simulator.ts):
// 95% delivered, 40% opened of delivered, 15% clicked of opened.
const DELIVERED_RATE = 0.95;
const OPEN_RATE = 0.40;
const CLICK_RATE = 0.15;

export interface ProposeParams {
  name: string;
  segmentId: string;
  channel: string;
  messageTemplate: string;
  objective?: string;
  variantB?: string;
}

/**
 * Draft a campaign for human review. Nothing is sent here — we size the real audience,
 * project outcomes from the known simulator rates, and persist a pending proposal. This
 * is the agent's only path to a campaign: it can propose, but only a human approval
 * (a non-LLM code path) can launch.
 */
export async function createProposal(p: ProposeParams) {
  const db = getDb();
  const segDoc = await db.collection('segments').doc(p.segmentId).get();
  if (!segDoc.exists) {
    return { error: `Segment ${p.segmentId} not found. Call list_segments for valid IDs.` };
  }

  const customers = await getSegmentCustomers(p.segmentId);
  const audienceCount = customers.length;
  if (audienceCount === 0) {
    return { error: `Segment "${segDoc.data()!.name}" has no customers — nothing to send.` };
  }

  const delivered = Math.round(audienceCount * DELIVERED_RATE);
  const opened = Math.round(delivered * OPEN_RATE);
  const clicked = Math.round(opened * CLICK_RATE);
  const projected = { delivered, opened, clicked };

  const proposalId = uuidv4();
  await db.collection('proposals').doc(proposalId).set({
    id: proposalId,
    name: p.name,
    segmentId: p.segmentId,
    segmentName: segDoc.data()!.name as string,
    channel: p.channel,
    messageTemplate: p.messageTemplate,
    variantB: p.variantB ?? null,
    objective: p.objective ?? null,
    audienceCount,
    projected,
    status: 'pending',
    campaignId: null,
    createdAt: FieldValue.serverTimestamp(),
  });

  await logActivity({
    actor: 'agent',
    action: 'Proposed campaign',
    detail: `"${p.name}" → ${segDoc.data()!.name} (${audienceCount.toLocaleString()} customers, ${p.channel})`,
    segmentId: p.segmentId,
    proposalId,
  });

  // Returned to the LLM as the tool result and rendered by the frontend as a ProposalCard.
  return {
    proposalId,
    name: p.name,
    segmentName: segDoc.data()!.name as string,
    channel: p.channel,
    messageTemplate: p.messageTemplate,
    variantB: p.variantB ?? null,
    audienceCount,
    projected,
    status: 'pending',
  };
}

/**
 * Human-only launch path. Reads the stored proposal, launches the campaign (optionally
 * with a last-minute edited message), and records who approved it. Idempotent: a second
 * approval of an already-launched proposal returns the existing campaign.
 */
export async function approveProposal(
  proposalId: string,
  opts: { messageTemplate?: string; approvedBy?: string },
) {
  const db = getDb();
  const ref = db.collection('proposals').doc(proposalId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Proposal not found');
  const data = snap.data()!;

  if (data.status === 'approved' && data.campaignId) {
    return { campaignId: data.campaignId, customerCount: data.audienceCount, status: 'already_launched' };
  }
  if (data.status === 'rejected') throw new Error('Proposal was already dismissed');

  const messageTemplate = opts.messageTemplate?.trim() || (data.messageTemplate as string);
  const result = await launchCampaign({
    name: data.name,
    segmentId: data.segmentId,
    channel: data.channel,
    messageTemplate,
    variantB: data.variantB ?? undefined,
  });

  await ref.update({
    status: 'approved',
    campaignId: result.campaignId,
    messageTemplate,
    approvedBy: opts.approvedBy ?? 'unknown',
    approvedAt: FieldValue.serverTimestamp(),
  });

  await logActivity({
    actor: opts.approvedBy ?? 'marketer',
    action: 'Approved & launched',
    detail: `"${data.name}" → ${result.customerCount.toLocaleString()} ${data.channel} messages sending`,
    campaignId: result.campaignId,
    segmentId: data.segmentId,
    proposalId,
  });

  return { ...result, proposalId };
}

export async function rejectProposal(proposalId: string, rejectedBy?: string) {
  const db = getDb();
  const ref = db.collection('proposals').doc(proposalId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Proposal not found');
  const data = snap.data()!;

  await ref.update({
    status: 'rejected',
    rejectedBy: rejectedBy ?? 'unknown',
    rejectedAt: FieldValue.serverTimestamp(),
  });

  await logActivity({
    actor: rejectedBy ?? 'marketer',
    action: 'Dismissed proposal',
    detail: `"${data.name}" was dismissed before sending`,
    proposalId,
  });

  return { status: 'rejected' };
}
