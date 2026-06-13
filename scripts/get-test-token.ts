/**
 * Local testing helper: mints a Firebase ID token for a test user so
 * protected API routes can be exercised with curl. Writes the token to
 * /tmp/xeno-test-token.txt (never printed).
 */
import 'dotenv/config';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { writeFileSync } from 'fs';

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  }),
});

const WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY;

async function main() {
  if (!WEB_API_KEY) throw new Error('Set FIREBASE_WEB_API_KEY in scripts/.env');
  const customToken = await getAuth().createCustomToken('local-test-user');
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${WEB_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );
  const data = (await res.json()) as { idToken?: string; error?: { message: string } };
  if (!data.idToken) throw new Error(`Token exchange failed: ${data.error?.message}`);
  writeFileSync('/tmp/xeno-test-token.txt', data.idToken);
  console.log('✅ ID token written to /tmp/xeno-test-token.txt (valid ~1h)');
}

main().catch(err => { console.error(err.message); process.exit(1); });
