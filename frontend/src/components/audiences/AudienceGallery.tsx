import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Sparkles, Trash2, Plus } from 'lucide-react';
import { api, type Segment, type RuleCondition } from '@/lib/api';
import { RuleBuilder } from './RuleBuilder';
import { LaunchModal } from '@/components/campaigns/LaunchModal';

const OP_LABEL: Record<string, string> = { '>': '>', '>=': '≥', '<': '<', '<=': '≤', '==': '=', in: 'in' };
const FIELD_LABEL: Record<string, string> = {
  totalSpent: 'spent', orderCount: 'orders', daysSinceLastOrder: 'days inactive', city: 'city', gender: 'gender',
};

function describeFilters(filterJson: string): string {
  try {
    const parsed = JSON.parse(filterJson);
    if (Array.isArray(parsed.conditions)) {
      const joiner = parsed.logic === 'OR' ? ' OR ' : ' · ';
      return (parsed.conditions as RuleCondition[])
        .map(c => `${FIELD_LABEL[c.field] ?? c.field} ${OP_LABEL[c.op] ?? c.op} ${Array.isArray(c.value) ? c.value.join('/') : c.value}`)
        .slice(0, 4)
        .join(joiner);
    }
    return Object.entries(parsed)
      .map(([k, v]) => {
        if (k === 'minTotalSpent') return `₹${v}+ spent`;
        if (k === 'maxTotalSpent') return `≤₹${v} spent`;
        if (k === 'minDaysSinceLastOrder') return `${v}d+ inactive`;
        if (k === 'maxDaysSinceLastOrder') return `≤${v}d inactive`;
        if (k === 'minOrderCount') return `${v}+ orders`;
        if (k === 'maxOrderCount') return `≤${v} orders`;
        if (k === 'cities') return (v as string[]).join(', ');
        if (k === 'gender') return v as string;
        return null;
      })
      .filter(Boolean)
      .slice(0, 3)
      .join(' · ');
  } catch {
    return '';
  }
}

