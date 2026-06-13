import { getDb, FieldValue } from '../db/firebase-admin';

/** Who performed the action: the AI agent, the autonomous watchdog, or a human (their email). */
export type Actor = 'agent' | 'watchdog' | 'system' | string;

export interface ActivityInput {
  actor: Actor;
  /** Short verb phrase, e.g. "Proposed campaign". */
  action: string;
  /** Human-readable detail line. */
  detail: string;
  campaignId?: string;
  segmentId?: string;
  proposalId?: string;
}

/**
 * Append an entry to the agent_activity timeline. Every state-changing action in the
 * system — whether taken by the AI, the watchdog, or a human — flows through here, so
 * the activity feed is a single auditable record of who did what. Logging is best-effort:
 * a failure here must never break the action it describes.
 */
export async function logActivity(input: ActivityInput): Promise<void> {
  try {
    await getDb().collection('agent_activity').add({
      actor: input.actor,
      action: input.action,
      detail: input.detail,
      campaignId: input.campaignId ?? null,
      segmentId: input.segmentId ?? null,
      proposalId: input.proposalId ?? null,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error('[activity]', err instanceof Error ? err.message : err);
  }
}
