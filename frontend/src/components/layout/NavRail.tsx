import { motion } from 'framer-motion';
import { Sun, LayoutGrid, Users, BarChart2, Sparkles, LogOut, Database, Activity } from 'lucide-react';
import { useAuth, signOut } from '@/lib/auth';

const NAV_ITEMS = [
  { id: 'brief',     icon: Sun,        label: 'Morning Brief' },
  { id: 'campaigns', icon: LayoutGrid, label: 'Campaigns'     },
  { id: 'audiences', icon: Users,      label: 'Audiences'     },
  { id: 'customers', icon: Database,   label: 'Customers'     },
  { id: 'analytics', icon: BarChart2,  label: 'Analytics'     },
  { id: 'activity',  icon: Activity,   label: 'Activity'      },
];

interface Props {
  active: string;
  onNav: (id: string) => void;
  onOpenAI: () => void;
}

export function NavRail({ active, onNav, onOpenAI }: Props) {
  return (
    <div
      className="flex flex-col items-center py-6 h-full"
      style={{ width: 72, background: '#060B18', borderRight: '1px solid rgba(108,99,255,0.1)' }}
    >
      {/* Logo */}
      <div className="mb-10 cursor-pointer" onClick={() => onNav('brief')}>
        <motion.div
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          className="w-9 h-9 flex items-center justify-center rounded-xl font-bold text-base"
          style={{
            background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 100%)',
            color: '#fff',
            fontFamily: 'Space Grotesk',
            boxShadow: '0 0 20px rgba(108,99,255,0.55)',
          }}
        >
          X
        </motion.div>
      </div>

      {/* Nav items */}
      <div className="flex flex-col gap-1 flex-1">
        {NAV_ITEMS.map(({ id, icon: Icon, label }) => (
          <div key={id} className="relative group">
            <motion.button
              onClick={() => onNav(id)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-12 h-12 flex items-center justify-center rounded-xl transition-all"
              style={{
                background: active === id ? 'rgba(108,99,255,0.18)' : 'transparent',
                color: active === id ? '#6C63FF' : 'rgba(232,236,255,0.28)',
                boxShadow: active === id ? '0 0 14px rgba(108,99,255,0.18)' : 'none',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <Icon size={18} />
            </motion.button>

            {active === id && (
              <motion.div
                layoutId="nav-indicator"
                className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 rounded-r-full"
                style={{ background: 'linear-gradient(180deg, #6C63FF, #00D4FF)' }}
              />
            )}

            <div
              className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50"
              style={{
                background: '#0D1526',
                color: '#E8ECFF',
                border: '1px solid rgba(108,99,255,0.2)',
                fontFamily: 'JetBrains Mono',
                boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
              }}
            >
              {label}
            </div>
          </div>
        ))}
      </div>

      {/* AI Button + Settings */}
      <div className="flex flex-col gap-2 items-center pb-2">
        <div className="relative group">
          <motion.button
            onClick={onOpenAI}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="w-12 h-12 flex items-center justify-center rounded-xl"
            style={{
              background: 'rgba(108,99,255,0.14)',
              color: '#6C63FF',
              border: '1px solid rgba(108,99,255,0.3)',
              boxShadow: '0 0 18px rgba(108,99,255,0.14)',
              cursor: 'pointer',
            }}
          >
            <Sparkles size={18} />
          </motion.button>
          <div
            className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50"
            style={{
              background: '#0D1526',
              color: '#E8ECFF',
              border: '1px solid rgba(108,99,255,0.2)',
              fontFamily: 'JetBrains Mono',
            }}
          >
            Strategy Panel
          </div>
        </div>

        <UserButton />
      </div>
    </div>
  );
}

function UserButton() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="relative group">
      <button
        onClick={() => signOut()}
        className="w-12 h-12 flex items-center justify-center rounded-xl"
        style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName ?? 'User'}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full"
            style={{ border: '2px solid rgba(108,99,255,0.4)' }}
          />
        ) : (
          <span
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
            style={{ background: 'rgba(108,99,255,0.2)', color: '#6C63FF' }}
          >
            {(user.displayName ?? user.email ?? '?').slice(0, 1).toUpperCase()}
          </span>
        )}
      </button>
      <div
        className="absolute left-14 bottom-1 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 flex items-center gap-1.5"
        style={{
          background: '#0D1526',
          color: '#E8ECFF',
          border: '1px solid rgba(108,99,255,0.2)',
          fontFamily: 'JetBrains Mono',
        }}
      >
        <LogOut size={10} /> Sign out {user.displayName ? `(${user.displayName.split(' ')[0]})` : ''}
      </div>
    </div>
  );
}