function AudienceCard({ segment, index, onCampaign, onDelete }: {
  segment: Segment; index: number;
  onCampaign: (seg: Segment) => void;
  onDelete: (id: string) => void;
}) {
  const filterText = describeFilters(segment.filterJson);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      whileHover={{ y: -4, boxShadow: '0 16px 48px rgba(108,99,255,0.15)', borderColor: 'rgba(108,99,255,0.3)' }}
      className="rounded-2xl p-7 relative group transition-all"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      {/* Watermark number */}
      <p
        className="font-serif absolute top-4 right-5 select-none"
        style={{ fontSize: 64, color: 'rgba(108,99,255,0.05)', fontWeight: 700, lineHeight: 1 }}
      >
        {String(index + 1).padStart(2, '0')}
      </p>

      {segment.createdByAi && (
        <div className="flex items-center gap-1.5 mb-4">
          <Sparkles size={11} style={{ color: '#FFB800' }} />
          <span className="font-mono text-xs" style={{ color: '#FFB800', fontFamily: 'JetBrains Mono' }}>AI CREATED</span>
        </div>
      )}

      <h3 className="font-serif mb-1 pr-12" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text)' }}>
        {segment.name}
      </h3>

      {segment.description && (
        <p className="text-sm mb-4 leading-relaxed" style={{ color: 'var(--muted)' }}>{segment.description}</p>
      )}

      <div className="mb-5">
        <p className="font-mono text-xs mb-1" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>FILTERS</p>
        <p className="text-sm" style={{ color: 'rgba(0,212,255,0.8)' }}>{filterText || 'All customers'}</p>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p
            className="font-mono font-bold text-2xl"
            style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono' }}
          >
            {segment.customerCount.toLocaleString()}
          </p>
          <p className="font-mono text-xs mt-0.5" style={{ color: 'var(--muted)' }}>CUSTOMERS</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onDelete(segment.id)}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-2 rounded-lg"
            style={{
              border: 'none',
              background: 'rgba(255,77,106,0.08)',
              cursor: 'pointer',
              color: '#FF4D6A',
            }}
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={() => onCampaign(segment)}
            className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
            style={{
              background: 'rgba(108,99,255,0.12)',
              color: '#6C63FF',
              border: '1px solid rgba(108,99,255,0.25)',
              cursor: 'pointer',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLButtonElement).style.background = 'rgba(108,99,255,0.22)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLButtonElement).style.background = 'rgba(108,99,255,0.12)';
            }}
          >
            Run Campaign
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export function AudienceGallery({ onOpenAI, onCampaignLaunched }: {
  onOpenAI: (msg?: string) => void;
  onCampaignLaunched: (campaignId: string) => void;
}) {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [loading, setLoading] = useState(true);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [launchSegment, setLaunchSegment] = useState<Segment | null>(null);

  const load = () => {
    api.segments.list().then(s => { setSegments(s); setLoading(false); }).catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id: string) => {
    await api.segments.delete(id);
    setSegments(s => s.filter(seg => seg.id !== id));
  };

  const handleCampaign = (seg: Segment) => setLaunchSegment(seg);

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex items-end justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Users size={16} style={{ color: '#6C63FF' }} />
            <p className="font-mono text-xs tracking-widest" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
              YOUR AUDIENCES
            </p>
          </div>
          <h1
            className="font-serif"
            style={{
              fontSize: 42, fontWeight: 700,
              background: 'linear-gradient(135deg, #E8ECFF 0%, #6C63FF 100%)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
            }}
          >
            Audiences
          </h1>
          <div className="mt-3 h-px w-16" style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF, transparent)' }} />
        </div>
        <button
          onClick={() => setBuilderOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium"
          style={{
            background: 'linear-gradient(135deg, #6C63FF, #00D4FF)',
            color: '#fff', border: 'none', cursor: 'pointer',
            boxShadow: '0 4px 20px rgba(108,99,255,0.35)',
          }}
        >
          <Plus size={15} /> Build audience
        </button>
      </motion.div>

      {/* AI create banner */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        className="rounded-2xl p-5 mb-8 flex items-center gap-4 cursor-pointer transition-all"
        style={{
          background: 'linear-gradient(135deg, rgba(108,99,255,0.08) 0%, rgba(0,212,255,0.05) 100%)',
          border: '1px solid rgba(108,99,255,0.25)',
        }}
        onClick={() => onOpenAI('Create a new audience segment for me. Ask me who I want to target.')}
        onMouseEnter={e => {
          (e.currentTarget as HTMLDivElement).style.borderColor = 'rgba(108,99,255,0.5)';
          (e.currentTarget as HTMLDivElement).style.boxShadow = '0 8px 32px rgba(108,99,255,0.12)';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLDivElement).style.borderColor = 'rgba(108,99,255,0.25)';
          (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
        }}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(108,99,255,0.15)', border: '1px solid rgba(108,99,255,0.3)' }}
        >
          <Sparkles size={16} style={{ color: '#6C63FF' }} />
        </div>
        <div>
          <p className="font-medium text-sm" style={{ color: 'var(--text)' }}>Let AI build an audience for you</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>Describe who you want to reach in plain English</p>
        </div>
      </motion.div>

      {loading ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {[1, 2, 3].map(i => <div key={i} className="skeleton rounded-2xl" style={{ height: 220 }} />)}
        </div>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {segments.map((seg, i) => (
            <AudienceCard key={seg.id} segment={seg} index={i} onCampaign={handleCampaign} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {!loading && segments.length === 0 && (
        <div className="text-center py-24">
          <p className="font-serif text-2xl mb-2" style={{ color: 'var(--muted)' }}>No audiences yet</p>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Build one with rules, or ask the AI</p>
        </div>
      )}

      <RuleBuilder open={builderOpen} onClose={() => setBuilderOpen(false)} onCreated={load} />
      <LaunchModal
        segment={launchSegment}
        onClose={() => setLaunchSegment(null)}
        onLaunched={onCampaignLaunched}
      />
    </div>
  );
}
