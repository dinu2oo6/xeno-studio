import admin from 'firebase-admin';

let _db: admin.firestore.Firestore;

export function getDb(): admin.firestore.Firestore {
  if (!_db) {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
        }),
      });
    }
    _db = admin.firestore();
    // This network blocks gRPC; Firestore REST over HTTPS works
    _db.settings({ preferRest: true });
  }
  return _db;
}

export const FieldValue = admin.firestore.FieldValue;
export const Timestamp = admin.firestore.Timestamp;
