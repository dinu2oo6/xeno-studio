import { getIdToken } from '@/lib/auth';

const BASE = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001';

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getIdToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...headers, ...(options?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function* streamChat(messages: { role: string; content: string }[]) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ messages }),
  });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try { yield JSON.parse(line.slice(6)); } catch {}
      }
    }
  }
}

export const api = {
  campaigns: {
    list: () => fetchJson<Campaign[]>('/api/campaigns'),
    get: (id: string) => fetchJson<Campaign>(`/api/campaigns/${id}`),
    create: (body: object) => fetchJson<{ campaignId: string; customerCount: number }>('/api/campaigns', { method: 'POST', body: JSON.stringify(body) }),
    communications: (id: string) => fetchJson<Communication[]>(`/api/campaigns/${id}/communications`),
    pause: (id: string, reason?: string) => fetchJson<{ status: string }>(`/api/campaigns/${id}/pause`, { method: 'POST', body: JSON.stringify({ reason }) }),
    resume: (id: string) => fetchJson<{ status: string }>(`/api/campaigns/${id}/resume`, { method: 'POST' }),
  },
  proposals: {
    approve: (id: string, messageTemplate?: string) =>
      fetchJson<{ campaignId: string; customerCount: number; status: string }>(
        `/api/proposals/${id}/approve`,
        { method: 'POST', body: JSON.stringify({ messageTemplate }) },
      ),
    reject: (id: string) =>
      fetchJson<{ status: string }>(`/api/proposals/${id}/reject`, { method: 'POST' }),
  },
  segments: {
    list: () => fetchJson<Segment[]>('/api/segments'),
    create: (body: object) => fetchJson<{ segmentId: string; customerCount: number }>('/api/segments', { method: 'POST', body: JSON.stringify(body) }),
    preview: (filters: object) => fetchJson<SegmentPreview>('/api/segments/preview', { method: 'POST', body: JSON.stringify({ filters }) }),
    delete: (id: string) => fetchJson(`/api/segments/${id}`, { method: 'DELETE' }),
  },
  customers: {
    list: (limit = 1000) => fetchJson<Customer[]>(`/api/customers?limit=${limit}`),
    orders: (id: string) => fetchJson<Order[]>(`/api/customers/${id}/orders`),
    stats: () => fetchJson<{ totalCustomers: number; topCustomers: { name: string; totalSpent: number }[] }>('/api/customers/stats'),
  },
  ai: {
    parseSegment: (prompt: string) =>
      fetchJson<{ logic: 'AND' | 'OR'; conditions: RuleCondition[] }>('/api/ai/parse-segment', { method: 'POST', body: JSON.stringify({ prompt }) }),
    suggestMessages: (segmentName: string, description?: string, goal?: string) =>
      fetchJson<{ variants: MessageVariant[] }>('/api/ai/suggest-messages', { method: 'POST', body: JSON.stringify({ segmentName, description, goal }) }),
  },
};

export interface RuleCondition {
  field: 'totalSpent' | 'orderCount' | 'daysSinceLastOrder' | 'city' | 'gender';
  op: '>' | '>=' | '<' | '<=' | '==' | 'in';
  value: number | string | string[];
}

export interface MessageVariant {
  tone: string;
  message: string;
}

// Result shape returned by the propose_campaign tool — rendered as a ProposalCard.
export interface ProposalResult {
  proposalId: string;
  name: string;
  segmentName: string;
  channel: string;
  messageTemplate: string;
  variantB: string | null;
  audienceCount: number;
  projected: { delivered: number; opened: number; clicked: number };
  status: string;
}

export interface SegmentPreview {
  customerCount: number;
  samples: { id: string; name: string; city: string; totalSpent: number }[];
}

export interface Customer {
  id: string; name: string; email: string; phone: string; city: string;
  gender: string; tags: string[]; totalSpent: number; orderCount: number;
  daysSinceLastOrder: number; lastOrderDate: unknown;
}

export interface Order {
  id: string; customerId: string; amount: number; items: unknown[]; orderDate: unknown;
}

export interface Campaign {
  id: string; name: string; segmentId: string; channel: string;
  messageTemplate: string; status: string; customerCount: number;
  stats: {
    sent: number; delivered: number; opened: number; read: number; clicked: number; failed: number;
    converted?: number; revenue?: number;
  };
  pausedBy?: string;
  pauseReason?: string;
  debrief?: string;
  abTest?: boolean;
  variantB?: string;
  variantStats?: Record<'A' | 'B', { delivered: number; opened: number; clicked: number; failed: number }>;
  createdAt: unknown;
}

export interface Segment {
  id: string; name: string; description: string; customerCount: number;
  filterJson: string; createdByAi: boolean; createdAt: unknown;
}

export interface Communication {
  id: string; campaignId: string; customerId: string;
  customerName: string; channel: string; message: string; status: string;
}
