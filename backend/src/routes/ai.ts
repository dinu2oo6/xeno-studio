import { Router, Request, Response } from 'express';
import Groq from 'groq-sdk';
import { getBrand } from '../services/memory';

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = 'llama-3.3-70b-versatile';

/**
 * POST /api/ai/parse-segment  { prompt }
 * Natural language → rule-builder conditions.
 */
router.post('/parse-segment', async (req: Request, res: Response) => {
  const { prompt } = req.body as { prompt?: string };
  if (!prompt || typeof prompt !== 'string') {
    res.status(400).json({ error: 'prompt is required' });
    return;
  }

  try {
    const completion = await groq.chat.completions.create({
      model: MODEL,
      response_format: { type: 'json_object' },
      max_tokens: 512,
      messages: [
        {
          role: 'system',
          content: `Convert a marketer's plain-English audience description into segment rules for a fashion CRM. Respond ONLY with JSON of this exact shape:
{"logic":"AND"|"OR","conditions":[{"field":"totalSpent"|"orderCount"|"daysSinceLastOrder"|"city"|"gender","op":">"|">="|"<"|"<="|"=="|"in","value":number|string|string[]}]}

Field meanings: totalSpent = lifetime spend in INR. orderCount = number of orders. daysSinceLastOrder = days since their last purchase (higher = more inactive). city = Indian city name. gender = "Male"|"Female"|"Other".
Rules: "inactive for X days/months" → daysSinceLastOrder >= X (convert months to days). "spent over X" → totalSpent > X. "k" means thousand (10k = 10000). Cities use op "in" with an array. Use "OR" logic only when the user says or/either. If the description is empty or meaningless, return {"logic":"AND","conditions":[]}.`,
        },
        { role: 'user', content: prompt },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? '{}';
    const parsed = JSON.parse(raw) as { logic?: string; conditions?: unknown[] };
    const logic = parsed.logic === 'OR' ? 'OR' : 'AND';
    const conditions = Array.isArray(parsed.conditions) ? parsed.conditions : [];
    res.json({ logic, conditions });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI parse failed' });
  }
});

/**
 * POST /api/ai/suggest-messages  { segmentName, description?, goal? }
 * Returns 3 campaign message variants with distinct tones.
 */
router.post('/suggest-messages', async (req: Request, res: Response) => {
  const { segmentName, description, goal } = req.body as {
    segmentName?: string; description?: string; goal?: string;
  };
  if (!segmentName) {
    res.status(400).json({ error: 'segmentName is required' });
    return;
  }

  try {
    const brand = await getBrand().catch(() => null);
    const brandGuidance = brand
      ? ` Brand voice: ${brand.voice}.${brand.bannedPhrases.length ? ` Never use: ${brand.bannedPhrases.join(', ')}.` : ''}`
      : '';
    const completion = await groq.chat.completions.create({
      model: MODEL,
      response_format: { type: 'json_object' },
      max_tokens: 600,
      messages: [
        {
          role: 'system',
          content: `You write short marketing messages for Vibe & Co., an Indian fashion brand.${brandGuidance} Generate exactly 3 message variants for the audience described. Each under 160 characters, must include the literal token {name} for personalisation, may mention INR offers. Tones: variant 1 warm & personal, variant 2 urgent & FOMO, variant 3 exclusive & VIP. Respond ONLY with JSON: {"variants":[{"tone":"warm","message":"..."},{"tone":"urgent","message":"..."},{"tone":"exclusive","message":"..."}]}`,
        },
        {
          role: 'user',
          content: `Audience: ${segmentName}. ${description ? `About them: ${description}.` : ''} ${goal ? `Campaign goal: ${goal}.` : 'Goal: bring them back to shop.'}`,
        },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? '{}';
    const parsed = JSON.parse(raw) as { variants?: { tone: string; message: string }[] };
    const variants = (parsed.variants ?? []).filter(v => v?.message).slice(0, 3);
    if (variants.length === 0) throw new Error('No variants generated');
    res.json({ variants });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI suggestion failed' });
  }
});

export default router;
