import type { CompletionCreateParams } from 'groq-sdk/resources/chat/completions';

type Tool = CompletionCreateParams.Tool;

export const tools: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'create_segment',
      description: 'Create and save a customer segment based on filters. Returns customer count and sample customers.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Display name for the segment' },
          description: { type: 'string', description: 'What this segment represents' },
          filters: {
            type: 'object',
            description: 'Filter criteria for the segment',
            properties: {
              minTotalSpent: { type: 'number', description: 'Minimum total amount spent in INR' },
              maxTotalSpent: { type: 'number', description: 'Maximum total amount spent in INR' },
              minDaysSinceLastOrder: { type: 'number', description: 'Minimum days since last order' },
              maxDaysSinceLastOrder: { type: 'number', description: 'Maximum days since last order' },
              minOrderCount: { type: 'number', description: 'Minimum number of orders' },
              maxOrderCount: { type: 'number', description: 'Maximum number of orders' },
              cities: { type: 'array', items: { type: 'string' }, description: 'Filter by cities' },
              gender: { type: 'string', enum: ['Male', 'Female', 'Other'], description: 'Filter by gender' },
              tags: { type: 'array', items: { type: 'string' }, description: 'Filter by customer tags' },
            },
          },
        },
        required: ['name', 'filters'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'preview_segment',
      description: 'Preview how many customers match filters WITHOUT saving. Use before creating to verify count.',
      parameters: {
        type: 'object',
        properties: {
          filters: {
            type: 'object',
            properties: {
              minTotalSpent: { type: 'number' },
              maxTotalSpent: { type: 'number' },
              minDaysSinceLastOrder: { type: 'number' },
              maxDaysSinceLastOrder: { type: 'number' },
              minOrderCount: { type: 'number' },
              maxOrderCount: { type: 'number' },
              cities: { type: 'array', items: { type: 'string' } },
              gender: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
            },
          },
        },
        required: ['filters'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_campaign',
      description:
        'Draft a campaign for human review. This does NOT send anything — it creates a proposal card with the real audience size and projected delivery outcomes that the marketer must approve with one click before any message goes out. Use this whenever the user wants to reach an audience.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Campaign display name' },
          segmentId: { type: 'string', description: 'ID of the segment to target' },
          channel: { type: 'string', enum: ['WhatsApp', 'SMS', 'Email', 'RCS'], description: 'Messaging channel' },
          messageTemplate: { type: 'string', description: 'Message text with {{name}} and {{city}} tokens for personalisation' },
          objective: { type: 'string', description: 'One-line goal of this campaign (e.g. "win back lapsed VIPs")' },
          variantB: { type: 'string', description: 'Optional second message variant — if provided, the campaign runs a 50/50 A/B test and reports which message won on click-through' },
        },
        required: ['name', 'segmentId', 'channel', 'messageTemplate'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_campaign_stats',
      description: 'Get delivery and engagement stats for a campaign.',
      parameters: {
        type: 'object',
        properties: {
          campaignId: { type: 'string', description: 'Campaign ID to fetch stats for' },
        },
        required: ['campaignId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_segments',
      description: 'List all saved audience segments.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_campaigns',
      description: 'List all campaigns with their current status.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'pause_campaign',
      description: 'Pause a live campaign immediately. Safe and reversible — in-flight messages finish, the rest are held until resumed. Use when the user asks to stop a send or when stats look alarming.',
      parameters: {
        type: 'object',
        properties: {
          campaignId: { type: 'string', description: 'Campaign ID to pause' },
          reason: { type: 'string', description: 'Why you are pausing it' },
        },
        required: ['campaignId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'suggest_opportunities',
      description: 'Analyse the customer base and suggest 2-3 high-impact campaign opportunities.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_brand_profile',
      description: "Update the brand's voice, banned words, or product context. Call this when the marketer tells you how the brand should sound (e.g. \"our voice is playful, never say 'sale'\"). These guidelines are remembered and applied to every future message you draft.",
      parameters: {
        type: 'object',
        properties: {
          voice: { type: 'string', description: 'How the brand should sound' },
          bannedPhrases: { type: 'array', items: { type: 'string' }, description: 'Words/phrases to never use' },
          productContext: { type: 'string', description: 'What the brand sells / key context' },
        },
      },
    },
  },
];
