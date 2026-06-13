import 'dotenv/config';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore();
db.settings({ preferRest: true });

// Wipes campaign run-state only — customers, orders and segments are kept
const COLLECTIONS = ['campaigns', 'communications', 'comm_events'];

async function wipe(name: string) {
  let total = 0;
  while (true) {
    const snap = await db.collection(name).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    process.stdout.write(`\r  ${name}: deleted ${total}`);
  }
  console.log(`\r  ${name}: deleted ${total} docs`);
}

async function main() {
  console.log('🧹 Cleaning campaign run-state (customers/orders/segments untouched)…');
  for (const c of COLLECTIONS) await wipe(c);
  console.log('✅ Done — fresh demo state.');
}

main().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
