# Deploying XENO Studio

Three services: **backend** (:3001) and **channel-service** (:3002) → Render; **frontend** → Vercel. Config files `render.yaml` and `frontend/vercel.json` are already in the repo. Total time ~20–30 min.

---

## 1. Push to GitHub

From `xeno-studio/` (already a git repo with all work committed on branch `ai-marketing-employee`):

```bash
# merge the feature branch into main, then publish
git checkout main
git merge ai-marketing-employee

# create the GitHub repo and push (uses the GitHub CLI; run `gh auth login` first if needed)
gh repo create xeno-studio --public --source=. --remote=origin --push
# …or, if you made the repo in the GitHub UI:
#   git remote add origin https://github.com/<you>/xeno-studio.git
#   git push -u origin main
```

Secrets are safe: `.env` files and `*firebase-adminsdk*.json` are git-ignored (only `.env.example`s are tracked). Double-check with `git ls-files | grep -iE 'env|adminsdk'` → should show only `*.env.example`.

---

## 2. Backend + channel-service → Render

Render reads `render.yaml` (a Blueprint) and creates both web services.

1. **New → Blueprint** in the Render dashboard, connect the GitHub repo. It detects `render.yaml` and proposes **xeno-backend** and **xeno-channel-service**.
2. Set the env vars marked `sync: false` (they're intentionally not in the repo):
   - **xeno-backend**: `GROQ_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (paste the full key incl. `\n`s — Render keeps them literal, and `db/firebase-admin.ts` converts `\n`→newline), `INGEST_API_KEY`.
   - Leave `CHANNEL_SERVICE_URL` and `CRM_RECEIPT_URL` blank for now.
3. Click **Apply** → both build (`npm install && npm run build`) and start (`npm start`). Note the two URLs, e.g. `https://xeno-backend.onrender.com` and `https://xeno-channel-service.onrender.com`.
4. **Cross-wire the two URLs** (the callback loop), then let them redeploy:
   - xeno-backend → `CHANNEL_SERVICE_URL = https://xeno-channel-service.onrender.com`
   - xeno-channel-service → `CRM_RECEIPT_URL = https://xeno-backend.onrender.com/api/receipts`
5. Health-check: open `https://xeno-backend.onrender.com/health` → `{"status":"ok"}`.

> Render's free tier sleeps idle services (~50s cold start). Fine for a demo; hit each `/health` once before recording to warm them.

---

## 3. Frontend → Vercel

1. **Add New → Project**, import the repo, set **Root Directory = `frontend`**. Vercel reads `frontend/vercel.json` (framework `vite`, SPA rewrite).
2. Environment variables:
   - `VITE_BACKEND_URL = https://xeno-backend.onrender.com`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` (from your Firebase web app config — same values as `frontend/.env`).
3. **Deploy.** Note the URL, e.g. `https://xeno-studio.vercel.app`.

CORS: the backend already allows all origins (`cors({ origin: '*' })` in `index.ts`), so no change needed.

---

## 4. Firebase: authorize the deployed domain

Google sign-in only works from allow-listed domains.

- Firebase Console → **Authentication → Settings → Authorized domains → Add domain** → `xeno-studio.vercel.app`.
- Confirm **Authentication → Sign-in method → Google** is enabled.

---

## 5. Seed prod data + smoke test

The seed/admin scripts use `scripts/.env` (same Firebase project as prod, so this seeds prod):

```bash
cd scripts && npx tsx seed.ts        # 1k customers, 5k orders, demo segment, brand profile
```

Then open the Vercel URL, sign in with Google, and run the closed loop once:
1. Strategy Panel → *"win back high-spending Mumbai customers who've gone quiet"* → approve the proposal card.
2. Watch stats climb; trigger the watchdog:
   `curl -X POST https://xeno-channel-service.onrender.com/control/chaos -H 'Content-Type: application/json' -d '{"failRate":0.6,"durationMs":30000}'`
3. Confirm the campaign auto-pauses and the Activity feed shows the watchdog entry.

Run `scripts/cleanup.ts` to reset run-state before recording the final video.

---

## Quick reference — env vars by service

| Service | Vars |
|---|---|
| Render · xeno-backend | `PORT=3001`, `GROQ_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `INGEST_API_KEY`, `CHANNEL_SERVICE_URL` |
| Render · xeno-channel-service | `PORT=3002`, `CRM_RECEIPT_URL` |
| Vercel · frontend | `VITE_BACKEND_URL`, `VITE_FIREBASE_*` |
