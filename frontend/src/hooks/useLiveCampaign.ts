import { useEffect, useState } from 'react';
import { doc, onSnapshot, collection, query, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Campaign } from '@/lib/api';

export function useLiveCampaign(campaignId: string | null) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [recentEvents, setRecentEvents] = useState<{ customerName: string; eventType: string; ts: string }[]>([]);

  useEffect(() => {
    if (!campaignId) return;
    const unsub = onSnapshot(doc(db, 'campaigns', campaignId), snap => {
      if (snap.exists()) setCampaign({ id: snap.id, ...snap.data() } as Campaign);
    });
    return unsub;
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId) return;
    const q = query(
      collection(db, 'comm_events'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const unsub = onSnapshot(q, snap => {
      const events = snap.docs.map(d => ({
        customerName: d.data().metadata?.customerName ?? 'Customer',
        eventType: d.data().eventType,
        ts: new Date().toLocaleTimeString(),
      }));
      setRecentEvents(events);
    });
    return unsub;
  }, [campaignId]);

  return { campaign, recentEvents };
}

export function useLiveCampaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'campaigns'), orderBy('createdAt', 'desc'), limit(20));
    const unsub = onSnapshot(q, snap => {
      setCampaigns(snap.docs.map(d => ({ id: d.id, ...d.data() } as Campaign)));
      setLoading(false);
    });
    return unsub;
  }, []);

  return { campaigns, loading };
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  campaignId: string | null;
  segmentId: string | null;
  proposalId: string | null;
  createdAt: { seconds: number } | null;
}

// Live audit timeline: every state-changing action (agent, watchdog, or human)
// streams in here as it happens.
export function useLiveActivity(max = 50) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'agent_activity'), orderBy('createdAt', 'desc'), limit(max));
    const unsub = onSnapshot(q, snap => {
      setEntries(snap.docs.map(d => ({ id: d.id, ...d.data() } as ActivityEntry)));
    });
    return unsub;
  }, [max]);

  return entries;
}

export function useLiveTickerEvents() {
  const [events, setEvents] = useState<{ commId: string; customerName: string; eventType: string }[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'comm_events'), orderBy('createdAt', 'desc'), limit(30));
    const unsub = onSnapshot(q, snap => {
      setEvents(snap.docs.map(d => ({
        commId: d.data().commId,
        customerName: d.data().metadata?.customerName ?? 'Someone',
        eventType: d.data().eventType,
      })));
    });
    return unsub;
  }, []);

  return events;
}
