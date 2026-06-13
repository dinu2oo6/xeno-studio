import { useLiveTickerEvents } from '@/hooks/useLiveCampaign';

const STATUS_ICONS: Record<string, string> = {
  sent: '→', delivered: '✓', opened: '◉', clicked: '★', failed: '✗', read: '✓✓',
};

const STATUS_COLORS: Record<string, string> = {
  sent:      'rgba(232,236,255,0.3)',
  delivered: '#00E5A0',
  opened:    '#6C63FF',
  clicked:   '#FFB800',
  failed:    '#FF4D6A',
  read:      '#00E5A0',
};

export function LiveTicker() {
  const events = useLiveTickerEvents();
  if (events.length === 0) return null;

  const doubled = [...events, ...events];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 overflow-hidden z-40 flex items-center"
      style={{ height: 36, background: '#060B18', borderTop: '1px solid rgba(108,99,255,0.1)' }}
    >
      <div
        className="flex items-center gap-3 px-3 flex-shrink-0"
        style={{ borderRight: '1px solid rgba(108,99,255,0.15)' }}
      >
        <span className="pulse w-1.5 h-1.5 rounded-full" style={{ background: '#00D4FF', display: 'inline-block' }} />
        <span className="font-mono text-xs" style={{ color: '#00D4FF', fontFamily: 'JetBrains Mono', letterSpacing: '0.1em' }}>LIVE</span>
      </div>
      <div className="overflow-hidden flex-1">
        <div className="ticker-content flex items-center gap-10 h-full">
          {doubled.map((ev, i) => (
            <span key={i} className="font-mono text-xs flex items-center gap-1.5" style={{ fontFamily: 'JetBrains Mono' }}>
              <span style={{ color: STATUS_COLORS[ev.eventType] ?? 'rgba(232,236,255,0.3)' }}>
                {STATUS_ICONS[ev.eventType] ?? '·'}
              </span>
              <span style={{ color: 'rgba(232,236,255,0.55)' }}>{ev.customerName}</span>
              <span style={{ color: 'rgba(232,236,255,0.2)' }}>—</span>
              <span style={{
                color: STATUS_COLORS[ev.eventType] ?? 'rgba(232,236,255,0.3)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}>
                {ev.eventType}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
