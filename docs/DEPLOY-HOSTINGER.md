# Putting QanoonDraft live on Hostinger Business (database on Supabase)

| Part | Where it runs | Cost |
|---|---|---|
| The website (Next.js app) | **Hostinger Business**, as a "Node.js web app" | your plan |
| Database, logins, stored documents | **Supabase** (cloud) | free tier to start; Pro ($25/month) adds daily backups |
| Payments | **Safepay** | per transaction |
| Emails to lawyers and users | **Resend** | free tier: 3,000 emails/month |

Why the database isn't on Hostinger: Business plans include only MySQL. This app needs PostgreSQL, which Supabase provides together with secure logins and private file storage.

---

## Step 1: Supabase (about 15 minutes, once)

1. **Create the project.** At **supabase.com**, create a new project. Choose the **Singapore** or **Mumbai** region (closest to Pakistan), and save the database password somewhere safe.
2. **Create the database.** Open **SQL Editor → New query**. Open each file below from the package in Notepad, then **Ctrl+A**, copy, paste into the editor, and click **Run**. Run them in this order, waiting for "Success" each time:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/migrations/0002_billing_rpc.sql`
   3. `supabase/migrations/0003_app_rpcs.sql`
   4. `supabase/migrations/0004_user_lawyer_review.sql`
   5. `supabase/migrations/0005_heading_clause.sql`. Run this one on its own.
   6. `supabase/migrations/0006_admin_user_detail.sql`
   7. `supabase/migrations/0007_admin_console.sql`
   8. `supabase/migrations/0008_lawyer_editor.sql`
   9. `supabase/migrations/0009_plans_and_ai.sql`
   10. `supabase/migrations/0010_choose_category_plans.sql`
   10. `supabase/seed.sql`, which loads the 85 catalogue entries.
   11. `supabase/seed_templates.sql`, which loads all 85 templates. It's a large file; give it a moment.

   **If you already use this Supabase project on your computer**, it already has the earlier files. Run only the ones you haven't run yet. All of 0006–0010 are safe to run again.
3. **Set the website addresses.** Under **Authentication → URL Configuration**:
   - **Site URL:** `https://YOUR-DOMAIN`
   - **Redirect URLs:** `https://YOUR-DOMAIN/auth/callback`. Keep `http://localhost:3000/auth/callback` too if you still test locally.
4. **Require email confirmation.** Under **Authentication → Sign In / Providers → Email**, turn on **Confirm email**.
5. **Copy the keys.** Under **Project Settings → API keys**, copy the **Project URL**, the **anon / publishable** key and the **service_role / secret** key.

## Step 2: fill in the settings

Open `.env.production.example` and fill in each value. The comments say where every one comes from.

- **Safepay:** follow `docs/SAFEPAY.md`, and start with `SAFEPAY_ENV=sandbox`.
- **Two secret values you generate yourself:**
  - `FORM_DATA_KEY` (encrypts saved form answers) and `CRON_SECRET`. The file shows a one-line command for each; run it in any terminal with Node.js.
  - **Never lose `FORM_DATA_KEY`.** Store it somewhere safe and offline. Without it, saved answers can't be read back.
- **Email:** sign up at resend.com and add your domain. Put the API key in `RESEND_API_KEY`, and set `EMAIL_FROM` to an address on that domain.

## Step 3: Hostinger

1. In **hPanel** go to **Websites → Add website → Node.js Web App** (Hostinger may call it "Node.js app"), then choose **Upload your website files**.
2. **Upload the zip.** Upload `qanoondraft-app.zip` as it is. It contains `package.json` at the top level and no `node_modules`, and Hostinger installs and builds it.
3. **Build settings:**
   - **Framework:** Next.js
   - **Node.js version:** 22 (or 20)
   - **Install command:** `npm install`
   - **Build command:** `npm run build`
   - **Start command:** `npm start`
4. **Environment variables.** Add every line from your filled-in `.env.production.example`. Then click **Deploy**. The first build takes a few minutes.
5. **Domain.** Connect your domain to the app in hPanel. Hostinger issues the HTTPS certificate.

> Values whose names start with `NEXT_PUBLIC_` are built into the site. If you change one of them later, click **Redeploy**. Restarting isn't enough.

**Daily clean-up job.** In **hPanel → Advanced → Cron Jobs**, add a job that runs once a day:

```
curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-DOMAIN/api/cron/maintenance
```

It ends access that has lapsed and removes old unfinished drafts.

## Step 4: make yourself the admin

1. On the live site, sign up with your own email and confirm it.
2. In the Supabase **SQL Editor**, run:
   ```sql
   insert into public.admin_users (user_id, role)
   select id, 'super_admin' from auth.users where email = 'YOUR-EMAIL';
   ```
3. Reload the site. **Admin panel** now appears in the menu. Check that every Safepay row in **Pricing & payments** says **set**.

## Getting PDFs

Hostinger Business can't run the PDF engine (a headless browser). Without one:

- documents are still created, and the **Word file** is always available;
- **Download PDF** opens a print view, where users choose **Save as PDF**;
- lawyers receive the Word file by email.

For real, stored PDFs, run the free Gotenberg PDF service on any small server and connect it:

1. On a Hostinger KVM 1 VPS (or any Docker host), run:
   ```
   docker run -d --restart unless-stopped -p 3000:3000 gotenberg/gotenberg:8 gotenberg --api-basic-auth-username=qd --api-basic-auth-password=CHOOSE-A-LONG-PASSWORD
   ```
2. Put it behind HTTPS. The simplest way is a subdomain such as `pdf.YOUR-DOMAIN` through Caddy or Cloudflare.
3. Set these environment variables, then redeploy:
   - `GOTENBERG_URL=https://pdf.YOUR-DOMAIN`
   - `GOTENBERG_AUTH=qd:CHOOSE-A-LONG-PASSWORD`

## Checklist before announcing the site

- [ ] Sign up, confirm the email, log in.
- [ ] Generate an Urdu document. On the review screen, check that names and addresses appear in Urdu.
- [ ] Send a document to your own second email "as the lawyer":
  - [ ] edit a word;
  - [ ] add a comment;
  - [ ] click **Request revision**.
  - [ ] Check the notification, then confirm the changed wording appears on the document page and in the download.
- [ ] Make one Safepay sandbox payment, then cancel it (docs/SAFEPAY.md, step 3).
- [ ] Back up your environment values, especially `FORM_DATA_KEY`.

## If something goes wrong

| Symptom | Likely cause |
|---|---|
| Build fails on Hostinger | Check the Node version (20 or 22), and that all `NEXT_PUBLIC_*` variables are set *before* building |
| Error page "SUPABASE_SERVICE_ROLE_KEY is not set" | The secret key is missing or is the anon key |
| Login email links go to localhost | The Site URL in Supabase (Step 1.3) is wrong |
| "The database is missing migration …" | Run that SQL file (Step 1.2) |
| Paid, but access isn't given | See the table in docs/SAFEPAY.md, step 3 |

---

### Appendix: Hostinger VPS instead

The package also contains `Dockerfile` and `docker-compose.yml` for a Hostinger VPS. That setup runs the app, the PDF service, HTTPS and the daily job together.

1. Add `DOMAIN=your-domain` to the settings.
2. Run `docker compose up -d --build`.

The database stays on Supabase either way.
