import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Trash2, Sparkles, Loader2 } from 'lucide-react';
import { api, type RuleCondition, type SegmentPreview } from '@/lib/api';

const FIELDS: { value: RuleCondition['field']; label: string; type: 'number' | 'text' }[] = [
  { value: 'totalSpent',         label: 'Total spent (₹)',       type: 'number' },
  { value: 'orderCount',         label: 'Order count',           type: 'number' },
  { value: 'daysSinceLastOrder', label: 'Days since last order', type: 'number' },
  { value: 'city',               label: 'City',                  type: 'text'   },
  { value: 'gender',             label: 'Gender',                type: 'text'   },
];

const OPS: { value: RuleCondition['op']; label: string; numeric: boolean }[] = [
  { value: '>',  label: '>',  numeric: true  },
  { value: '>=', label: '≥',  numeric: true  },
  { value: '<',  label: '<',  numeric: true  },
  { value: '<=', label: '≤',  numeric: true  },
  { value: '==', label: 'is', numeric: false },
  { value: 'in', label: 'is one of', numeric: false },
];

const inputStyle: React.CSSProperties = {
  background: 'rgba(232,236,255,0.05)',
  border: '1px solid rgba(108,99,255,0.2)',
  borderRadius: 10,
  color: '#E8ECFF',
  padding: '8px 12px',
  fontSize: 13,
  outline: 'none',
  fontFamily: 'Inter',
};

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function RuleBuilder({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [conditions, setConditions] = useState<RuleCondition[]>([
    { field: 'totalSpent', op: '>=', value: 5000 },
  ]);
  const [nlPrompt, setNlPrompt] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [preview, setPreview] = useState<SegmentPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live audience count — debounced against the real preview endpoint
  const refreshPreview = useCallback((logicArg: 'AND' | 'OR', conds: RuleCondition[]) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const valid = conds.filter(c => c.value !== '' && c.value !== null && c.value !== undefined);
    if (valid.length === 0) { setPreview(null); return; }
    setPreviewing(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const result = await api.segments.preview({ logic: logicArg, conditions: valid });
        setPreview(result);
      } catch { setPreview(null); }
      finally { setPreviewing(false); }
    }, 450);
  }, []);

  useEffect(() => {
    if (open) refreshPreview(logic, conditions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const updateCondition = (i: number, patch: Partial<RuleCondition>) => {
    const next = conditions.map((c, idx) => (idx === i ? { ...c, ...patch } : c));
    setConditions(next);
    refreshPreview(logic, next);
  };

  const addCondition = () => {
    const next: RuleCondition[] = [...conditions, { field: 'daysSinceLastOrder', op: '>=', value: 30 }];
    setConditions(next);
    refreshPreview(logic, next);
  };

  const removeCondition = (i: number) => {
    const next = conditions.filter((_, idx) => idx !== i);
    setConditions(next);
    refreshPreview(logic, next);
  };

  const toggleLogic = () => {
    const next = logic === 'AND' ? 'OR' : 'AND';
    setLogic(next);
    refreshPreview(next, conditions);
  };

  const parseWithAI = async () => {
    if (!nlPrompt.trim() || parsing) return;
    setParsing(true);
    setParseError('');
    try {
      const result = await api.ai.parseSegment(nlPrompt.trim());
      if (result.conditions.length === 0) {
        setParseError("Couldn't understand that — try mentioning spend, orders, inactivity or cities.");
      } else {
        setLogic(result.logic);
        setConditions(result.conditions);
        refreshPreview(result.logic, result.conditions);
      }
    } catch {
      setParseError('AI parsing failed — try again.');
    } finally {
      setParsing(false);
    }
  };

  const save = async () => {
    if (!name.trim() || conditions.length === 0 || saving) return;
    setSaving(true);
    try {
      await api.segments.create({
        name: name.trim(),
        description: nlPrompt.trim() || undefined,
        filters: { logic, conditions },
        createdByAi: false,
      });
      onCreated();
      onClose();
      setName(''); setNlPrompt(''); setPreview(null);
      setConditions([{ field: 'totalSpent', op: '>=', value: 5000 }]);
    } catch {
      setParseError('Failed to save segment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-2xl rounded-3xl overflow-hidden"
            style={{ background: '#0A1020', border: '1px solid rgba(108,99,255,0.25)', boxShadow: '0 24px 80px rgba(0,0,0,0.6)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-7 py-5" style={{ borderBottom: '1px solid rgba(108,99,255,0.12)' }}>
              <h2 className="font-serif text-lg font-semibold" style={{ color: '#E8ECFF' }}>Build an audience</h2>
              <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(232,236,255,0.4)' }}>
                <X size={18} />
              </button>
            </div>

            <div className="px-7 py-6 max-h-[70vh] overflow-y-auto">
              {/* AI parse bar */}
              <div
                className="flex items-center gap-2 rounded-2xl px-4 py-3 mb-6"
                style={{ background: 'linear-gradient(135deg, rgba(108,99,255,0.1), rgba(0,212,255,0.06))', border: '1px solid rgba(108,99,255,0.3)' }}
              >
                <Sparkles size={15} style={{ color: '#6C63FF', flexShrink: 0 }} />
                <input
                  value={nlPrompt}
                  onChange={e => setNlPrompt(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && parseWithAI()}
                  placeholder='Describe in English — "Mumbai shoppers who spent over 10k but inactive 60 days"'
                  className="flex-1 bg-transparent text-sm outline-none"
                  style={{ color: '#E8ECFF', fontFamily: 'Inter' }}
                />
                <button
                  onClick={parseWithAI}
                  disabled={parsing || !nlPrompt.trim()}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5"
                  style={{
                    background: nlPrompt.trim() ? 'linear-gradient(135deg, #6C63FF, #00D4FF)' : 'rgba(232,236,255,0.06)',
                    color: nlPrompt.trim() ? '#fff' : 'rgba(232,236,255,0.3)',
                    border: 'none', cursor: nlPrompt.trim() ? 'pointer' : 'default',
                  }}
                >
                  {parsing ? <Loader2 size={12} className="animate-spin" /> : '✨'} Convert to rules
                </button>
              </div>
              {parseError && <p className="text-xs mb-4 -mt-3" style={{ color: '#FF4D6A' }}>{parseError}</p>}

              {/* Logic toggle */}
              <div className="flex items-center gap-3 mb-4">
                <p className="font-mono text-xs tracking-widest" style={{ color: 'rgba(232,236,255,0.4)', fontFamily: 'JetBrains Mono' }}>
                  MATCH
                </p>
                <button
                  onClick={toggleLogic}
                  className="px-3 py-1 rounded-lg text-xs font-bold"
                  style={{
                    background: logic === 'AND' ? 'rgba(108,99,255,0.15)' : 'rgba(255,184,0,0.15)',
                    color: logic === 'AND' ? '#6C63FF' : '#FFB800',
                    border: `1px solid ${logic === 'AND' ? 'rgba(108,99,255,0.35)' : 'rgba(255,184,0,0.35)'}`,
                    cursor: 'pointer', fontFamily: 'JetBrains Mono',
                  }}
                >
                  {logic === 'AND' ? 'ALL conditions (AND)' : 'ANY condition (OR)'}
                </button>
              </div>

              {/* Condition rows */}
              <div className="flex flex-col gap-2.5 mb-4">
                {conditions.map((cond, i) => {
                  const fieldDef = FIELDS.find(f => f.value === cond.field)!;
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <select
                        value={cond.field}
                        onChange={e => {
                          const field = e.target.value as RuleCondition['field'];
                          const isNum = FIELDS.find(f => f.value === field)!.type === 'number';
                          updateCondition(i, { field, op: isNum ? '>=' : '==', value: isNum ? 0 : '' });
                        }}
                        style={{ ...inputStyle, width: 190 }}
                      >
                        {FIELDS.map(f => <option key={f.value} value={f.value} style={{ background: '#0D1526' }}>{f.label}</option>)}
                      </select>

                      <select
                        value={cond.op}
                        onChange={e => updateCondition(i, { op: e.target.value as RuleCondition['op'] })}
                        style={{ ...inputStyle, width: 110 }}
                      >
                        {OPS.filter(o => (fieldDef.type === 'number' ? o.numeric || o.value === '==' : !o.numeric)).map(o => (
                          <option key={o.value} value={o.value} style={{ background: '#0D1526' }}>{o.label}</option>
                        ))}
                      </select>

                      <input
                        type={fieldDef.type === 'number' ? 'number' : 'text'}
                        value={Array.isArray(cond.value) ? cond.value.join(', ') : String(cond.value)}
                        onChange={e => {
                          const v = e.target.value;
                          if (fieldDef.type === 'number') updateCondition(i, { value: Number(v) });
                          else if (cond.op === 'in') updateCondition(i, { value: v.split(',').map(s => s.trim()).filter(Boolean) });
                          else updateCondition(i, { value: v });
                        }}
                        placeholder={cond.op === 'in' ? 'Mumbai, Delhi, Pune' : 'value'}
                        className="flex-1"
                        style={inputStyle}
                      />

                      <button
                        onClick={() => removeCondition(i)}
                        style={{ background: 'rgba(255,77,106,0.08)', border: 'none', borderRadius: 8, padding: 8, cursor: 'pointer', color: '#FF4D6A' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={addCondition}
                className="flex items-center gap-1.5 text-xs mb-6"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6C63FF' }}
              >
                <Plus size={13} /> Add condition
              </button>

              {/* Live preview */}
              <div
                className="rounded-2xl p-5 mb-6"
                style={{ background: 'rgba(0,212,255,0.04)', border: '1px solid rgba(0,212,255,0.18)' }}
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono font-bold" style={{ fontSize: 36, color: '#00D4FF', fontFamily: 'JetBrains Mono', lineHeight: 1 }}>
                    {previewing ? '…' : (preview?.customerCount ?? 0).toLocaleString()}
                  </span>
                  <span className="text-sm" style={{ color: 'rgba(232,236,255,0.5)' }}>customers match right now</span>
                </div>
                {preview && preview.samples.length > 0 && (
                  <p className="text-xs mt-2" style={{ color: 'rgba(232,236,255,0.35)' }}>
                    e.g. {preview.samples.slice(0, 3).map(s => `${s.name} (${s.city})`).join(' · ')}
                  </p>
                )}
              </div>

              {/* Name + save */}
              <div className="flex items-center gap-3">
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Name this audience…"
                  className="flex-1"
                  style={inputStyle}
                />
                <button
                  onClick={save}
                  disabled={!name.trim() || conditions.length === 0 || saving}
                  className="px-6 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2"
                  style={{
                    background: name.trim() ? 'linear-gradient(135deg, #6C63FF, #00D4FF)' : 'rgba(232,236,255,0.06)',
                    color: name.trim() ? '#fff' : 'rgba(232,236,255,0.3)',
                    border: 'none', cursor: name.trim() ? 'pointer' : 'default',
                    boxShadow: name.trim() ? '0 4px 20px rgba(108,99,255,0.35)' : 'none',
                  }}
                >
                  {saving && <Loader2 size={13} className="animate-spin" />}
                  Save audience
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
