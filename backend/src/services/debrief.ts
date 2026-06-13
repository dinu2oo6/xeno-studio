import Groq from 'groq-sdk';
import { getDb } from '../db/firebase-admin';
import { addLearning } from './memory';
import { logActivity } from './activity';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = 'llama-3.3-70b-versatile';

// Baseline rates the simulator produces, used as the comparison point for a debrief.
const BASELINE = { deliveredOfSent: 0.95, openOfDelivered: 0.40, clickOfOpened: 0.15 };

/**
 * Generate a post-campaign debrief and distil a reusable learning. Claimed atomically via a
 * `debriefGenerated` flag so a burst of completion receipts produces exactly one debrief.
 * Fire-and-forget from the receipt path — never blocks delivery processing.
 */
export async function generateDebrief(campaignId: string) {
  const db = getDb();
  const ref = db.collection('campaigns').doc(campaignId);

  const data = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()!.debriefGenerated) return null;
    tx.update(ref, { debriefGenerated: true });
    return snap.data()!;
  });
  if (!data) return;

  const s = data.stats ?? {};
  const openRate = s.delivered ? (s.opened / s.delivered) : 0;
  const clickRate = s.opened ? (s.clicked / s.opened) : 0;
  const segmentName = data.segmentName ?? 'this audience';

  const factParts = [
    `Campaign "${data.name}" on ${data.channel} to ${data.customerCount} customers.`,
    `Delivered ${s.delivered ?? 0}, opened ${s.opened ?? 0} (${Math.round(openRate * 100)}%, baseline ${Math.round(BASELINE.openOfDelivered * 100)}%),`,
    `clicked ${s.clicked ?? 0} (${Math.round(clickRate * 100)}% of opens, baseline ${Math.round(BASELINE.clickOfOpened * 100)}%),`,
    `failed ${s.failed ?? 0}, conversions ${s.converted ?? 0}, revenue ₹${(s.revenue ?? 0).toLocaleString('en-IN')}.`,
  ];

  // If this was an A/B test, fold the variant comparison into the analysis.
  if (data.abTest && data.variantStats) {
    const ctr = (v: { opened?: number; clicked?: number }) => (v.opened ? (v.clicked ?? 0) / v.opened : 0);
    const a = ctr(data.variantStats.A ?? {});
    const b = ctr(data.variantStats.B ?? {});
    const winner = a === b ? 'tie' : a > b ? 'A' : 'B';
    factParts.push(
      `A/B test: variant A CTR ${Math.round(a * 100)}%, variant B CTR ${Math.round(b * 100)}% (winner: ${winner}).`,
    );
  }
  const facts = factParts.join(' ');

  try {
    const completion = await groq.chat.completions.create({
      model: MODEL,
      max_tokens: 220,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a growth analyst for an Indian fashion brand. Given campaign stats, respond ONLY with JSON ' +
            '{"debrief":"<2 sentences interpreting performance vs baseline, with one concrete recommendation>",' +
            '"learning":"<one reusable, generalizable lesson for future campaigns to this kind of audience, under 20 words>"}',
        },
        { role: 'user', content: facts },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? '{}';
    const parsed = JSON.parse(raw) as { debrief?: string; learning?: string };
    const debrief = parsed.debrief?.trim();
    const learning = parsed.learning?.trim();

    if (debrief) await ref.update({ debrief });
    if (learning) {
      await addLearning({
        text: learning,
        segmentDescriptor: segmentName,
        metrics: { openRate: +openRate.toFixed(2), clickRate: +clickRate.toFixed(2), revenue: s.revenue ?? 0 },
        campaignId,
      });
    }
    await logActivity({
      actor: 'agent',
      action: 'Debriefed campaign',
      detail: `"${data.name}" complete — ${debrief ? 'insights saved' : 'reviewed'}${learning ? ' and learning stored' : ''}`,
      campaignId,
    });
  } catch (err) {
    console.error('[debrief]', err instanceof Error ? err.message : err);
  }
}
