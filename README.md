# QanoonDraft

A subscription platform for Pakistan that drafts legal documents in English and Urdu from guided forms.

- Architecture, database design and roadmap: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- What is done and what is next: [`docs/PROGRESS.md`](docs/PROGRESS.md)
- **Going live on Hostinger:** [`docs/DEPLOY-HOSTINGER.md`](docs/DEPLOY-HOSTINGER.md)
- **Payments with Safepay:** [`docs/SAFEPAY.md`](docs/SAFEPAY.md) (Whop alternative: [`docs/WHOP.md`](docs/WHOP.md))

## Admin panel at a glance
Sign in as a super admin and open **Admin panel**:
- **Dashboard**: quick actions, items needing attention, key numbers.
- **Categories & documents**: add or edit categories and documents. The web address fills itself in.
- **Upload a template**: write the document in Word with `{{placeholders}}`, upload it, and get a guided form. A sample Word file is provided.
- **Templates / Legal review**: fine-tune questions and clauses, preview, and publish.
- **Users & access**: search users, give or extend free access, suspend accounts.
- **Plans & payments**: the full-access plan plus category plans (e.g. "Property — PKR 300"), prices, AI drafts per plan, the payment connection, and payments.
- **AI connections / Generate with AI**: add OpenAI, Claude, Gemini or OpenAI-compatible API keys (stored encrypted); generate draft templates; switch on subscriber AI drafting per category. See `docs/AI-AND-PLANS.md`.
- **Announcement bar**: a coloured message across the site, with a live preview and optional start/end dates.
- **Settings**: support email, draft clean-up, generation limits.

## Prerequisites
- Node.js 20.11+ and npm
- [Supabase CLI](https://supabase.com/docs/guides/cli) and Docker, for the local database
- A Safepay merchant account for payments (see `docs/SAFEPAY.md`). Until then, set `PAYMENT_PROVIDER=none` and grant free access from Admin → Users.

## Local setup
```bash
npm install
cp .env.example .env.local          # fill in values; see comments in the file
supabase start                      # local Postgres + Auth + Storage
supabase db reset                   # applies supabase/migrations/* and supabase/seed.sql
npm run dev                         # http://localhost:3000
```
Generate the form-data key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
Make yourself an admin (in the Supabase SQL editor). Roles: `super_admin`, `content_admin` (catalogue + template builder), `legal_reviewer` (must record credentials), `support`:
```sql
insert into admin_users (user_id, role) select id, 'super_admin' from auth.users where email = 'you@example.com';
insert into admin_users (user_id, role, credentials)
  select id, 'legal_reviewer', 'Advocate High Court, enrolment no. …' from auth.users where email = 'reviewer@example.com';
```

### Before payments go live
Payments are deferred. To let testers and early users create documents, a super admin opens **Admin → Users → (user) → Complimentary access** and grants a number of days. This is recorded and audited separately from paid subscriptions and creates no payment records. Set `PAYMENT_PROVIDER=manual_test` in development; the Safepay keys are only needed when payments are switched on.

### Load the drafted template library (all 85 documents)
The platform ships with a template for **every one of the 85 catalogue documents**, drafted by Claude in English and Urdu:
- powers of attorney, affidavits, property agreements and notices;
- legal notices and court applications/suits;
- business and family documents;
- authorisations. They are published as **drafting templates**:
- They have **not** been reviewed by a lawyer on the platform's behalf. Every document says so, and users are prompted to have their own lawyer check it.
- No legal review records are created for them.

To load them:
1. Apply all migrations in order, including `0005_heading_clause.sql` (run it on its own before the next step), `0006_admin_user_detail.sql`, `0007_admin_console.sql` (admin panel: pricing, announcement bar, settings) `0008_lawyer_editor.sql` (lawyer edits, comments and document revisions) `0009_plans_and_ai.sql` (category plans, AI connections, AI drafts) and `0010_choose_category_plans.sql` ("pick a category" plans).
2. Run `supabase/seed_templates.sql` in the Supabase SQL editor.

It is safe to run again. If you loaded an earlier batch, re-running it publishes the updated versions and archives the old ones; documents already generated keep their original version. To regenerate it after editing `src/lib/templates/library/*`, run `npm run db:seed-templates`.

### Email (lawyer review requests)
When a user sends a draft for legal review, the lawyer gets an email with the PDF attached and a secure link (no account needed). The user is notified in the app and by email when the lawyer responds.
- **Development:** `EMAIL_PROVIDER=log`. Emails are printed in the server console, including the review link, so you can open it yourself.
- **Production:** create a free account at resend.com and verify your domain. Then set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`.

### Publishing your own document (with or without platform legal review)
1. Admin → Catalogue: check the document and its variations (e.g. Special / General).
2. Admin → Templates → document → *Create template* for a province → build sections, fields and clauses in English and Urdu; use *Preview* with sample answers.
3. *Submit for legal review* (only possible when the checks panel is clean).
4. The legal reviewer opens Admin → Legal review, reads both texts and approves (or requests changes).
5. A content admin publishes. The document switches from "Coming soon" to available.

### Fonts
`public/fonts/` already contains **Noto Nastaliq Urdu** (Regular, Bold; SIL Open Font License, licence file included). Optionally add `NotoSerif-Regular.ttf` (Google Fonts, OFL) for English documents; without it English output falls back to Times-style serif.

### PDF service
Run Gotenberg locally: `docker run --rm -p 3001:3000 gotenberg/gotenberg:8`, then set `PDF_ENGINE=gotenberg` and `GOTENBERG_URL=http://localhost:3001`.

## Tests
```bash
npm run test:engine      # forms, validation, assembly, DOCX + PDF (EN/UR); needs: npx playwright install chromium
npm run test:payments    # webhook signatures, billing rules, encryption, log redaction
npm run db:test          # migrations + RLS + workflow + billing RPC on a throwaway Postgres
                         # (set PGHOST/PGPORT/PGUSER to a local Postgres 15+ superuser)
URDU_FONT_PATH=public/fonts/NotoNastaliqUrdu-Regular.ttf npm run test:engine   # render with the real Nastaliq font
```
Rendered samples are written to `test-output/`.

## Deployment (recommended)
1. **Supabase** (Pro plan for daily backups + PITR). Region Singapore or Mumbai. Run `supabase link` then `supabase db push`.
   - Auth: enable "Confirm email" and set the Site URL and redirect URL (`https://YOUR_DOMAIN/auth/callback`).
   - Storage: create a **private** bucket `generated-documents`.
2. **Gotenberg** on a small container host (Fly.io, Railway, a VPS). Put it behind auth and keep it off the public internet where possible.
3. **Vercel** for the Next.js app. Set every variable from `.env.example` (production values; `PAYMENT_PROVIDER=safepay`). Add a cron for `GET /api/cron/maintenance` daily with header `Authorization: Bearer $CRON_SECRET`.
4. **Safepay** dashboard:
   - Create the PKR 1,200 monthly plan and copy its `plan_…` id into `SAFEPAY_PLAN_ID`.
   - Add the webhook endpoint `https://YOUR_DOMAIN/api/webhooks/safepay` and subscribe to the `subscription.*` events.
   - Copy the shared secret into `SAFEPAY_WEBHOOK_SECRET`.
5. Turn on error monitoring (Sentry DSN) and uptime checks on `/` and the webhook route.

## Important
- Templates in `src/lib/engine/samples/` are **development samples only, not legally reviewed**. The database refuses to approve or publish them, and every output is watermarked.
- Real templates are authored in the admin portal and published only after a recorded legal review.
- The platform provides drafting assistance, not legal advice.
