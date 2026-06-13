import { useCallback, useState } from 'react';
import './index.css';
import { useAuth } from '@/lib/auth';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { Preloader } from '@/components/layout/Preloader';
import { NavRail } from '@/components/layout/NavRail';
import { LiveTicker } from '@/components/layout/LiveTicker';
import { MorningBrief } from '@/components/morning-brief/MorningBrief';
import { CampaignGallery } from '@/components/campaigns/CampaignGallery';
import { CampaignStory } from '@/components/campaigns/CampaignStory';
import { AudienceGallery } from '@/components/audiences/AudienceGallery';
import { CustomersView } from '@/components/customers/CustomersView';
import { AnalyticsView } from '@/components/analytics/AnalyticsView';
import { ActivityFeed } from '@/components/activity/ActivityFeed';
import { StrategyPanel } from '@/components/strategy-panel/StrategyPanel';
import { AnimatePresence, motion } from 'framer-motion';

type Page = 'brief' | 'campaigns' | 'audiences' | 'customers' | 'analytics' | 'activity';

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState<Page>('brief');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitial, setAiInitial] = useState<string | undefined>(undefined);
  const { user, authLoading } = useAuth();

  const openAI = useCallback((msg?: string) => {
    setAiInitial(msg);
    setAiOpen(true);
  }, []);

  const handleSelectCampaign = (id: string) => {
    setSelectedCampaignId(id);
    setPage('campaigns');
  };

  if (!authLoading && !user) {
    return <LoginScreen />;
  }

  return (
    <>
      <Preloader onComplete={() => setLoaded(true)} />

      {loaded && user && (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg)' }}>
          <NavRail active={page} onNav={(id) => { setPage(id as Page); setSelectedCampaignId(null); }} onOpenAI={() => openAI()} />

          <main className="flex-1 flex overflow-hidden relative">
            <AnimatePresence mode="wait">
              {page === 'brief' && (
                <motion.div key="brief" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <MorningBrief onNav={(id) => setPage(id as Page)} onOpenAI={openAI} />
                </motion.div>
              )}

              {page === 'campaigns' && !selectedCampaignId && (
                <motion.div key="campaigns" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <CampaignGallery onSelectCampaign={handleSelectCampaign} onOpenAI={openAI} />
                </motion.div>
              )}

              {page === 'campaigns' && selectedCampaignId && (
                <motion.div key={`story-${selectedCampaignId}`} className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <CampaignStory campaignId={selectedCampaignId} onBack={() => setSelectedCampaignId(null)} />
                </motion.div>
              )}

              {page === 'audiences' && (
                <motion.div key="audiences" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <AudienceGallery onOpenAI={openAI} onCampaignLaunched={handleSelectCampaign} />
                </motion.div>
              )}

              {page === 'customers' && (
                <motion.div key="customers" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <CustomersView />
                </motion.div>
              )}

              {page === 'analytics' && (
                <motion.div key="analytics" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <AnalyticsView />
                </motion.div>
              )}

              {page === 'activity' && (
                <motion.div key="activity" className="flex-1 flex flex-col overflow-hidden"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <ActivityFeed />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          <StrategyPanel open={aiOpen} onClose={() => { setAiOpen(false); setAiInitial(undefined); }} initialMessage={aiInitial} />
          <LiveTicker />
        </div>
      )}
    </>
  );
}
