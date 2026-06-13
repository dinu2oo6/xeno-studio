import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Sparkles, Wrench, ChevronDown } from 'lucide-react';
import { streamChat } from '@/lib/api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: { name: string; result?: unknown }[];
}

const TOOL_LABELS: Record<string, string> = {
  create_segment:       '✦ Created segment',
  preview_segment:      '↳ Previewing audience',
  launch_campaign:      '⚡ Launching campaign',
  get_campaign_stats:   '↳ Reading campaign stats',
  list_segments:        '↳ Fetching segments',
  list_campaigns:       '↳ Fetching campaigns',
  suggest_opportunities:'↳ Scanning customer data',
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

function MessageBubble({ msg }: { msg: Message }) {
  const isAI = msg.role === 'assistant';
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex flex-col ${isAI ? 'items-start' : 'items-end'} mb-4`}
    >
      {isAI && msg.toolCalls?.map((tc, i) => (
        <ToolCallBadge key={i} name={tc.name} result={tc.result} />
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
