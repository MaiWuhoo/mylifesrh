# OrvexaPath email notifications

OrvexaPath emails an intern when you:

- **assign a task** (Assign task page, or the task popup) with **Notify [name] by email** ticked,
- **mark a task complete or send it back** on the Review page with **Email [name] about this** ticked,
- **save a note** in Portal access with **Also email [name]** ticked.

And it emails **you** when an intern presses **Submit for review** in their portal (with their notes, links and a **Review now** button).
Turn that off per intern in Portal access › Email notifications. Interns cannot send any other email: the server checks with Firestore that the task is theirs and really In Review, and always sends it to you.

Emails to interns go to the intern's portal Google email (Portal access), or their profile email if there is no portal email.
They are sent from your own Gmail, so replies come back to you. Only you (the email in `NEXT_PUBLIC_ALLOWED_EMAILS`) can send them.

## 1. Install the mail library (once)

In the project folder:

```
npm install nodemailer
npm install -D @types/nodemailer
```

Commit `package.json` and `package-lock.json` so Vercel installs it too.

## 2. Create a Gmail App Password

1. Go to https://myaccount.google.com › **Security**.
2. Turn on **2-Step Verification** if it is off (App Passwords need it).
3. Search for **App passwords** (or open https://myaccount.google.com/apppasswords).
4. Name it `OrvexaPath` › **Create**. Copy the 16-letter password (spaces don't matter).

If you use a company Google Workspace account and App passwords is missing, your admin has turned it off. Use a personal Gmail instead, or ask your admin.

## 3. Add the variables

In `.env.local` (for `npm run dev`) **and** in Vercel › Project › Settings › Environment Variables:

```
SMTP_USER=your.email@gmail.com
SMTP_PASS=abcdabcdabcdabcd
# optional: the name interns see
MAIL_FROM=Your Name via OrvexaPath <your.email@gmail.com>
```

Not using Gmail? Also set `SMTP_HOST` and `SMTP_PORT` (465 = SSL, 587 = STARTTLS).
These have no `NEXT_PUBLIC_` prefix, so the password never reaches the browser.

Redeploy on Vercel after adding them.

## 4. Test

OrvexaPath › Interns › an intern › **Portal access** › Email notifications › **Send a test to me**.
It should say **Set up** and the test email arrives in your inbox.

## Good to know

- Demo mode never sends email.
- After installing this update, open OrvexaPath once yourself: your app records your email for the "submitted" notifications.
- Gmail allows about 500 emails a day, far more than you need.
- If an email fails, the task is still saved. The message tells you why (for example a wrong App Password).
