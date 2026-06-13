import { motion } from 'framer-motion';
import { Plus, Radio, CheckCircle, Clock } from 'lucide-react';
import { useLiveCampaigns } from '@/hooks/useLiveCampaign';
import type { Campaign } from '@/lib/api';

const STATUS_CONFIG: Record<string, { label: string; color: string; glow: string; Icon: typeof CheckCircle }> = {
  sending:  { label: 'LIVE',     color: '#00D4FF', glow: 'rgba(0,212,255,0.25)',    Icon: Radio        },
  complete: { label: 'COMPLETE', color: '#00E5A0', glow: 'rgba(0,229,160,0.15)',    Icon: CheckCircle  },
  draft:    { label: 'DRAFT',    color: 'rgba(232,236,255,0.35)', glow: 'transparent', Icon: Clock    },
};

const CHANNEL_COLORS: Record<string, string> = {
  WhatsApp: '#25D366', SMS: 'rgba(232,236,255,0.4)', Email: '#6C63FF', RCS: '#A855F7',
};

function CampaignCard({ campaign, index, onClick }: { campaign: Campaign; index: number; onClick: () => void }) {
  const status = STATUS_CONFIG[campaign.status] ?? STATUS_CONFIG.complete;
  const StatusIcon = status.Icon;
  const openRate = campaign.stats.delivered > 0
    ? Math.round((campaign.stats.opened / campaign.stats.delivered) * 100) : 0;
  const isLive = campaign.status === 'sending';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4 }}
      whileHover={{ y: -5, boxShadow: `0 20px 60px rgba(108,99,255,0.2)` }}
      onClick={onClick}
      className={`flex-shrink-0 cursor-pointer rounded-2xl overflow-hidden transition-all ${isLive ? 'campaign-active-border' : ''}`}
      style={{
        width: 280,
        background: 'var(--surface)',
        border: isLive ? undefined : '1px solid var(--border)',
      }}
    >
      {/* Number watermark + header */}
      <div className="p-6 pb-0 relative">
        <p
          className="font-serif absolute top-4 right-5 select-none"
          style={{ fontSize: 72, color: 'rgba(108,99,255,0.05)', fontWeight: 700, lineHeight: 1 }}
        >
          {String(index + 1).padStart(2, '0')}
        </p>
        <div className="flex items-center gap-2 mb-4">
          <StatusIcon
            size={12}
            style={{ color: status.color, filter: isLive ? `drop-shadow(0 0 4px ${status.color})` : 'none' }}
            className={isLive ? 'pulse' : ''}
          />
          <span className="font-mono text-xs tracking-widest" style={{ color: status.color, fontFamily: 'JetBrains Mono' }}>
            {status.label}
          </span>
        </div>
      </div>

      <div className="px-6 pb-6">
        <h3 className="font-serif mb-1" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text)' }}>
          {campaign.name}
        </h3>

        <div className="flex items-center gap-2 mb-5">
          <span className="inline-block w-2 h-2 rounded-full" style={{ background: CHANNEL_COLORS[campaign.channel] ?? 'rgba(232,236,255,0.3)' }} />
          <span className="text-sm" style={{ color: 'var(--muted)' }}>{campaign.channel}</span>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="rounded-xl p-3" style={{ background: 'rgba(232,236,255,0.04)', border: '1px solid rgba(232,236,255,0.06)' }}>
            <p className="font-mono font-bold text-xl" style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono' }}>
              {campaign.customerCount.toLocaleString()}
            </p>
            <p className="font-mono text-xs mt-0.5" style={{ color: 'var(--muted)' }}>REACHED</p>
          </div>
          <div className="rounded-xl p-3" style={{ background: 'rgba(108,99,255,0.08)', border: '1px solid rgba(108,99,255,0.15)' }}>
            <p className="font-mono font-bold text-xl" style={{ color: '#6C63FF', fontFamily: 'JetBrains Mono' }}>
              {openRate}%
            </p>
            <p className="font-mono text-xs mt-0.5" style={{ color: 'var(--muted)' }}>OPENED</p>
          </div>
        </div>

        {/* Live progress bar */}
        {isLive && (
          <div className="mb-4">
            <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(232,236,255,0.06)' }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF)', boxShadow: '0 0 8px rgba(0,212,255,0.5)' }}
                initial={{ width: 0 }}
                animate={{ width: `${campaign.stats.delivered > 0 ? Math.round(((campaign.stats.delivered + campaign.stats.failed) / campaign.customerCount) * 100) : 5}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </div>
        )}

        <button
          className="w-full py-2.5 rounded-xl text-sm font-medium transition-all"
          style={{
            background: isLive ? 'rgba(0,212,255,0.08)' : 'rgba(108,99,255,0.1)',
            color: isLive ? '#00D4FF' : '#6C63FF',
            border: `1px solid ${isLive ? 'rgba(0,212,255,0.2)' : 'rgba(108,99,255,0.2)'}`,
            cursor: 'pointer',
          }}
        >
          {isLive ? 'Watch Live →' : campaign.status === 'draft' ? 'Launch →' : 'View Story →'}
        </button>
      </div>
    </motion.div>
  );
}

function NewCampaignCard({ onOpenAI }: { onOpenAI: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5, boxShadow: '0 16px 48px rgba(108,99,255,0.15)', borderColor: 'rgba(108,99,255,0.4)' }}
      onClick={onOpenAI}
      className="flex-shrink-0 cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-3 transition-all"
      style={{
        width: 280, height: 340,
        border: '2px dashed rgba(108,99,255,0.2)',
        background: 'rgba(108,99,255,0.03)',
      }}
    >
      <div
        className="w-12 h-12 rounded-xl flex items-center justify-center"
        style={{ background: 'rgba(108,99,255,0.12)', border: '1px solid rgba(108,99,255,0.25)' }}
      >
        <Plus size={20} style={{ color: '#6C63FF' }} />
      </div>
      <p className="font-serif text-base font-semibold" style={{ color: 'rgba(232,236,255,0.7)' }}>New Campaign</p>
      <p className="text-xs text-center px-6" style={{ color: 'var(--muted)' }}>
        Ask the AI to build one for you
      </p>
    </motion.div>
  );
}

export function CampaignGallery({ onSelectCampaign, onOpenAI }: {
  onSelectCampaign: (id: string) => void;
  onOpenAI: () => void;
}) {
  const { campaigns, loading } = useLiveCampaigns();

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <p className="font-mono text-xs tracking-widest mb-3" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
          YOUR CAMPAIGNS
        </p>
        <h1
          className="font-serif"
          style={{
            fontSize: 42, fontWeight: 700,
            background: 'linear-gradient(135deg, #E8ECFF 0%, #6C63FF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          Campaigns
        </h1>
        <div className="mt-3 h-px w-16" style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF, transparent)' }} />
      </motion.div>

      {loading ? (
        <div className="flex gap-5">
          {[1, 2, 3].map(i => (
            <div key={i} className="skeleton flex-shrink-0 rounded-2xl" style={{ width: 280, height: 340 }} />
          ))}
        </div>
      ) : (
        <div className="flex gap-5 overflow-x-auto pb-6" style={{ scrollSnapType: 'x mandatory' }}>
          <div style={{ scrollSnapAlign: 'start' }}>
            <NewCampaignCard onOpenAI={onOpenAI} />
          </div>
          {campaigns.map((c, i) => (
            <div key={c.id} style={{ scrollSnapAlign: 'start' }}>
              <CampaignCard campaign={c} index={i} onClick={() => onSelectCampaign(c.id)} />
            </div>
          ))}
        </div>
      )}

      {!loading && campaigns.length === 0 && (
        <div className="text-center py-24">
          <p className="font-serif text-2xl mb-2" style={{ color: 'var(--muted)' }}>No campaigns yet</p>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Open the Strategy Panel and tell the AI who to reach</p>
        </div>
      )}
    </div>
  );
}
