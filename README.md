# MyLifeSrh

Personal work dashboard: tasks (board + list), projects (links, login credentials, modules, versions), client deployment data with encrypted tokens, calendar, backend learning notes with posters, interns & onboarding, and links.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Firebase Auth (Google) + Cloud Firestore · Cloudinary (images) · Vercel.

## Try it without any setup (demo mode)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **Try demo mode**. Sample data is stored only in your browser. The vault passphrase for the sample data is `demo1234`.

---

## 1. Firebase

1. https://console.firebase.google.com → **Create project** (Analytics not needed). The free **Spark** plan is enough: this app doesn't use Firebase Storage.
2. **Build → Authentication → Get started → Sign-in method** → enable **Google**.
3. **Build → Firestore Database → Create database** → location `asia-southeast1` (Singapore) → **production mode**.
4. **Firestore → Rules** → paste `firestore.rules`, replace `your.email@gmail.com` with your Google email → **Publish**.
5. **Project settings (gear) → General → Your apps → Web `</>`** → register an app and copy the `firebaseConfig` values.

## 2. Cloudinary (learning posters)

1. Sign up at https://cloudinary.com (the free plan is plenty).
2. **Settings → API Keys** → copy **Cloud name**, **API key** and **API secret**.

Uploads are **signed**: the browser asks `/api/cloudinary/sign` for a signature, and that route only answers a signed-in user whose Firebase ID token verifies and whose email is in `ALLOWED_EMAILS`/`NEXT_PUBLIC_ALLOWED_EMAILS`. The API secret never reaches the browser. Images go into `CLOUDINARY_FOLDER/<your uid>/`, and removing an image from a note deletes it from Cloudinary too.

## 3. Run locally

```bash
cp .env.example .env.local   # fill in Firebase + Cloudinary values and your email
npm install
npm run dev
```

## 4. Deploy to Vercel

1. Push this folder to a GitHub repo.
2. https://vercel.com → **Add New → Project** → import the repo.
3. Add every variable from `.env.example` under **Environment Variables** → **Deploy**.
4. **Important:** Firebase Console → **Authentication → Settings → Authorized domains** → add your Vercel domain (e.g. `mylifesrh.vercel.app`). Without this, Google sign-in fails in production.

> `NEXT_PUBLIC_*` values are baked in at build time. After changing them in Vercel, **Redeploy**.

---

## Data layout (Firestore)

```
users/{uid}/tasks/{id}        users/{uid}/projects/{id}   (links, creds, modules embedded)
users/{uid}/clients/{id}      (zones embedded)            users/{uid}/events/{id}
users/{uid}/learnings/{id}    users/{uid}/onboarding/{id} users/{uid}/interns/{id}
users/{uid}/links/{id}        users/{uid}/meta/vault      (salt + verifier only)
```

## Vault (tokens & passwords)

- Encrypted in the browser with the Web Crypto API: PBKDF2 (SHA-256, 600,000 iterations, random salt) → AES-256-GCM, a fresh random IV per value.
- Firestore only ever stores `{ ct, iv, updatedAt }`. The passphrase is never stored or sent anywhere.
- The vault auto-locks after 10 minutes. Revealed values hide again after 20 seconds.
- **If you forget the passphrase, encrypted values cannot be recovered.** Keep it somewhere safe.
- Check your company's policy before storing client or production credentials.

## Project structure

```
src/app/                 pages: / tasks projects projects/[id] clients calendar learning interns interns/[id] interns/onboarding links
src/app/api/cloudinary/  sign + delete routes (verify the Firebase ID token with jose)
src/components/          AppShell (sidebar), providers (auth, data, ui, vault), tasks, calendar, projects, interns, secrets, ui
src/lib/                 types, format, styles, store (Firestore + demo), crypto, images (Cloudinary), seed (demo data), markdown
```
