import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Zap } from 'lucide-react';
import { api, streamChat } from '@/lib/api';
import { useLiveCampaigns } from '@/hooks/useLiveCampaign';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';

interface Opportunity {
  title: string; description: string; customerCount: number;
  suggestedChannel: string; priority: number;
}

function formatDate() {
  return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function MorningBrief({ onNav, onOpenAI }: { onNav: (id: string) => void; onOpenAI: (msg?: string) => void }) {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [customerStats, setCustomerStats] = useState<{ totalCustomers: number } | null>(null);
  const { campaigns } = useLiveCampaigns();

  useEffect(() => {
    api.customers.stats().then(s => setCustomerStats(s)).catch(() => {});
    (async () => {
      try {
        for await (const ev of streamChat([
          { role: 'user', content: 'Call suggest_opportunities and return the result as JSON only.' },
        ])) {
          if (ev.type === 'tool_result' && ev.name === 'suggest_opportunities') {
            setOpportunities(ev.result as Opportunity[]);
          }
        }
      } catch {}
    })();
  }, []);

  const lastCampaign = campaigns[0];

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-12">
        <p className="font-mono text-xs tracking-widest mb-3" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
          {formatDate()}
        </p>
        <h1
          className="font-serif"
          style={{
            fontSize: 52, fontWeight: 700, lineHeight: 1.1,
            background: 'linear-gradient(135deg, #E8ECFF 0%, #6C63FF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          Good morning.
        </h1>
        <p className="font-serif mt-1" style={{ fontSize: 52, fontWeight: 600, lineHeight: 1.1, color: 'var(--muted)' }}>
          Here's what matters today.
        </p>
        <div
          className="mt-5 h-px w-28"
          style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF, transparent)' }}
        />
      </motion.div>

      {/* Customer count */}
      {customerStats && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
          className="mb-10 flex items-baseline gap-3"
        >
          <span
            className="font-mono"
            style={{
              fontSize: 72, lineHeight: 1,
              background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 100%)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
              fontFamily: 'JetBrains Mono', fontWeight: 700,
            }}
          >
            <AnimatedNumber end={customerStats.totalCustomers} duration={1.5} separator="," />
          </span>
          <span className="font-serif text-xl" style={{ color: 'var(--muted)' }}>shoppers in your database</span>
        </motion.div>
      )}

      {/* Opportunities */}
      {opportunities.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <div className="flex items-center gap-2 mb-5">
            <Zap size={14} style={{ color: '#FFB800' }} />
            <p className="font-mono text-xs tracking-widest" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
              THREE OPPORTUNITIES YOUR DATA IS SHOWING
            </p>
          </div>

          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
            {opportunities.map((opp, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.1 }}
                whileHover={{ y: -4, boxShadow: '0 16px 48px rgba(108,99,255,0.15)', borderColor: 'rgba(108,99,255,0.4)' }}
                className="cursor-pointer rounded-2xl p-7 transition-all relative overflow-hidden"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                onClick={() => onOpenAI(`Let's act on opportunity ${i + 1}: "${opp.title}". Build the segment and suggest a campaign.`)}
              >
                <p
                  className="font-serif absolute top-4 right-5 select-none"
                  style={{ fontSize: 56, color: 'rgba(108,99,255,0.06)', lineHeight: 1, fontWeight: 700 }}
                >
                  {String(i + 1).padStart(2, '0')}
                </p>
                <h3 className="font-serif mb-2 pr-12" style={{ fontSize: 18, fontWeight: 600, color: 'var(--text)' }}>
                  {opp.title}
                </h3>
                <p className="text-sm mb-5 leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {opp.description}
                </p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs mb-0.5" style={{ color: 'var(--muted)' }}>AUDIENCE</p>
                    <p className="font-mono font-bold" style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono' }}>
                      {opp.customerCount.toLocaleString()} people
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs px-2.5 py-1 rounded-full font-mono"
                      style={{ background: 'rgba(108,99,255,0.12)', color: '#6C63FF', fontFamily: 'JetBrains Mono' }}
                    >
                      {opp.suggestedChannel}
                    </span>
                    <ArrowRight size={14} style={{ color: 'var(--muted)' }} />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Last campaign snapshot */}
      {lastCampaign && (
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}
          className="mt-12 rounded-2xl p-8"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <p className="font-mono text-xs tracking-widest mb-6" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
            LAST CAMPAIGN SNAPSHOT
          </p>
          <div className="grid grid-cols-4 gap-6 mb-4">
            {[
              { label: 'SENT',      val: lastCampaign.customerCount,      color: 'var(--text)'    },
              { label: 'DELIVERED', val: lastCampaign.stats.delivered,    color: 'var(--success)' },
              { label: 'OPENED',    val: lastCampaign.stats.opened,       color: '#6C63FF'        },
              { label: 'CLICKED',   val: lastCampaign.stats.clicked,      color: 'var(--gold)'    },
            ].map(s => (
              <div key={s.label}>
                <p className="font-mono font-bold" style={{ fontSize: 40, color: s.color, lineHeight: 1, fontFamily: 'JetBrains Mono' }}>
                  <AnimatedNumber end={s.val} duration={1.2} />
                </p>
                <p className="font-mono text-xs mt-1 tracking-widest" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                  {s.label}
                </p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {lastCampaign.name} · {lastCampaign.channel}
            </p>
            <button
              onClick={() => onNav('campaigns')}
              className="text-sm flex items-center gap-1 transition-colors"
              style={{ color: '#6C63FF', background: 'none', border: 'none', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#00D4FF')}
              onMouseLeave={e => (e.currentTarget.style.color = '#6C63FF')}
            >
              View all campaigns <ArrowRight size={12} />
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
