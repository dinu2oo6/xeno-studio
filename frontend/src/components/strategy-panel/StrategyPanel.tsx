import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Sparkles, Wrench, ChevronDown, Check, Users, Zap, Eye, MousePointerClick, Truck } from 'lucide-react';
import { streamChat, api, type ProposalResult } from '@/lib/api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: { name: string; result?: unknown }[];
}

const TOOL_LABELS: Record<string, string> = {
  create_segment:       '✦ Created segment',
  preview_segment:      '↳ Previewing audience',
  propose_campaign:     '⚡ Drafted campaign for review',
  pause_campaign:       '⏸ Paused campaign',
  get_campaign_stats:   '↳ Reading campaign stats',
  list_segments:        '↳ Fetching segments',
  list_campaigns:       '↳ Fetching campaigns',
  suggest_opportunities:'↳ Scanning customer data',
  update_brand_profile: '✎ Updated brand voice',
};

function ToolCallBadge({ name, result }: { name: string; result?: unknown }) {
  const [expanded, setExpanded] = useState(false);
  const label = TOOL_LABELS[name] ?? `↳ ${name}`;
  const hasResult = result !== undefined;

  return (
    <div className="my-1">
      <button
        onClick={() => hasResult && setExpanded(!expanded)}
        className="flex items-center gap-2 text-xs rounded-lg px-2.5 py-1.5 w-full text-left"
        style={{
          background: 'rgba(108,99,255,0.1)',
          color: '#6C63FF',
          border: '1px solid rgba(108,99,255,0.18)',
          cursor: hasResult ? 'pointer' : 'default',
          fontFamily: 'JetBrains Mono',
        }}
      >
        <Wrench size={10} />
        <span className="flex-1">{label}</span>
        {hasResult && (
          <ChevronDown
            size={10}
            style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
          />
        )}
      </button>
      {expanded && hasResult && (
        <div
          className="mt-1 rounded-lg p-2.5 text-xs overflow-auto max-h-32 font-mono"
          style={{ background: 'rgba(232,236,255,0.03)', color: 'var(--muted)', border: '1px solid rgba(108,99,255,0.1)', fontFamily: 'JetBrains Mono' }}
        >
          {JSON.stringify(result, null, 2)}
        </div>
      )}
    </div>
  );
}

function hasError(result: unknown): boolean {
  return typeof result === 'object' && result !== null && 'error' in result;
}

const CHANNEL_TINT: Record<string, string> = {
  WhatsApp: '#25D366', SMS: '#00D4FF', Email: '#6C63FF', RCS: '#FF9F1C',
};

