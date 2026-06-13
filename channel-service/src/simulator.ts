export type EventType = 'sent' | 'delivered' | 'failed' | 'opened' | 'read' | 'clicked';

export interface SimulatedEvent {
  commId: string;
  externalId: string;
  eventType: EventType;
  delayMs: number;
  metadata?: Record<string, unknown>;
}

function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Chaos injection: temporarily override the baseline 5% failure rate to simulate a
// vendor outage. Used to demonstrate the anomaly watchdog auto-pausing a bad send.
let failRateOverride: { rate: number; until: number } | null = null;

export function setFailRateOverride(rate: number, durationMs: number) {
  failRateOverride = { rate, until: Date.now() + durationMs };
}

function currentFailRate(): number {
  if (failRateOverride && Date.now() < failRateOverride.until) return failRateOverride.rate;
  failRateOverride = null;
  return 0.05; // baseline 5%
}

export function simulateEvents(commId: string, externalId: string): SimulatedEvent[] {
  const events: SimulatedEvent[] = [];

  // Always: sent immediately
  events.push({ commId, externalId, eventType: 'sent', delayMs: rand(100, 800) });

  const roll = Math.random();

  if (roll < currentFailRate()) {
    // 5% fail
    events.push({ commId, externalId, eventType: 'failed', delayMs: rand(1000, 4000) });
    return events;
  }

  // 95% delivered
  const deliveredAt = rand(1000, 6000);
  events.push({ commId, externalId, eventType: 'delivered', delayMs: deliveredAt });

  // 40% opened (of delivered)
  if (Math.random() < 0.40) {
    const openedAt = deliveredAt + rand(3000, 15000);
    events.push({ commId, externalId, eventType: 'opened', delayMs: openedAt });

    // 38% read (of opened)
    if (Math.random() < 0.38) {
      events.push({ commId, externalId, eventType: 'read', delayMs: openedAt + rand(2000, 8000) });
    }

    // 15% clicked (of opened)
    if (Math.random() < 0.15) {
      const clickedAt = openedAt + rand(5000, 20000);
      events.push({
        commId, externalId, eventType: 'clicked', delayMs: clickedAt,
        metadata: { url: 'https://vibeandco.in/sale?utm_campaign=crm' }
      });
    }
  }

  return events;
}
