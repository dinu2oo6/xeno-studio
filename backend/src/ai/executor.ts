import { getDb } from '../db/firebase-admin';
import { createSegment, queryCustomers } from '../db/segments';
import { createProposal } from '../services/proposals';
import { pauseCampaignById } from '../services/campaignControl';
import { updateBrand } from '../services/memory';
import { logActivity } from '../services/activity';

export async function executeTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  const db = getDb();

  switch (name) {
    case 'preview_segment': {
      const docs = await queryCustomers(args.filters as never);
      const samples = docs.slice(0, 5).map(d => ({ name: d.data().name, city: d.data().city, totalSpent: d.data().totalSpent }));
      return { customerCount: docs.length, samples };
    }

    case 'create_segment': {
      const result = await createSegment(
        args.name as string,
        (args.description as string) ?? '',
        args.filters as never
      );
      await logActivity({
        actor: 'agent',
        action: 'Created segment',
        detail: `"${args.name}" — ${result.customerCount.toLocaleString()} customers`,
        segmentId: result.segmentId,
      });
      return result;
    }

    case 'propose_campaign': {
      const { name, segmentId, channel, messageTemplate, objective, variantB } = args as {
        name: string; segmentId: string; channel: string; messageTemplate: string;
        objective?: string; variantB?: string;
      };
      return createProposal({ name, segmentId, channel, messageTemplate, objective, variantB });
    }

    case 'pause_campaign': {
      const { campaignId, reason } = args as { campaignId: string; reason?: string };
      return pauseCampaignById(campaignId, 'agent', reason ?? 'Paused by the Copilot');
    }

    case 'get_campaign_stats': {
      const { campaignId } = args as { campaignId: string };
      const doc = await db.collection('campaigns').doc(campaignId).get();
      if (!doc.exists) return { error: 'Campaign not found' };
      const data = doc.data()!;
      const stats = data.stats;
      const openRate = stats.delivered > 0 ? ((stats.opened / stats.delivered) * 100).toFixed(1) : '0';
      const clickRate = stats.opened > 0 ? ((stats.clicked / stats.opened) * 100).toFixed(1) : '0';
      return {
        name: data.name,
        status: data.status,
        channel: data.channel,
        stats,
        openRate: `${openRate}%`,
        clickRate: `${clickRate}%`,
        deliveryRate: stats.sent > 0 ? `${((stats.delivered / stats.sent) * 100).toFixed(1)}%` : '0%',
        conversions: stats.converted ?? 0,
        revenue: stats.revenue ? `₹${Number(stats.revenue).toLocaleString('en-IN')}` : '₹0',
      };
    }

    case 'list_segments': {
      const snap = await db.collection('segments').orderBy('createdAt', 'desc').limit(20).get();
      return snap.docs.map(d => ({ id: d.id, name: d.data().name, customerCount: d.data().customerCount }));
    }

    case 'list_campaigns': {
      const snap = await db.collection('campaigns').orderBy('createdAt', 'desc').limit(20).get();
      return snap.docs.map(d => ({
        id: d.id, name: d.data().name, status: d.data().status,
        channel: d.data().channel, customerCount: d.data().customerCount,
      }));
    }

    case 'update_brand_profile': {
      const { voice, bannedPhrases, productContext } = args as {
        voice?: string; bannedPhrases?: string[]; productContext?: string;
      };
      const patch: Record<string, unknown> = {};
      if (voice) patch.voice = voice;
      if (Array.isArray(bannedPhrases)) patch.bannedPhrases = bannedPhrases;
      if (productContext) patch.productContext = productContext;
      const updated = await updateBrand(patch);
      await logActivity({
        actor: 'agent',
        action: 'Updated brand profile',
        detail: voice ? `Voice: "${voice}"` : 'Brand guidelines updated',
      });
      return updated;
    }

    case 'suggest_opportunities': {
      // Multi-field range queries need composite indexes; reuse queryCustomers
      // which keeps a single server-side range and post-filters in memory
      const [lapsed, newBuyers, highSpenders] = await Promise.all([
        queryCustomers({ minTotalSpent: 2000, minDaysSinceLastOrder: 45, maxDaysSinceLastOrder: 90 }),
        queryCustomers({ minOrderCount: 1, maxOrderCount: 1 }),
        queryCustomers({ minTotalSpent: 8000 }),
      ]);

      return [
        {
          title: 'Win back lapsed high-value customers',
          description: `${lapsed.length} customers spent ₹2,000+ but haven't bought in 45–90 days`,
          customerCount: lapsed.length,
          suggestedChannel: 'WhatsApp',
          priority: 1,
        },
        {
          title: 'Nudge first-time buyers for a second purchase',
          description: `${newBuyers.length} customers placed exactly one order — convert them to loyalists`,
          customerCount: newBuyers.length,
          suggestedChannel: 'WhatsApp',
          priority: 2,
        },
        {
          title: 'Reward your top spenders with exclusivity',
          description: `${highSpenders.length} customers have spent ₹8,000+ — a VIP-feel message drives repeat purchases`,
          customerCount: highSpenders.length,
          suggestedChannel: 'Email',
          priority: 3,
        },
      ];
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
