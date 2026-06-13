import { motion } from 'framer-motion';
import { Bot, ShieldAlert, User, Activity } from 'lucide-react';
import { useLiveActivity, type ActivityEntry } from '@/hooks/useLiveCampaign';

// Map an actor to its visual identity. The agent, the autonomous watchdog, and humans
// are visually distinct so the timeline reads at a glance as "who did what".
function actorStyle(actor: string): { icon: typeof Bot; color: string; label: string } {
  if (actor === 'agent') return { icon: Bot, color: '#6C63FF', label: 'Copilot' };
  if (actor === 'watchdog') return { icon: ShieldAlert, color: '#FF4D6A', label: 'Watchdog' };
  if (actor === 'system') return { icon: Activity, color: '#00D4FF', label: 'System' };
  return { icon: User, color: '#00E5A0', label: actor.split('@')[0] };
}

function timeAgo(entry: ActivityEntry): string {
  if (!entry.createdAt?.seconds) return 'just now';
  const diff = Math.max(0, Date.now() / 1000 - entry.createdAt.seconds);
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function Row({ entry, isFirst }: { entry: ActivityEntry; isFirst: boolean }) {
  const { icon: Icon, color, label } = actorStyle(entry.actor);
  return (
    <motion.div
      initial={isFirst ? { opacity: 0, y: -8 } : false}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3 px-5 py-3.5"
      style={{ borderBottom: '1px solid rgba(108,99,255,0.07)' }}
    >
      <div className="flex flex-col items-center pt-0.5">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: `${color}1a`, border: `1px solid ${color}40` }}>
          <Icon size={15} style={{ color }} />
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-semibold" style={{ color }}>{label}</span>
          <span className="text-sm" style={{ color: 'var(--text)' }}>{entry.action}</span>
          <span className="text-[10px] ml-auto shrink-0" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
            {timeAgo(entry)}
          </span>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>{entry.detail}</p>
      </div>
    </motion.div>
  );
}

export function ActivityFeed() {
  const entries = useLiveActivity(60);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-8 pt-8 pb-5">
        <div className="flex items-center gap-2.5">
          <Activity size={20} style={{ color: '#6C63FF' }} />
          <h1 className="font-serif text-2xl font-semibold" style={{ color: 'var(--text)' }}>Activity</h1>
          <span className="flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full ml-1"
            style={{ background: 'rgba(0,229,160,0.1)', color: '#00E5A0', fontFamily: 'JetBrains Mono' }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#00E5A0' }} /> LIVE
          </span>
        </div>
        <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
          Every action in the system — by the AI, the watchdog, or you — through one verified layer.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto mx-8 mb-8 rounded-2xl"
        style={{ background: 'rgba(232,236,255,0.025)', border: '1px solid rgba(108,99,255,0.12)' }}>
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 py-20">
            <Activity size={28} style={{ color: 'rgba(108,99,255,0.4)' }} />
            <p className="text-sm" style={{ color: 'var(--muted)' }}>No activity yet — ask the Copilot to propose a campaign.</p>
          </div>
        ) : (
          entries.map((e, i) => <Row key={e.id} entry={e} isFirst={i === 0} />)
        )}
      </div>
    </div>
  );
}
