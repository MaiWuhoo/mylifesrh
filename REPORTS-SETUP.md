# Weekly report: automatic every Monday 8:30 AM

Without this setup the report is still filled in, but only when you open
OrvexaPath on Monday after 8:30 AM. With it, Vercel fills it in for you at
8:30 AM and emails you a link, even if you don't open the app.

## 1. Service account key (Firebase)

1. Firebase Console → ⚙ Project settings → **Service accounts**.
2. Click **Generate new private key** → **Generate key**. A `.json` file downloads.
3. Keep this file private. Don't put it in the project folder or in Git.

From the file you need two values:

- `client_email` → `FIREBASE_CLIENT_EMAIL`
- `private_key` → `FIREBASE_PRIVATE_KEY` (copy everything between the quotes,
  from `-----BEGIN PRIVATE KEY-----` to `-----END PRIVATE KEY-----\n`, with the
  `\n` left as they are)

## 2. Environment variables (Vercel)

Vercel → your project → **Settings → Environment Variables**, for Production:

| Name                    | Value                                                    |
| ----------------------- | -------------------------------------------------------- |
| `CRON_SECRET`           | Any long random text, e.g. 32 letters and numbers        |
| `FIREBASE_CLIENT_EMAIL` | `client_email` from the key file                         |
| `FIREBASE_PRIVATE_KEY`  | `private_key` from the key file                          |
| `APP_URL` (optional)    | Your app's address, e.g. `https://orvexapath.vercel.app` |

Mark `CRON_SECRET` and `FIREBASE_PRIVATE_KEY` as **Sensitive**. The email uses
the same `SMTP_USER` / `SMTP_PASS` you already set up (EMAIL-SETUP.md). The
email goes to the email in your Profile, or the first address in
`NEXT_PUBLIC_ALLOWED_EMAILS`.

Then **Redeploy**. `vercel.json` already has the job:
`30 0 * * 1` = every Monday 00:30 UTC = 8:30 AM Malaysia time.
On the Hobby plan Vercel may run it any time within that hour.

## 3. Test it

From a terminal (replace the address and secret):

```
curl -H "Authorization: Bearer YOUR_CRON_SECRET" "https://YOUR-APP.vercel.app/api/cron/weekly-report?meeting=2026-12-21"
```

You get back a short JSON: `report <id>` and `emailed ...` for your account,
or `already there` if that week's report exists. Delete a test report from
the Reports page if you don't want it.

Vercel → project → **Settings → Cron Jobs** shows the job and lets you run it.
Without `?meeting=` it does nothing unless it's Monday.
