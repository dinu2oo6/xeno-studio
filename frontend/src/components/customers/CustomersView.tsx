import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Database, ChevronDown, ChevronUp } from 'lucide-react';
import { api, type Customer, type Order } from '@/lib/api';

type SortKey = 'totalSpent' | 'orderCount' | 'daysSinceLastOrder' | 'name';

const fmtINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function CustomerDrawer({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    setOrders(null);
    api.customers.orders(customer.id).then(setOrders).catch(() => setOrders([]));
  }, [customer.id]);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(6,11,24,0.6)' }}
      />
      <motion.div
        initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}
        className="fixed top-0 right-0 bottom-0 z-50 flex flex-col overflow-y-auto"
        style={{ width: 400, background: '#0A1020', borderLeft: '1px solid rgba(108,99,255,0.2)' }}
      >
        <div className="flex items-start justify-between px-6 py-6" style={{ borderBottom: '1px solid rgba(108,99,255,0.12)' }}>
          <div>
            <h2 className="font-serif text-xl font-semibold" style={{ color: '#E8ECFF' }}>{customer.name}</h2>
            <p className="text-xs mt-1" style={{ color: 'rgba(232,236,255,0.4)' }}>{customer.email}</p>
            <p className="text-xs" style={{ color: 'rgba(232,236,255,0.4)' }}>{customer.phone} · {customer.city}</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(232,236,255,0.4)' }}>
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 px-6 py-5">
          {[
            { label: 'SPENT', val: fmtINR(customer.totalSpent), color: '#00D4FF' },
            { label: 'ORDERS', val: String(customer.orderCount), color: '#6C63FF' },
            { label: 'INACTIVE', val: `${customer.daysSinceLastOrder}d`, color: '#FFB800' },
          ].map(s => (
            <div key={s.label} className="rounded-xl p-3 text-center" style={{ background: 'rgba(232,236,255,0.04)' }}>
              <p className="font-mono font-bold text-base" style={{ color: s.color, fontFamily: 'JetBrains Mono' }}>{s.val}</p>
              <p className="font-mono text-xs mt-0.5" style={{ color: 'rgba(232,236,255,0.35)', fontFamily: 'JetBrains Mono' }}>{s.label}</p>
            </div>
          ))}
        </div>

        {customer.tags?.length > 0 && (
          <div className="px-6 pb-4 flex flex-wrap gap-1.5">
            {customer.tags.map(t => (
              <span key={t} className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(108,99,255,0.12)', color: '#6C63FF' }}>{t}</span>
            ))}
          </div>
        )}

        <div className="px-6 pb-8 flex-1">
          <p className="font-mono text-xs tracking-widest mb-3" style={{ color: 'rgba(232,236,255,0.4)', fontFamily: 'JetBrains Mono' }}>
            ORDER HISTORY
          </p>
          {orders === null ? (
            <div className="flex flex-col gap-2">{[1, 2, 3].map(i => <div key={i} className="skeleton rounded-lg" style={{ height: 44 }} />)}</div>
          ) : orders.length === 0 ? (
            <p className="text-sm" style={{ color: 'rgba(232,236,255,0.35)' }}>No orders yet</p>
          ) : (
            <div className="flex flex-col gap-2">
              {orders.map((o, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: 'rgba(232,236,255,0.03)', border: '1px solid rgba(108,99,255,0.08)' }}>
                  <div>
                    <p className="font-mono text-sm font-bold" style={{ color: '#E8ECFF', fontFamily: 'JetBrains Mono' }}>{fmtINR(o.amount)}</p>
                    <p className="text-xs" style={{ color: 'rgba(232,236,255,0.35)' }}>
                      {Array.isArray(o.items) && o.items.length > 0 ? o.items.slice(0, 3).join(', ') : 'order'}
                    </p>
                  </div>
                  <p className="font-mono text-xs" style={{ color: 'rgba(232,236,255,0.3)', fontFamily: 'JetBrains Mono' }}>
                    {typeof o.orderDate === 'number' && o.orderDate > 0 ? new Date(o.orderDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
}

export function CustomersView() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('totalSpent');
  const [sortDesc, setSortDesc] = useState(true);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [shown, setShown] = useState(50);

  useEffect(() => {
    api.customers.list(2000).then(c => { setCustomers(c); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = q
      ? customers.filter(c =>
          c.name?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.city?.toLowerCase().includes(q))
      : customers;
    rows = [...rows].sort((a, b) => {
      if (sortKey === 'name') return sortDesc ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
      const av = Number(a[sortKey] ?? 0), bv = Number(b[sortKey] ?? 0);
      return sortDesc ? bv - av : av - bv;
    });
    return rows;
  }, [customers, search, sortKey, sortDesc]);

  const headerCell = (label: string, key: SortKey, align: 'left' | 'right' = 'right') => (
    <th
      onClick={() => { if (sortKey === key) setSortDesc(!sortDesc); else { setSortKey(key); setSortDesc(true); } }}
      className={`px-4 py-3 text-${align} cursor-pointer select-none font-mono text-xs tracking-widest`}
      style={{ color: sortKey === key ? '#6C63FF' : 'rgba(232,236,255,0.35)', fontFamily: 'JetBrains Mono', whiteSpace: 'nowrap' }}
    >
      {label} {sortKey === key && (sortDesc ? <ChevronDown size={10} className="inline" /> : <ChevronUp size={10} className="inline" />)}
    </th>
  );

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <Database size={16} style={{ color: '#00D4FF' }} />
          <p className="font-mono text-xs tracking-widest" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
            CUSTOMER DATABASE — {customers.length.toLocaleString()} RECORDS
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
          Customers
        </h1>
        <div className="mt-3 h-px w-16" style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF, transparent)' }} />
      </motion.div>

      {/* Search */}
      <div
        className="flex items-center gap-2 rounded-xl px-4 py-2.5 mb-6 max-w-md"
        style={{ background: 'rgba(232,236,255,0.04)', border: '1px solid rgba(108,99,255,0.2)' }}
      >
        <Search size={14} style={{ color: 'rgba(232,236,255,0.35)' }} />
        <input
          value={search}
          onChange={e => { setSearch(e.target.value); setShown(50); }}
          placeholder="Search by name, email or city…"
          className="flex-1 bg-transparent text-sm outline-none"
          style={{ color: '#E8ECFF', fontFamily: 'Inter' }}
        />
        {search && (
          <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(232,236,255,0.35)' }}>
            <X size={13} />
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col gap-2">{[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="skeleton rounded-xl" style={{ height: 52 }} />)}</div>
      ) : (
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid rgba(108,99,255,0.12)' }}>
          <table className="w-full" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'rgba(108,99,255,0.06)' }}>
                {headerCell('NAME', 'name', 'left')}
                <th className="px-4 py-3 text-left font-mono text-xs tracking-widest" style={{ color: 'rgba(232,236,255,0.35)', fontFamily: 'JetBrains Mono' }}>CITY</th>
                {headerCell('SPENT', 'totalSpent')}
                {headerCell('ORDERS', 'orderCount')}
                {headerCell('INACTIVE', 'daysSinceLastOrder')}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, shown).map((c, i) => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="cursor-pointer transition-colors"
                  style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(232,236,255,0.015)', borderTop: '1px solid rgba(108,99,255,0.06)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108,99,255,0.07)')}
                  onMouseLeave={e => (e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(232,236,255,0.015)')}
                >
                  <td className="px-4 py-3">
                    <p className="text-sm" style={{ color: '#E8ECFF' }}>{c.name}</p>
                    <p className="text-xs" style={{ color: 'rgba(232,236,255,0.3)' }}>{c.email}</p>
                  </td>
                  <td className="px-4 py-3 text-sm" style={{ color: 'rgba(232,236,255,0.55)' }}>{c.city}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm" style={{ color: '#00D4FF', fontFamily: 'JetBrains Mono' }}>{fmtINR(c.totalSpent)}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm" style={{ color: 'rgba(232,236,255,0.6)', fontFamily: 'JetBrains Mono' }}>{c.orderCount}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm" style={{ color: c.daysSinceLastOrder > 60 ? '#FFB800' : 'rgba(232,236,255,0.6)', fontFamily: 'JetBrains Mono' }}>
                    {c.daysSinceLastOrder >= 9999 ? '—' : `${c.daysSinceLastOrder}d`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length > shown && (
            <button
              onClick={() => setShown(s => s + 100)}
              className="w-full py-3 text-sm"
              style={{ background: 'rgba(108,99,255,0.06)', border: 'none', borderTop: '1px solid rgba(108,99,255,0.12)', color: '#6C63FF', cursor: 'pointer' }}
            >
              Show more ({(filtered.length - shown).toLocaleString()} remaining)
            </button>
          )}
          {filtered.length === 0 && (
            <p className="text-center py-12 text-sm" style={{ color: 'rgba(232,236,255,0.35)' }}>No customers match "{search}"</p>
          )}
        </div>
      )}

      <AnimatePresence>
        {selected && <CustomerDrawer customer={selected} onClose={() => setSelected(null)} />}
      </AnimatePresence>
    </div>
  );
}
