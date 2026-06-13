import { Request, Response, NextFunction } from 'express';
import admin from 'firebase-admin';
import { getDb } from '../db/firebase-admin';

// Routes the auth gate skips: server-to-server callbacks and health checks
const PUBLIC_PREFIXES = ['/api/receipts', '/health', '/api/ingest'];

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (PUBLIC_PREFIXES.some(p => req.path.startsWith(p))) {
    next();
    return;
  }

  // Ensure the admin app is initialized before using admin.auth()
  getDb();

  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Sign in with Google.' });
    return;
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    (req as Request & { user?: { uid: string; email?: string } }).user = {
      uid: decoded.uid,
      email: decoded.email,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session. Sign in again.' });
  }
}
