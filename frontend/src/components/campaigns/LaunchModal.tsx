import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Rocket, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { api, type Segment, type MessageVariant } from '@/lib/api';

const CHANNELS = ['WhatsApp', 'SMS', 'Email'] as const;

const TONE_COLORS: Record<string, string> = {
  warm: '#00E5A0', urgent: '#FFB800', exclusive: '#6C63FF',
};

interface Props {
  segment: Segment | null;
  onClose: () => void;
  onLaunched: (campaignId: string) => void;
}

export function LaunchModal({ segment, onClose, onLaunched }: Props) {
  const [channel, setChannel] = useState<string>('WhatsApp');
  const [variants, setVariants] = useState<MessageVariant[]>([]);
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [loadingVariants, setLoadingVariants] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');

  const loadVariants = async (seg: Segment) => {
    setLoadingVariants(true);
    setError('');
    try {
      const { variants: v } = await api.ai.suggestMessages(seg.name, seg.description);
      setVariants(v);
      if (v.length > 0 && !message) setMessage(v[0].message);
    } catch {
      setError('AI suggestions unavailable — write your own message below.');
    } finally {
      setLoadingVariants(false);
    }
  };

  useEffect(() => {
    if (segment) {
      setName(`${segment.name} — ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`);
      setMessage('');
      setVariants([]);
      loadVariants(segment);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segment?.id]);

  const launch = async () => {
    if (!segment || !message.trim() || !name.trim() || launching) return;
    setLaunching(true);
    setError('');
    try {
      const result = await api.campaigns.create({
        name: name.trim(),
        segmentId: segment.id,
        channel,
        messageTemplate: message.trim(),
      });
      onLaunched(result.campaignId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Launch failed');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <AnimatePresence>
      {segment && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40"
            style={{ background: 'rgba(6,11,24,0.75)', backdropFilter: 'blur(3px)' }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-xl rounded-3xl overflow-hidden"
            style={{ background: '#0A1020', border: '1px solid rgba(108,99,255,0.25)', boxShadow: '0 24px 80px rgba(0,0,0,0.6)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-7 py-5" style={{ borderBottom: '1px solid rgba(108,99,255,0.12)' }}>
              <div>
                <h2 className="font-serif text-lg font-semibold" style={{ color: '#E8ECFF' }}>Launch campaign</h2>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(232,236,255,0.4)' }}>
                  → {segment.name} · {segment.customerCount.toLocaleString()} customers
                </p>
              </div>
              <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(232,236,255,0.4)' }}>
                <X size={18} />
              </button>
            </div>

            <div className="px-7 py-6 max-h-[70vh] overflow-y-auto">
              {/* Campaign name */}
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Campaign name"
                className="w-full mb-5"
                style={{
                  background: 'rgba(232,236,255,0.05)', border: '1px solid rgba(108,99,255,0.2)',
                  borderRadius: 10, color: '#E8ECFF', padding: '9px 12px', fontSize: 13, outline: 'none', fontFamily: 'Inter',
                }}
              />

              {/* Channel */}
              <p className="font-mono text-xs tracking-widest mb-2" style={{ color: 'rgba(232,236,255,0.4)', fontFamily: 'JetBrains Mono' }}>CHANNEL</p>
              <div className="flex gap-2 mb-6">
                {CHANNELS.map(c => (
                  <button
                    key={c}
                    onClick={() => setChannel(c)}
                    className="px-4 py-2 rounded-xl text-sm font-medium"
                    style={{
                      background: channel === c ? 'rgba(108,99,255,0.18)' : 'rgba(232,236,255,0.04)',
                      color: channel === c ? '#6C63FF' : 'rgba(232,236,255,0.5)',
                      border: `1px solid ${channel === c ? 'rgba(108,99,255,0.45)' : 'rgba(232,236,255,0.08)'}`,
                      cursor: 'pointer',
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {/* AI variants */}
              <div className="flex items-center justify-between mb-2">
                <p className="font-mono text-xs tracking-widest flex items-center gap-1.5" style={{ color: 'rgba(232,236,255,0.4)', fontFamily: 'JetBrains Mono' }}>
                  <Sparkles size={11} style={{ color: '#6C63FF' }} /> AI MESSAGE SUGGESTIONS
                </p>
                <button
                  onClick={() => segment && loadVariants(segment)}
                  disabled={loadingVariants}
                  className="flex items-center gap-1 text-xs"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#00D4FF' }}
                >
                  <RefreshCw size={11} className={loadingVariants ? 'animate-spin' : ''} /> Regenerate
                </button>
              </div>

              {loadingVariants ? (
                <div className="flex flex-col gap-2 mb-5">
                  {[1, 2, 3].map(i => <div key={i} className="skeleton rounded-xl" style={{ height: 56 }} />)}
                </div>
              ) : (
                <div className="flex flex-col gap-2 mb-5">
                  {variants.map((v, i) => (
                    <button
                      key={i}
                      onClick={() => setMessage(v.message)}
                      className="text-left rounded-xl px-4 py-3 text-sm leading-relaxed transition-all"
                      style={{
                        background: message === v.message ? 'rgba(108,99,255,0.12)' : 'rgba(232,236,255,0.03)',
                        border: `1px solid ${message === v.message ? 'rgba(108,99,255,0.5)' : 'rgba(232,236,255,0.07)'}`,
                        color: '#E8ECFF', cursor: 'pointer',
                      }}
                    >
                      <span
                        className="font-mono text-xs px-1.5 py-0.5 rounded mr-2"
                        style={{ background: `${TONE_COLORS[v.tone] ?? '#6C63FF'}18`, color: TONE_COLORS[v.tone] ?? '#6C63FF', fontFamily: 'JetBrains Mono' }}
                      >
                        {v.tone.toUpperCase()}
                      </span>
                      {v.message}
                    </button>
                  ))}
                </div>
              )}

              {/* Editable message */}
              <p className="font-mono text-xs tracking-widest mb-2" style={{ color: 'rgba(232,236,255,0.4)', fontFamily: 'JetBrains Mono' }}>
                MESSAGE — {'{name}'} personalises per customer
              </p>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={3}
                placeholder="Hi {name}, we have something special for you…"
                className="w-full mb-2 resize-none"
                style={{
                  background: 'rgba(232,236,255,0.05)', border: '1px solid rgba(108,99,255,0.2)',
                  borderRadius: 10, color: '#E8ECFF', padding: '10px 12px', fontSize: 13, outline: 'none', fontFamily: 'Inter',
                }}
              />

              {error && <p className="text-xs mb-3" style={{ color: '#FF4D6A' }}>{error}</p>}

              <button
                onClick={launch}
                disabled={!message.trim() || !name.trim() || launching}
                className="w-full py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 mt-2"
                style={{
                  background: message.trim() && name.trim() ? 'linear-gradient(135deg, #6C63FF, #00D4FF)' : 'rgba(232,236,255,0.06)',
                  color: message.trim() && name.trim() ? '#fff' : 'rgba(232,236,255,0.3)',
                  border: 'none', cursor: message.trim() && name.trim() ? 'pointer' : 'default',
                  boxShadow: message.trim() && name.trim() ? '0 4px 24px rgba(108,99,255,0.4)' : 'none',
                }}
              >
                {launching ? <Loader2 size={15} className="animate-spin" /> : <Rocket size={15} />}
                {launching ? 'Launching…' : `Launch to ${segment.customerCount.toLocaleString()} customers`}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
