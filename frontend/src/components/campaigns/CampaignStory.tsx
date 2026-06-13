import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Zap, ShieldAlert, Play } from 'lucide-react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useLiveCampaign } from '@/hooks/useLiveCampaign';
import { api, streamChat, type Communication } from '@/lib/api';

const STATUS_COLOR: Record<string, string> = {
  delivered: '#00E5A0',
  opened:    '#6C63FF',
  clicked:   '#FFB800',
  failed:    '#FF4D6A',
  sent:      'rgba(232,236,255,0.35)',
  read:      '#00E5A0',
};

export function CampaignStory({ campaignId, onBack }: { campaignId: string; onBack: () => void }) {
  const { campaign, recentEvents } = useLiveCampaign(campaignId);
  const [aiDebrief, setAiDebrief] = useState('');
  const [comms, setComms] = useState<Communication[]>([]);
  const [showLog, setShowLog] = useState(false);

  useEffect(() => {
    if (!showLog || comms.length > 0) return;
    api.campaigns.communications(campaignId).then(setComms).catch(() => {});
  }, [showLog, campaignId, comms.length]);

  const [resuming, setResuming] = useState(false);
  const stats = campaign?.stats;
  const openRate = stats?.delivered ? Math.round((stats.opened / stats.delivered) * 100) : 0;
  const isPaused = campaign?.status === 'paused';
  const byWatchdog = campaign?.pausedBy === 'watchdog';

  const resume = async () => {
    setResuming(true);
    try { await api.campaigns.resume(campaignId); } catch { /* live state updates via snapshot */ }
    finally { setResuming(false); }
  };

  useEffect(() => {
    if (!campaign || campaign.status !== 'complete' || aiDebrief) return;
    // Prefer the debrief the backend generated and stored on completion (also saved as a
    // learning). Only fall back to generating one client-side if none exists yet.
    if (campaign.debrief) { setAiDebrief(campaign.debrief); return; }
    const timer = setTimeout(() => {
      if (campaign.debrief) return;
      (async () => {
        try {
          let text = '';
          for await (const ev of streamChat([
            { role: 'user', content: `Call get_campaign_stats for campaign ID: ${campaignId}. Then give me a 2-sentence debrief of performance.` },
          ])) {
            if (ev.type === 'text') { text += ev.delta; setAiDebrief(text); }
          }
        } catch { /* debrief is best-effort */ }
      })();
    }, 2500);
    return () => clearTimeout(timer);
  }, [campaign?.status, campaign?.debrief, campaignId, aiDebrief]);

  if (!campaign) return (
    <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <div className="skeleton w-96 h-64 rounded-2xl" />
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      {/* Back */}
      <motion.button
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        onClick={onBack}
        className="flex items-center gap-2 mb-8 text-sm transition-colors"
        style={{ color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer' }}
        onMouseEnter={e => (e.currentTarget.style.color = '#6C63FF')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted)')}
      >
        <ArrowLeft size={14} /> Back to Campaigns
      </motion.button>

      {/* Campaign title */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-2">
          <span
            className="font-mono text-xs px-2.5 py-1 rounded-full"
            style={{ background: 'rgba(0,229,160,0.1)', color: '#00E5A0', fontFamily: 'JetBrains Mono' }}
          >
            {campaign.channel}
          </span>
          <span className="font-mono text-xs" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
            {campaign.customerCount.toLocaleString()} customers
          </span>
        </div>
        <h1
          className="font-serif mb-2"
          style={{
            fontSize: 40, fontWeight: 700,
            background: 'linear-gradient(135deg, #E8ECFF 0%, #6C63FF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          {campaign.name}
        </h1>
        <div className="h-px w-16 mb-8" style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF)' }} />
      </motion.div>

      {/* Paused banner — surfaces watchdog auto-pauses prominently with a resume action */}
      {isPaused && (
        <motion.div
          initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4 rounded-2xl px-6 py-4 mb-8"
          style={{ background: 'rgba(255,77,106,0.08)', border: '1px solid rgba(255,77,106,0.35)' }}
        >
          <ShieldAlert size={22} style={{ color: '#FF4D6A', flexShrink: 0 }} />
          <div className="flex-1">
            <p className="text-sm font-semibold" style={{ color: '#FF4D6A' }}>
              {byWatchdog ? 'Auto-paused by the watchdog' : 'Campaign paused'}
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
              {campaign?.pauseReason ?? 'Delivery is held — in-flight messages finished, the rest are waiting.'}
            </p>
          </div>
          <button
            onClick={resume} disabled={resuming}
            className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg transition-all"
            style={{ background: 'linear-gradient(135deg, #6C63FF, #00D4FF)', color: '#fff', border: 'none', cursor: resuming ? 'wait' : 'pointer' }}
          >
            <Play size={12} /> {resuming ? 'Resuming…' : 'Resume'}
          </button>
        </motion.div>
      )}

      {/* Hero stat */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
        className="rounded-3xl p-10 mb-8 text-center relative overflow-hidden"
        style={{ background: 'var(--surface)', border: '1px solid rgba(108,99,255,0.2)' }}
      >
        <div style={{
          position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
          width: 400, height: 400, pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(108,99,255,0.08) 0%, transparent 70%)',
        }} />
        <p
          className="font-mono relative z-10"
          style={{
            fontSize: 120, lineHeight: 1, fontWeight: 700, fontFamily: 'JetBrains Mono',
            background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          <AnimatedNumber end={openRate} duration={1.5} /><span style={{ fontSize: 60 }}>%</span>
        </p>
        <p className="font-serif text-xl mt-2 relative z-10" style={{ color: 'var(--text)', fontWeight: 500 }}>
          of your audience opened this
        </p>
        <p className="text-sm mt-1 relative z-10" style={{ color: 'var(--muted)' }}>
          based on {stats?.delivered.toLocaleString()} delivered messages
        </p>
      </motion.div>

      {/* Revenue attribution — appears once an order is credited back to this campaign */}
      {(stats?.converted ?? 0) > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-6 rounded-2xl px-7 py-5 mb-8"
          style={{ background: 'rgba(0,229,160,0.07)', border: '1px solid rgba(0,229,160,0.3)' }}
        >
          <div>
            <p className="font-mono font-bold text-3xl" style={{ color: '#00E5A0', fontFamily: 'JetBrains Mono' }}>
              ₹{Number(stats?.revenue ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="font-mono text-xs mt-1" style={{ color: 'var(--muted)' }}>REVENUE ATTRIBUTED</p>
          </div>
          <div className="h-10 w-px" style={{ background: 'rgba(0,229,160,0.25)' }} />
          <div>
            <p className="font-mono font-bold text-3xl" style={{ color: '#00E5A0', fontFamily: 'JetBrains Mono' }}>
              <AnimatedNumber end={stats?.converted ?? 0} duration={1} />
            </p>
            <p className="font-mono text-xs mt-1" style={{ color: 'var(--muted)' }}>ORDERS DRIVEN</p>
          </div>
          <p className="text-sm ml-auto max-w-xs" style={{ color: 'var(--muted)' }}>
            Orders placed by recipients who engaged with this campaign, credited automatically.
          </p>
        </motion.div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: 'DELIVERED', val: stats?.delivered ?? 0, total: campaign.customerCount, color: '#00E5A0' },
          { label: 'OPENED',    val: stats?.opened    ?? 0, total: stats?.delivered ?? 0,  color: '#6C63FF' },
          { label: 'CLICKED',   val: stats?.clicked   ?? 0, total: stats?.opened    ?? 0,  color: '#FFB800' },
          { label: 'FAILED',    val: stats?.failed    ?? 0, total: campaign.customerCount,  color: '#FF4D6A' },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.07 }}
            className="rounded-2xl p-5"
            style={{ background: 'var(--surface)', border: `1px solid ${s.color}22` }}
          >
            <p className="font-mono font-bold text-3xl mb-1" style={{ color: s.color, fontFamily: 'JetBrains Mono' }}>
              <AnimatedNumber end={s.val} duration={1} />
            </p>
            <p className="font-mono text-xs mb-1" style={{ color: 'var(--muted)' }}>{s.label}</p>
            <p className="font-mono text-xs" style={{ color: s.color, fontFamily: 'JetBrains Mono' }}>
              {s.total > 0 ? Math.round((s.val / s.total) * 100) : 0}%
            </p>
          </motion.div>
        ))}
      </div>

      {/* A/B test comparison — which message variant won on click-through */}
      {campaign.abTest && campaign.variantStats && (
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-7 mb-8"
          style={{ background: 'rgba(0,212,255,0.05)', border: '1px solid rgba(0,212,255,0.25)' }}
        >
          <p className="font-mono text-xs tracking-widest mb-4" style={{ color: '#00D4FF', fontFamily: 'JetBrains Mono' }}>
            A/B TEST — CLICK-THROUGH BY VARIANT
          </p>
          <div className="grid grid-cols-2 gap-4">
            {(['A', 'B'] as const).map(v => {
              const vs = campaign.variantStats![v];
              const ctr = vs.opened ? Math.round((vs.clicked / vs.opened) * 100) : 0;
              const other = campaign.variantStats![v === 'A' ? 'B' : 'A'];
              const otherCtr = other.opened ? (other.clicked / other.opened) : 0;
              const won = (vs.opened ? vs.clicked / vs.opened : 0) >= otherCtr;
              return (
                <div key={v} className="rounded-xl p-4" style={{ background: 'var(--surface)', border: `1px solid ${won ? 'rgba(0,229,160,0.4)' : 'var(--border)'}` }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Variant {v}</span>
                    {won && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full" style={{ background: 'rgba(0,229,160,0.15)', color: '#00E5A0' }}>WINNER</span>}
                  </div>
                  <p className="font-mono text-2xl font-bold" style={{ color: won ? '#00E5A0' : 'var(--muted)' }}>{ctr}%</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{vs.clicked}/{vs.opened} opens clicked</p>
                  <p className="text-xs mt-2 leading-relaxed" style={{ color: 'rgba(232,236,255,0.5)' }}>
                    {v === 'B' ? campaign.variantB : campaign.messageTemplate}
                  </p>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* AI Debrief */}
      {aiDebrief && (
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-7 mb-8"
          style={{ background: 'rgba(108,99,255,0.06)', border: '1px solid rgba(108,99,255,0.2)' }}
        >
          <div className="flex items-center gap-2 mb-3">
            <Zap size={14} style={{ color: '#6C63FF' }} />
            <p className="font-mono text-xs tracking-widest" style={{ color: '#6C63FF', fontFamily: 'JetBrains Mono' }}>AI DEBRIEF</p>
          </div>
          <p className="font-serif text-lg leading-relaxed" style={{ color: 'var(--text)', fontWeight: 400 }}>{aiDebrief}</p>
        </motion.div>
      )}

      {/* Live events */}
      {recentEvents.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
          <p className="font-mono text-xs tracking-widest mb-4" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
            LIVE EVENT FEED
          </p>
          <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {recentEvents.slice(0, 12).map((ev, i) => (
              <div
                key={i}
                className="flex items-center gap-4 px-5 py-3"
                style={{
                  borderBottom: i < 11 ? '1px solid rgba(108,99,255,0.08)' : 'none',
                  background: i % 2 === 0 ? 'var(--surface)' : 'rgba(108,99,255,0.03)',
                }}
              >
                <span className="font-mono text-xs w-16" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                  {ev.ts}
                </span>
                <span className="text-sm flex-1" style={{ color: 'var(--text)' }}>{ev.customerName}</span>
                <span
                  className="font-mono text-xs px-2.5 py-0.5 rounded-full"
                  style={{ background: `${STATUS_COLOR[ev.eventType]}18`, color: STATUS_COLOR[ev.eventType], fontFamily: 'JetBrains Mono' }}
                >
                  {ev.eventType.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Per-customer delivery log — the real communications, personalised */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-8">
        <button
          onClick={() => setShowLog(!showLog)}
          className="font-mono text-xs tracking-widest mb-4 flex items-center gap-2"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: showLog ? '#6C63FF' : 'var(--muted)', fontFamily: 'JetBrains Mono' }}
        >
          {showLog ? '▾' : '▸'} DELIVERY LOG — PER-CUSTOMER MESSAGES
        </button>
        {showLog && (
          <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {comms.length === 0 ? (
              <p className="text-sm text-center py-8" style={{ color: 'var(--muted)' }}>Loading communications…</p>
            ) : comms.slice(0, 30).map((c, i) => (
              <div
                key={c.id}
                className="flex items-start gap-4 px-5 py-3"
                style={{
                  borderBottom: '1px solid rgba(108,99,255,0.08)',
                  background: i % 2 === 0 ? 'var(--surface)' : 'rgba(108,99,255,0.03)',
                }}
              >
                <div className="w-44 flex-shrink-0">
                  <p className="text-sm" style={{ color: 'var(--text)' }}>{c.customerName}</p>
                  <p className="font-mono text-xs" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>{c.channel}</p>
                </div>
                <p className="text-sm flex-1 leading-relaxed" style={{ color: 'rgba(232,236,255,0.6)' }}>{c.message}</p>
                <span
                  className="font-mono text-xs px-2.5 py-0.5 rounded-full flex-shrink-0"
                  style={{
                    background: `${STATUS_COLOR[c.status] ?? 'rgba(232,236,255,0.1)'}18`,
                    color: STATUS_COLOR[c.status] ?? 'var(--muted)',
                    fontFamily: 'JetBrains Mono',
                  }}
                >
                  {c.status.toUpperCase()}
                </span>
              </div>
            ))}
            {comms.length > 30 && (
              <p className="text-xs text-center py-3" style={{ color: 'var(--muted)' }}>
                showing 30 of {comms.length} communications
              </p>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