// Rendered when the agent calls propose_campaign. The agent can draft, but only this
// human click (hitting a non-LLM backend route) can launch — the approval gate, visualised.
function ProposalCard({ result }: { result: ProposalResult }) {
  const [message, setMessage] = useState(result.messageTemplate);
  const [state, setState] = useState<'pending' | 'launching' | 'launched' | 'dismissed'>('pending');
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const tint = CHANNEL_TINT[result.channel] ?? '#6C63FF';

  const approve = async () => {
    setState('launching');
    try {
      const res = await api.proposals.approve(result.proposalId, message);
      setCampaignId(res.campaignId);
      setState('launched');
    } catch {
      setState('pending');
    }
  };
  const dismiss = async () => {
    setState('dismissed');
    try { await api.proposals.reject(result.proposalId); } catch { /* visual only */ }
  };

  const Stat = ({ icon, label, value }: { icon: ReactNode; label: string; value: number }) => (
    <div className="flex flex-col items-center flex-1">
      <div className="flex items-center gap-1" style={{ color: tint }}>{icon}</div>
      <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{value.toLocaleString()}</span>
      <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{label}</span>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="my-2 w-[340px] rounded-2xl overflow-hidden"
      style={{ background: 'rgba(232,236,255,0.04)', border: `1px solid ${tint}55` }}
    >
      <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(108,99,255,0.12)' }}>
        <div className="flex items-center gap-2">
          <Zap size={13} style={{ color: tint }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{result.name}</span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full" style={{ background: `${tint}22`, color: tint, fontFamily: 'JetBrains Mono' }}>
          {result.channel}
        </span>
      </div>

      <div className="px-4 py-3">
        <div className="flex items-center gap-1.5 mb-3">
          <Users size={12} style={{ color: 'var(--muted)' }} />
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            <strong style={{ color: 'var(--text)' }}>{result.audienceCount.toLocaleString()}</strong> in {result.segmentName}
          </span>
        </div>

        {state === 'pending' || state === 'launching' ? (
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            rows={3}
            className="w-full text-xs rounded-lg p-2.5 resize-none outline-none mb-3"
            style={{ background: 'rgba(6,11,24,0.5)', border: '1px solid rgba(108,99,255,0.18)', color: 'var(--text)', fontFamily: 'Inter' }}
          />
        ) : (
          <div className="text-xs rounded-lg p-2.5 mb-3" style={{ background: 'rgba(6,11,24,0.5)', color: 'var(--muted)' }}>{message}</div>
        )}

        {result.variantB && (
          <div className="text-[11px] rounded-lg p-2 mb-3" style={{ background: 'rgba(0,212,255,0.06)', border: '1px solid rgba(0,212,255,0.18)', color: 'var(--muted)' }}>
            <span className="font-mono" style={{ color: '#00D4FF' }}>A/B variant B:</span> {result.variantB}
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg px-2 py-2 mb-3" style={{ background: 'rgba(6,11,24,0.4)' }}>
          <Stat icon={<Truck size={12} />} label="proj. delivered" value={result.projected.delivered} />
          <Stat icon={<Eye size={12} />} label="proj. opened" value={result.projected.opened} />
          <Stat icon={<MousePointerClick size={12} />} label="proj. clicked" value={result.projected.clicked} />
        </div>

        {state === 'launched' ? (
          <div className="flex items-center gap-2 text-xs font-medium px-3 py-2.5 rounded-lg" style={{ background: 'rgba(0,229,160,0.1)', color: '#00E5A0' }}>
            <Check size={14} /> Launched — sending now {campaignId && <span className="font-mono opacity-60 ml-auto text-[10px]">{campaignId.slice(0, 8)}</span>}
          </div>
        ) : state === 'dismissed' ? (
          <div className="text-xs px-3 py-2.5 rounded-lg text-center" style={{ background: 'rgba(255,77,106,0.08)', color: '#FF4D6A' }}>Dismissed — nothing sent</div>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={approve} disabled={state === 'launching'}
              className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold py-2.5 rounded-lg transition-all"
              style={{ background: state === 'launching' ? 'rgba(108,99,255,0.4)' : 'linear-gradient(135deg, #6C63FF, #00D4FF)', color: '#fff', border: 'none', cursor: state === 'launching' ? 'wait' : 'pointer' }}
            >
              {state === 'launching' ? 'Launching…' : <><Zap size={12} /> Approve & Launch</>}
            </button>
            <button
              onClick={dismiss} disabled={state === 'launching'}
              className="px-3 text-xs py-2.5 rounded-lg transition-colors"
              style={{ background: 'transparent', border: '1px solid rgba(255,77,106,0.3)', color: '#FF4D6A', cursor: 'pointer' }}
            >
              Dismiss
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

interface SegmentResult {
  segmentId?: string;
  customerCount: number;
  samples?: { name: string; city: string }[];
}

// Rendered for preview_segment / create_segment — a live audience card instead of raw JSON.
function SegmentCard({ result, saved }: { result: SegmentResult; saved: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="my-2 w-[340px] rounded-xl px-4 py-3"
      style={{ background: 'rgba(108,99,255,0.06)', border: '1px solid rgba(108,99,255,0.2)' }}
    >
      <div className="flex items-center gap-2 mb-2">
        <Users size={13} style={{ color: '#6C63FF' }} />
        <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{result.customerCount.toLocaleString()} customers</span>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full ml-auto" style={{ background: saved ? 'rgba(0,229,160,0.12)' : 'rgba(108,99,255,0.12)', color: saved ? '#00E5A0' : '#6C63FF', fontFamily: 'JetBrains Mono' }}>
          {saved ? 'SAVED' : 'PREVIEW'}
        </span>
      </div>
      {result.samples && result.samples.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {result.samples.slice(0, 5).map((s, i) => (
            <span key={i} className="text-[10px] px-2 py-1 rounded-md" style={{ background: 'rgba(6,11,24,0.4)', color: 'var(--muted)' }}>
              {s.name} · {s.city}
            </span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// Decides how to render each tool call: rich cards for the headline actions, badge otherwise.
function ToolCallView({ name, result }: { name: string; result?: unknown }) {
  if (result !== undefined && !hasError(result)) {
    if (name === 'propose_campaign') return <ProposalCard result={result as ProposalResult} />;
    if (name === 'create_segment') return <SegmentCard result={result as SegmentResult} saved />;
    if (name === 'preview_segment') return <SegmentCard result={result as SegmentResult} saved={false} />;
  }
  return <ToolCallBadge name={name} result={result} />;
}

function MessageBubble({ msg }: { msg: Message }) {
  const isAI = msg.role === 'assistant';
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex flex-col ${isAI ? 'items-start' : 'items-end'} mb-4`}
    >
      {isAI && msg.toolCalls?.map((tc, i) => (
        <ToolCallView key={i} name={tc.name} result={tc.result} />
      ))}
      {msg.content && (
        <div
          className="max-w-xs text-sm leading-relaxed"
          style={isAI ? {
            background: 'rgba(232,236,255,0.05)',
            border: '1px solid rgba(108,99,255,0.15)',
            color: 'var(--text)',
            borderRadius: '4px 18px 18px 18px',
            padding: '12px 16px',
          } : {
            background: 'linear-gradient(135deg, #6C63FF 0%, #5854d4 100%)',
            color: '#fff',
            borderRadius: '18px 4px 18px 18px',
            padding: '12px 16px',
            boxShadow: '0 4px 16px rgba(108,99,255,0.35)',
          }}
        >
          {msg.content}
        </div>
      )}
    </motion.div>
  );
}

const STARTER_PROMPTS = [
  'Win back customers inactive 90+ days',
  'Who are my highest spenders?',
  'Launch a campaign for Mumbai VIPs',
];

interface Props {
  open: boolean;
  onClose: () => void;
  initialMessage?: string;
}

export function StrategyPanel({ open, onClose, initialMessage }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Good morning. I've reviewed your data. What would you like to do today — reach someone, analyse a campaign, or explore your audience?" },
  ]);
  const [input, setInput] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-send contextual messages (opportunity cards, "Run Campaign" buttons)
  const sentInitialRef = useRef<string | null>(null);
  useEffect(() => {
    if (open && initialMessage && typeof initialMessage === 'string' && sentInitialRef.current !== initialMessage) {
      sentInitialRef.current = initialMessage;
      send(initialMessage);
    }
    if (!open) sentInitialRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMessage]);

  const inputStr = typeof input === 'string' ? input : '';

  const send = async (text?: string) => {
    const content = (typeof text === 'string' ? text : inputStr).trim();
    if (!content || streaming) return;
    setInput('');

    const userMsg: Message = { role: 'user', content };
    setMessages(prev => [...prev, userMsg]);

    const aiMsg: Message = { role: 'assistant', content: '', toolCalls: [] };
    setMessages(prev => [...prev, aiMsg]);
    setStreaming(true);

    const history = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));

    try {
      for await (const event of streamChat(history)) {
        if (event.type === 'text') {
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: updated[updated.length - 1].content + event.delta,
            };
            return updated;
          });
        } else if (event.type === 'tool_call') {
          setMessages(prev => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            return [...updated.slice(0, -1), { ...last, toolCalls: [...(last.toolCalls ?? []), { name: event.name }] }];
          });
        } else if (event.type === 'tool_result') {
          setMessages(prev => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            const calls = [...(last.toolCalls ?? [])];
            const idx = calls.findLastIndex(tc => tc.name === event.name && !tc.result);
            if (idx >= 0) calls[idx] = { ...calls[idx], result: event.result };
            last.toolCalls = calls;
            return [...updated.slice(0, -1), last];
          });
        } else if (event.type === 'error') {
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: `⚠ Something went wrong: ${event.message ?? 'unknown error'}`,
            };
            return updated;
          });
        }
      }
    } catch {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: 'Sorry, something went wrong. Please try again.',
        };
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-30"
            style={{ background: 'rgba(6,11,24,0.7)', backdropFilter: 'blur(2px)' }}
          />

          {/* Panel */}
          <motion.div
            initial={{ x: 440 }} animate={{ x: 0 }} exit={{ x: 440 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed top-0 right-0 bottom-0 z-40 flex flex-col"
            style={{
              width: 440,
              background: '#0A1020',
              borderLeft: '1px solid rgba(108,99,255,0.2)',
              boxShadow: '-20px 0 60px rgba(108,99,255,0.12)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-6 py-5"
              style={{ borderBottom: '1px solid rgba(108,99,255,0.12)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{ background: 'rgba(108,99,255,0.15)', border: '1px solid rgba(108,99,255,0.3)' }}
                >
                  <Sparkles size={14} style={{ color: '#6C63FF' }} />
                </div>
                <h2 className="font-serif text-base font-semibold" style={{ color: 'var(--text)' }}>Strategy Panel</h2>
                <span
                  className="font-mono text-xs px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(0,229,160,0.1)', color: '#00E5A0', fontFamily: 'JetBrains Mono' }}
                >
                  AI
                </span>
              </div>
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--muted)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,77,106,0.1)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <X size={16} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {messages.map((msg, i) => <MessageBubble key={i} msg={msg} />)}

              {/* Starter prompts — shown while the conversation is fresh */}
              {messages.length === 1 && !streaming && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="flex flex-col gap-2 mt-2"
                >
                  <p className="font-mono text-xs tracking-widest mb-1" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                    TRY ASKING
                  </p>
                  {STARTER_PROMPTS.map(prompt => (
                    <button
                      key={prompt}
                      onClick={() => send(prompt)}
                      className="text-left text-sm rounded-xl px-4 py-2.5 transition-all"
                      style={{
                        background: 'rgba(108,99,255,0.07)',
                        border: '1px solid rgba(108,99,255,0.2)',
                        color: 'rgba(232,236,255,0.75)',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'rgba(108,99,255,0.15)';
                        e.currentTarget.style.borderColor = 'rgba(108,99,255,0.45)';
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'rgba(108,99,255,0.07)';
                        e.currentTarget.style.borderColor = 'rgba(108,99,255,0.2)';
                      }}
                    >
                      <span style={{ color: '#6C63FF', marginRight: 8 }}>→</span>
                      {prompt}
                    </button>
                  ))}
                </motion.div>
              )}
              {streaming && messages[messages.length - 1]?.content === '' && (
                <div className="flex gap-1.5 px-2 py-3">
                  {[0, 1, 2].map(i => (
                    <motion.div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ background: '#6C63FF' }}
                      animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
                    />
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="px-4 py-4" style={{ borderTop: '1px solid rgba(108,99,255,0.12)' }}>
              <div
                className="flex items-center gap-2 rounded-xl px-4 py-2.5"
                style={{
                  background: 'rgba(232,236,255,0.04)',
                  border: '1px solid rgba(108,99,255,0.2)',
                }}
              >
                <input
                  value={inputStr}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
                  placeholder="Ask anything about your customers…"
                  className="flex-1 bg-transparent text-sm outline-none"
                  style={{ color: 'var(--text)', fontFamily: 'Inter', caretColor: '#6C63FF' }}
                />
                <button
                  onClick={() => send()}
                  disabled={!inputStr.trim() || streaming}
                  className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
                  style={{
                    background: inputStr.trim() && !streaming
                      ? 'linear-gradient(135deg, #6C63FF, #00D4FF)'
                      : 'transparent',
                    color: inputStr.trim() && !streaming ? '#fff' : 'var(--muted)',
                    border: 'none',
                    cursor: inputStr.trim() && !streaming ? 'pointer' : 'default',
                    boxShadow: inputStr.trim() && !streaming ? '0 0 12px rgba(108,99,255,0.4)' : 'none',
                  }}
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
