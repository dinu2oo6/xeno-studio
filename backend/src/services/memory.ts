import { getDb, FieldValue } from '../db/firebase-admin';

// The agent's persistent memory: a brand profile (how to sound) plus learnings (what has
// worked). Both are injected into every drafting call so the agent gets visibly smarter
// and stays on-brand over time.

export interface BrandProfile {
  voice: string;
  bannedPhrases: string[];
  productContext: string;
}

export const DEFAULT_BRAND: BrandProfile = {
  voice: 'Warm, playful and confident — like a stylish friend who knows Indian fashion.',
  bannedPhrases: [],
  productContext: 'Vibe & Co. is a Direct-to-Consumer Indian fashion brand (kurtas, dresses, ethnic and fusion wear).',
};

export async function getBrand(): Promise<BrandProfile> {
  const snap = await getDb().collection('settings').doc('brand').get();
  return snap.exists ? ({ ...DEFAULT_BRAND, ...snap.data() } as BrandProfile) : DEFAULT_BRAND;
}

export async function updateBrand(patch: Partial<BrandProfile>): Promise<BrandProfile> {
  const next = { ...(await getBrand()), ...patch };
  await getDb().collection('settings').doc('brand').set(next, { merge: true });
  return next;
}

export interface Learning {
  text: string;
  segmentDescriptor?: string;
  metrics?: Record<string, unknown>;
  campaignId?: string;
}

export async function addLearning(l: Learning) {
  await getDb().collection('learnings').add({
    ...l,
    createdAt: FieldValue.serverTimestamp(),
  });
}

export async function getRecentLearnings(max = 5): Promise<Learning[]> {
  const snap = await getDb().collection('learnings').orderBy('createdAt', 'desc').limit(max).get();
  return snap.docs.map(d => d.data() as Learning);
}

/** Brand voice + recent learnings as a prompt fragment, injected into drafting calls. */
export async function buildMemoryContext(): Promise<string> {
  const [brand, learnings] = await Promise.all([getBrand(), getRecentLearnings(5)]);
  let ctx = `\n\nBRAND VOICE: ${brand.voice}\nPRODUCT CONTEXT: ${brand.productContext}`;
  if (brand.bannedPhrases.length) {
    ctx += `\nNEVER use these words/phrases: ${brand.bannedPhrases.join(', ')}.`;
  }
  if (learnings.length) {
    ctx += `\n\nWHAT WORKED BEFORE (use these learnings when planning):`;
    for (const l of learnings) ctx += `\n- ${l.text}`;
  }
  return ctx;
}
