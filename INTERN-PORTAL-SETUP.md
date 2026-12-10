# OrvexaPath Intern Portal: setup

Interns use the **same address** as you and press **Sign in with Google**.
OrvexaPath checks the email:

- In `NEXT_PUBLIC_ALLOWED_EMAILS`: you, the mentor. You get OrvexaPath.
- Has active portal access (Interns › name › **Portal access**): the intern gets the teal Intern Portal.
- Anyone else: "no access" and signed out.

## 1. Check the environment variable (Vercel)

`NEXT_PUBLIC_ALLOWED_EMAILS` must contain **your** Google email (it probably already does).
Vercel › Project › Settings › Environment Variables. Redeploy after changing it.

## 2. Publish the new Firestore rules (one time)

1. Open `firestore.rules` from this update.
2. Replace `your.email@gmail.com` with your Google email (lowercase), the same one as in your current rules.
3. Firebase Console › **Firestore Database** › **Rules** › paste the whole file › **Publish**.

No plan change and no Cloud Functions needed.

## 3. Give an intern access

1. OrvexaPath › Interns › the intern › **Portal access**.
2. Type the Google email they sign in with › **Give portal access**.
3. Keep OrvexaPath open for a few seconds: your app writes their portal copy.
4. Press **Preview [name]'s portal** to see what they see.
5. Send them the OrvexaPath link.

## What is stored where

| Path                                               | What                                                                                         | Who can read                                                                    |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `portalAccess/{email}`                             | intern id, your uid, Active/Revoked, end date, permissions                                   | that intern, and you                                                            |
| `users/{you}/portals/{internId}`                   | filtered copy: projects, shared links (no credentials), modules, team, onboarding, your note | that intern                                                                     |
| `users/{you}/portals/{internId}/learning/{noteId}` | learning notes from the folders you share                                                    | that intern                                                                     |
| `users/{you}/portalProgress/{internId}`            | onboarding items the intern ticked, notes they marked read                                   | you, and that intern (can write)                                                |
| `users/{you}/tasks/{id}`                           | tasks                                                                                        | you; an intern reads their own (and team-mates' on the same project if allowed) |

An intern can change only: status (To do ↔ In progress → In Review), checklist ticks, their notes, their links, comments.
They cannot change title, due date, quality, or mark Complete. Access stops at the internship end date or when you revoke it.

## Quick check after publishing

1. Sign in as yourself: OrvexaPath loads as before, no error toast about rules.
2. Give access to a second Google account you own › open OrvexaPath in a private window › sign in with it.
3. You should see the teal portal with only that intern's tasks.
4. Press **Start task**, then **Submit for review**: it appears in your Interns › Waiting for your review.

If an intern sees "Your portal is almost ready", open OrvexaPath yourself once (your app writes their copy).
If you see "Intern portal not updated: publish the new Firestore rules first", step 2 is not done yet.

## Stage 4b: what to share, and where

- **Second project:** Interns › Edit profile › **+ Also on another project** (with a role, e.g. "Frontend (support)"). The intern gets a project switcher on My Project.
- **Calendar:** on any event, **Show in the intern portal**: _All interns_ or _Only [name]_ (e.g. a 1:1).
- **General links:** Links › edit a link › tick **Share with interns**. Project links are shared by default; untick them in Portal access.
- **Learning:** Portal access › Learning notes › tick the folders to share.
- **Onboarding:** interns can tick items themselves. You see "Ticked by [name]" on their Onboarding tab. Unticking there clears it for both of you.

**Publish the rules again** after installing 4b (new paths for learning notes and progress). Same steps as section 2.
