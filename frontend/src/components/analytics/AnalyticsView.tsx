import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useLiveCampaigns } from '@/hooks/useLiveCampaign';

function StatCard({ label, value, sub, color, glow }: {
  label: string; value: string | number; sub?: string; color?: string; glow?: string;
}) {
  return (
    <div
      className="rounded-2xl p-6"
      style={{
        background: 'var(--surface)',
        border: `1px solid ${glow ?? 'var(--border)'}`,
        boxShadow: glow ? `0 0 20px ${glow}22` : 'none',
      }}
    >
      <p className="font-mono text-xs tracking-widest mb-3" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
        {label}
      </p>
      <p
        className="font-mono font-bold"
        style={{ fontSize: 36, color: color ?? 'var(--text)', lineHeight: 1, fontFamily: 'JetBrains Mono' }}
      >
        {value}
      </p>
      {sub && <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{sub}</p>}
    </div>
  );
}

export function AnalyticsView() {
  const { campaigns, loading } = useLiveCampaigns();

  const completedCampaigns = campaigns.filter(c => c.status === 'complete');
  const totalReached   = campaigns.reduce((s, c) => s + (c.customerCount    ?? 0), 0);
  const totalDelivered = campaigns.reduce((s, c) => s + (c.stats.delivered  ?? 0), 0);
  const totalOpened    = campaigns.reduce((s, c) => s + (c.stats.opened     ?? 0), 0);
  const totalClicked   = campaigns.reduce((s, c) => s + (c.stats.clicked    ?? 0), 0);
  const avgOpenRate    = totalDelivered > 0 ? Math.round((totalOpened / totalDelivered) * 100) : 0;

  const chartData = campaigns.slice(0, 8).map(c => ({
    name: c.name.length > 16 ? c.name.slice(0, 16) + '…' : c.name,
    delivered: c.stats.delivered,
    opened:    c.stats.opened,
    clicked:   c.stats.clicked,
  })).reverse();

  return (
    <div className="flex-1 overflow-y-auto p-10" style={{ background: 'var(--bg)' }}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <p className="font-mono text-xs tracking-widest mb-3" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
          PERFORMANCE OVERVIEW
        </p>
        <h1
          className="font-serif"
          style={{
            fontSize: 42, fontWeight: 700,
            background: 'linear-gradient(135deg, #E8ECFF 0%, #6C63FF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          Analytics
        </h1>
        <div className="mt-3 h-px w-16" style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF, transparent)' }} />
      </motion.div>

      {loading ? (
        <div className="grid grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <div key={i} className="skeleton rounded-2xl" style={{ height: 100 }} />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4 mb-8">
            <StatCard
              label="TOTAL REACHED"
              value={totalReached.toLocaleString()}
              sub={`across ${campaigns.length} campaigns`}
            />
            <StatCard
              label="AVG OPEN RATE"
              value={`${avgOpenRate}%`}
              color="#6C63FF"
              glow="rgba(108,99,255,0.4)"
              sub="of delivered messages"
            />
            <StatCard
              label="TOTAL CLICKED"
              value={totalClicked.toLocaleString()}
              color="#FFB800"
              glow="rgba(255,184,0,0.3)"
            />
            <StatCard
              label="CAMPAIGNS RUN"
              value={completedCampaigns.length}
              color="#00E5A0"
              glow="rgba(0,229,160,0.3)"
              sub={`${campaigns.length - completedCampaigns.length} in progress`}
            />
          </div>

          {chartData.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="rounded-2xl p-7"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <p className="font-mono text-xs tracking-widest mb-6" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                CAMPAIGN PERFORMANCE
              </p>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={chartData} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(108,99,255,0.1)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'rgba(232,236,255,0.35)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'rgba(232,236,255,0.35)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#0D1526',
                      border: '1px solid rgba(108,99,255,0.25)',
                      borderRadius: 10,
                      color: '#E8ECFF',
                      fontFamily: 'JetBrains Mono',
                      fontSize: 11,
                      boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                    }}
                    cursor={{ fill: 'rgba(108,99,255,0.05)' }}
                  />
                  <Bar dataKey="delivered" fill="#00E5A0" radius={[4,4,0,0]} name="Delivered" />
                  <Bar dataKey="opened"    fill="#6C63FF" radius={[4,4,0,0]} name="Opened"    />
                  <Bar dataKey="clicked"   fill="#FFB800" radius={[4,4,0,0]} name="Clicked"   />
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {campaigns.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
              className="mt-6 rounded-2xl p-7"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <p className="font-mono text-xs tracking-widest mb-5" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                BY CHANNEL
              </p>
              <div className="space-y-3">
                {Object.entries(
                  campaigns.reduce((acc: Record<string, number>, c) => {
                    acc[c.channel] = (acc[c.channel] ?? 0) + c.customerCount;
                    return acc;
                  }, {})
                ).map(([channel, count]) => (
                  <div key={channel} className="flex items-center gap-4">
                    <span className="text-sm w-20" style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono' }}>
                      {channel}
                    </span>
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(232,236,255,0.06)' }}>
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: 'linear-gradient(90deg, #6C63FF, #00D4FF)' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${totalReached > 0 ? Math.round((count / totalReached) * 100) : 0}%` }}
                        transition={{ duration: 0.8, delay: 0.4 }}
                      />
                    </div>
                    <span className="font-mono text-xs w-16 text-right" style={{ color: 'var(--muted)', fontFamily: 'JetBrains Mono' }}>
                      {count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
