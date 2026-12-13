# QanoonDraft — Architecture, Database Design and Roadmap

*Working name "QanoonDraft"; rename freely. Status: Phases 1, 2, 3 and 5 built; payments (Phase 4) deferred by decision. See `docs/PROGRESS.md`.*

## 1. Summary of key decisions

| Area | Decision | Why |
|---|---|---|
| App framework | Next.js 15 (App Router) + React 19 + TypeScript (strict) | Server Components keep secrets and business logic server-side; one deployable. |
| UI | Tailwind CSS v4 + shadcn-style components + Lucide | Matches the brief; brand tokens in `globals.css`. |
| Database / auth | Supabase (Postgres 15+, Auth, Storage) | Postgres with Row Level Security makes "one user can never read another's data" a database guarantee, not just an app convention. Supabase Auth gives email verification and bcrypt password hashing. |
| Payments | **Safepay Subscriptions** (primary), behind a provider interface | See §4. Pakistani, SBP-licensed, has a real recurring-billing API with signed webhooks. |
| Document engine | Framework-free TypeScript module (`src/lib/engine`) | Schema-driven forms, conditions, validation and deterministic clause assembly. It runs in a route, a worker or a test. |
| DOCX | `docx` library, bidi paragraphs and RTL runs, complex-script font set, Urdu font embeddable | Produces real, editable Word text. Verified RTL output (§6). |
| PDF | HTML → headless Chromium (Gotenberg in production, Playwright worker as an alternative) | Nastaliq needs full OpenType shaping. Pure-JS PDF libraries (pdf-lib, PDFKit) draw Urdu as disconnected, reversed glyphs. Chromium produces a real text PDF with the font embedded. |
| AI | None in v1 | Deterministic templates only. The engine is the authority; AI can later suggest changes that need user approval (§10). |

## 2. System overview

```
Browser (Next.js pages, RLS-scoped Supabase session)
   │  HTTPS
   ▼
Next.js server (Vercel or a Node container)
   ├─ Server Components / Server Actions  ── user-scoped Supabase client (RLS applies)
   ├─ /api/payments/checkout, /cancel     ── creates a pending subscription, calls the provider
   ├─ /api/webhooks/[provider]            ── signature-verified → billing service → atomic SQL RPC
   ├─ generateAction (server action)       ── entitlement check → engine → DOCX/PDF → private Storage
   ├─ /api/documents/[id]/download        ── owner check → stream PDF / DOCX / print view
   └─ /api/cron/maintenance               ── daily: expire lapsed access, purge stale drafts
   │
   ├──► Supabase Postgres (RLS, triggers, RPCs)   ├──► Supabase Storage (private bucket)
   ├──► Safepay API / hosted checkout             └──► Gotenberg (Chromium PDF service)
```

Trust boundaries:
- **Browser.** Anon key only, so every query is filtered by RLS. It can never write subscriptions, payments, audit logs or generated documents.
- **Server, user context.** Acts as the signed-in user, so RLS still applies.
- **Server, service role.** Used only after an explicit authorisation step: a webhook signature check, an entitlement check before generation, or an admin role check.
- **Database.** Final gate. Triggers enforce entitlement on generation, template immutability and the legal-review workflow, even if application code is wrong.

## 3. Project structure

```
src/
  app/
    (public)/          homepage, /documents library, about, contact, terms, privacy, disclaimer
    (auth)/            login, register, verify-email, forgot-password + server actions
    (portal)/          dashboard, create → create/[slug] (variant + province) → create/[slug]/form (wizard),
                       my-documents (+ [id] preview/download/duplicate/delete), drafts, subscription,
                       payments, profile, help
      admin/           overview, users (+[id]), catalogue (+documents/[id]), templates (+[documentId],
                       version/[versionId] = builder), review (+[versionId]), analytics, audit, settings
    api/
      payments/checkout, payments/cancel
      webhooks/[provider]
      documents/[id]/download
      cron/maintenance
    auth/callback      PKCE code exchange for email links
    dev/test-checkout  development-only simulated provider (404 in production)
  components/          ui/, site/, portal/, library/, forms/ (option picker, field inputs, form wizard),
                       admin/ (template builder, review form, catalogue forms, user actions)
  lib/
    engine/            ← document engine (no framework imports)
      types.ts conditions.ts validators.ts assemble.ts lint.ts
      render/html.ts render/docx.ts render/pdf.ts
      samples/         development-only placeholder templates (watermarked)
    payments/          types.ts safepay.ts manual-test.ts billing.ts (pure) service.ts registry.ts
    supabase/          server.ts (user + service-role clients), client.ts
    templates/load.ts  DB definition → engine; published options per document
    documents/         service.ts (drafts, generation, storage, download, duplicate, delete), render-config.ts
    settings.ts        platform settings (announcement, retention, rate limit, support email)
    catalog/           initial-catalogue.ts (names only) + queries.ts
    account.ts admin.ts crypto.ts logger.ts rate-limit.ts env.ts legal-copy.ts
  middleware.ts        session refresh + signed-out redirect
supabase/
  migrations/0001_init.sql 0002_billing_rpc.sql 0003_app_rpcs.sql (definitions, builder, review, admin)
             0004_user_lawyer_review.sql (drafting-template publication, lawyer review links, notifications)
             0005_heading_clause.sql (centred heading block)
             0006_admin_user_detail.sql (admin user page RPC, no service role)
             0007_admin_console.sql (pricing, announcement bar, settings, overview; agreed price per subscription)
  seed_templates.sql   generated: all 85 drafted templates (review_basis = user_lawyer)
  seed.sql             generated catalogue (85 documents, all "coming soon")
  tests/               supabase_stub.sql rls_test.sql billing_test.sql app_rpcs_test.sql run.sh
tests/                 engine.test.ts payments.test.ts
scripts/generate-seed.ts
```

## 4. Payments

### Provider recommendation: Safepay

- Safepay is a Pakistani payment gateway that received a pilot operations licence from the State Bank of Pakistan in 2022.
- It has a **Subscriptions** feature: the merchant defines a plan (amount in PKR, monthly interval), the customer saves a card on Safepay's hosted page, and Safepay charges that card each interval.
- Events arrive as signed webhooks: `subscription.payment.succeeded` activates or renews, and `…payment.failed`, `…unpaid`, `…canceled` and `…ended` change status.
- Webhooks are signed with HMAC-SHA512 in `X-SFPY-SIGNATURE`. Safepay's own docs say redirects are UI feedback only and webhooks are the source of truth.
- Sandbox integration is free.

Limitations to plan for:
- Safepay recurring billing is **card-only**. Mobile-wallet auto-debit (JazzCash or Easypaisa) is not generally available to merchants for subscriptions; dLocal's Pakistan coverage lists wallet-recurring methods, but that is an enterprise aggregator.
- **Phase 4 should therefore add a "manual renewal" path.** Each month is a one-off payment (Safepay one-off checkout, or JazzCash/Easypaisa through an aggregator), with reminder emails before expiry. The billing model already supports this: entitlement is a paid period, however it was paid.
- **Items to confirm with Safepay during merchant onboarding** (marked `VERIFY` in `safepay.ts`):
  - how our reference is attached at checkout and echoed back in webhooks;
  - the cancel-subscription endpoint;
  - the amount units in subscription webhook payloads.

### How a payment becomes access

1. `POST /api/payments/checkout`. Requires a verified email. Creates a **pending** subscription row; its id is the reference sent to the provider. Redirects to Safepay.
2. The user returns to `/subscription?checkout=returned`. The page shows "confirming payment…" and **grants nothing**.
3. Safepay sends `POST /api/webhooks/safepay`, which runs these steps:
   - Read the raw body and verify the HMAC with a constant-time comparison. Return 401 on failure.
   - Normalise the event and strip card and PII fields before storage.
   - Run `billing.decide()`, a pure state machine:
     - an amount or currency mismatch, or a subscription-id mismatch, means **reject**;
     - a renewal extends from the current period end;
     - a failed renewal sets `past_due` but keeps the paid period.
   - Call `apply_billing_event()`, a SQL RPC that runs as one transaction: it inserts the event (unique on provider and event id), updates the subscription under an optimistic lock, writes the payment ledger row and writes the audit row. **Replays are no-ops.**
4. Entitlement = `status ∈ {active, past_due, canceled}` **and** `current_period_end > now()` **and** the account is not suspended.
   - Cancelling keeps access to the period end.
   - Expiry is exact even if the daily cron is late.

Adding a provider means implementing `PaymentProvider` and registering it. The billing logic and the schema don't change.

## 5. Database design

Full DDL: `supabase/migrations/0001_init.sql`, `0002_billing_rpc.sql`. Supabase's `auth.users` is the **users** table (email, bcrypt hash, verification state); credentials are never copied into `public`.

| Table | Purpose / key points |
|---|---|
| `user_profiles` | 1:1 with auth.users (auto-created by trigger). Name, phone (+92 format), language, `status` (active/suspended), disclaimer acceptance and version. Users can update only name, phone and language (column grants). |
| `admin_users` | (user, role): `super_admin`, `content_admin`, `legal_reviewer` (must record credentials), `support`. |
| `subscription_plans` | Monthly plan, `price_minor` = 120000 paisa, provider plan ids. |
| `subscriptions` | One user → many over time; **at most one live** (partial unique index). Status, period start/end, `cancel_at_period_end`, provider ids. No user write privileges. |
| `payment_transactions` | Ledger. Unique (provider, provider_reference). `succeeded` requires `verified_at` (CHECK). |
| `payment_webhook_events` | Every verified event, with an idempotency key, sanitised payload and processing error. |
| `document_categories` | Self-referencing `parent_id` for subcategories. EN/UR names, Lucide icon name. |
| `legal_documents` | A catalogue entry; `publication_status` (coming_soon / awaiting_review / published / unpublished) is **derived from template state** by trigger; admins can force unpublished. Full-text search column. |
| `document_variants` | e.g. Special / General / Irrevocable POA; residential vs commercial rent. |
| `document_templates` | One per (variant, **jurisdiction**). Points at the live `published_version_id`. |
| `template_versions` | Versioned content: sections, formalities, languages, legal basis (entered by the reviewer, never pre-filled), `is_placeholder`, status workflow `draft → under_review → approved → published → archived`. |
| `template_fields` | Field key, section, type (text, textarea, select, radio, checkbox, date, **cnic**, **phone**, email, number, currency), EN/UR labels, validation JSON, `showWhen` / `requiredWhen` conditions, repeat group, `is_sensitive`. |
| `template_clauses` | Ordered clauses: kind (title, preamble, recital, clause, signature_block, witness_block, note), numbered, `includeWhen` condition, `repeatOver`. |
| `template_translations` | Clause body per language with `{{placeholders}}`. EN and UR are maintained side by side; there is no machine translation. |
| `legal_review_records` | Reviewer, credentials, languages reviewed, decision, notes, date. |
| `generated_documents` | Owner, **exact template_version_id**, language, title, **encrypted form data**, storage paths, soft delete. |
| `saved_drafts` | Owner, version, encrypted form data, current step. |
| `audit_logs` | Append-only (trigger blocks UPDATE/DELETE). Metadata never contains CNICs or form data. |
| `system_settings` | Key/value JSON, super-admin only. |

**Database-enforced rules** (all covered by `supabase/tests`):
- Generation requires an active paid period **and** a published template (trigger).
- Placeholder versions can never be approved.
- Approval requires a legal reviewer's approval record that **covers every language** the version offers.
- Approved, published and archived versions are **immutable**, including their fields, clauses and translations. A change means a new version.
- Publishing a version moves the template's live pointer, archives the previous version and recomputes the document's public status.
- Old generated documents keep pointing at their original version (`on delete restrict`).
- RLS:
  - users see only their own profile, subscriptions, payments, documents and drafts;
  - anonymous visitors see the catalogue but no template content;
  - one user cannot probe another's subscription status.

**Sensitive data.**
- Form answers are encrypted with AES-256-GCM in the application, bound to the owner's id as AAD, with key rotation support (`src/lib/crypto.ts`). Supabase's at-rest encryption is a second layer.
- CNICs are masked in logs by the redacting logger.
- CNICs never appear in URLs: documents are addressed by UUID.

## 6. Document engine

**Template definition** = sections + fields + clauses + formalities + languages, assembled from the template tables.

**Conditions.** A small JSON language:
- `{field, op: eq|neq|in|notIn|gt|gte|lt|lte|truthy|falsy, value}`, combined with `all`, `any` and `not`.
- Inside a repeating item, keys resolve against that item first.

**Validation** (`validators.ts`):
- CNIC is 13 digits, normalised to `12345-1234567-1` and masked for display.
- Pakistani mobile numbers are normalised to E.164 (+923…).
- Dates must be strict ISO, with optional not-future / not-past rules.
- Option values must exist; length, range and pattern rules apply.
- Repeating sections have min/max counts (e.g. at least 2 witnesses).
- Validation can run per step (multi-step form) or for the whole form.
- **Hidden fields are dropped**, so a stale answer from a previous choice never reaches the document.

**Assembly** (`assemble.ts`) is deterministic:
- Clauses are included by condition; repeating clauses render once per item; numbering is contiguous.
- Placeholders support `|date`, `|amount`, `|upper` and optional `?`. Option values print their localised label.
- A missing required value **throws** instead of printing a blank.
- In Urdu, left-to-right values (CNIC, English names, addresses) are wrapped in bidi embedding marks. Without this, "35202-1234567-1" displays as "1-1234567-35202", which was caught in testing and fixed.
- Placeholder templates are watermarked.

**Rendering:**
- `renderHtml` drives the screen preview, print view and PDF source.
- `renderDocx` produces editable Word, with RTL paragraphs and runs for Urdu, page numbers and optional embedded fonts.
- `renderPdf` uses Chromium, with page numbers in the running footer.

**Admin tooling:** `lintTemplate()` catches unknown placeholders, dangling condition references, missing translations and bad repeat targets before a version can be submitted for review.

**Fonts.** Production uses **Noto Nastaliq Urdu** (SIL Open Font License; embedding permitted) and Noto Serif for Latin text. The TTFs go in `public/fonts/`, and the engine inlines them into the PDF HTML and can embed the Urdu font in the DOCX. (They could not be downloaded in this build environment; tests fall back to DejaVu Sans, a Naskh-style face, to prove shaping, RTL and text extraction.)

## 7. Legal content governance

- The 85-document catalogue is seeded as **names only**. Every entry shows "Coming soon" until a template is authored, reviewed and published.
- No statutes, case law or clauses are pre-populated. `legal_basis` is entered by the legal reviewer.
- The two Power of Attorney samples in `engine/samples/` exist only to exercise the engine. They are flagged `is_placeholder` (the database refuses to approve them) and watermarked "SAMPLE — NOT LEGALLY REVIEWED".
- Jurisdiction is part of the template key. The form offers only jurisdictions that have a published template.
- Formality warnings come from each version's `formalities` (stamp paper, notarisation, attestation, registration, witnesses, court filing, lawyer review).
- The platform never claims that a document is enforceable, registered or notarised.
- Per-template workflow:
  1. A content admin drafts EN and UR.
  2. Lint passes.
  3. The version is submitted.
  4. A legal reviewer records a review covering both languages.
  5. The version is approved.
  6. It is published.

  Each step is audited automatically.

## 7a. Drafting templates and optional lawyer review (Nov 2026 decision)

**Two publication routes** (`template_versions.review_basis`):
- `platform`: the original route (§7). A legal reviewer approves, then the template is published.
- `user_lawyer`: a super admin publishes the template as a drafting aid. It goes through `admin_publish_for_user_review` in the builder, or through the trusted `seed_publish_template` loader for the drafted library.
  - No legal review record is created.
  - Every generated document carries a footer stating it has not been reviewed by a lawyer on the platform's behalf.
  - The form and document pages tell users to have their own lawyer check it.
  - Content admins cannot use this route; the database enforces it.

**Review choice after generation.** Each document page offers two options:
1. **Review it myself.** The user reads the preview, then prints or downloads the PDF/Word file.
2. **Send for legal review.** The user enters the lawyer's name and email, then:
   - The server creates a 14-day link from a 32-byte random token. The database stores only its SHA-256 hash.
   - Resend emails the lawyer the link with the PDF attached. The email's reply-to address is the user's.
   - The lawyer opens `/lawyer-review/[token]` with no account. They see the draft, download the PDF/Word file, and choose **Approve** or **Needs changes**. Changes require comments.
   - Each request accepts one decision (unique constraint). The user can withdraw a pending request.
   - The user is notified in the app (`user_notifications`, with an unread badge in the sidebar) and by email.

Legal review never blocks printing.

**New tables:** `document_review_links`, `document_lawyer_reviews` and `user_notifications`.
- All writes go through the server.
- Owners have read-only RLS; for notifications, they can only change `read_at`.
- Review pages send `Referrer-Policy: no-referrer` and `noindex`, and are rate-limited per IP.

## 8. Security checklist

| Requirement | Implementation |
|---|---|
| Password hashing | Supabase Auth (bcrypt). Strength rule: ≥10 characters, with a letter and a number. |
| Email verification | Supabase confirm-email. Checkout refuses unverified users. |
| RBAC | `admin_users` roles; `requireAdmin()` returns 404 to non-admins; RLS role helpers. |
| Server-side authorisation | All decisions are made on the server, then enforced again by RLS and triggers. |
| SQL injection | Parameterised PostgREST/RPC calls only; search input is escaped for `ilike`. |
| XSS | React escaping; document HTML is escaped (tested); CSP and security headers in `next.config.ts`. |
| CSRF | Server Actions (Next origin checks); route handlers check `Origin`. |
| Rate limiting | Login, registration, reset and checkout (Upstash Redis in production). |
| Webhook verification | HMAC-SHA512, constant-time comparison, raw body, idempotent. |
| Secrets | Validated at startup with `env.ts`; only `NEXT_PUBLIC_*` reaches the browser. |
| Logging | Structured logs that redact CNIC, phone and email patterns and sensitive keys (tested). |
| Storage | Private bucket; short-lived signed URLs issued only to the owner (Phase 3). |
| Backups | Supabase daily backups + PITR (Pro plan). |
| Data deletion | Soft delete on documents, file purge job, account deletion by support (Phase 3/5). |

## 9. Roadmap

| Phase | Scope | Status |
|---|---|---|
| **1 Foundation** | Schema + RLS, auth, profiles, subscription model, public site, portal shell, catalogue seed | **Built** |
| **2 Document engine UI** | Variant + province picker, multi-step wizard (all field types, conditional fields, repeating sections, progress, per-step validation, autosaved drafts, EN/UR form labels), review screen, live EN/UR preview | **Built**; clicked through in Chromium |
| **3 Generation** | Server generation (entitlement → assemble → DOCX + PDF → private Storage), downloads, print view, other-language version, duplicate to draft, delete, draft continue/delete | **Built**; renderers tested, storage path not yet run against Supabase |
| **4 Payments** | Safepay sandbox end-to-end, cancel/resume, reminders, manual-renewal fallback | **Deferred.** Adapter, webhook and billing logic exist and are tested. Until then a super admin grants **complimentary access** (audited, no fake payments) |
| **5 Administration** | Users (search, suspend/reactivate, grant/revoke access), catalogue CRUD (categories, documents, variations), template builder (sections, fields, options, conditions, clauses EN/UR side by side, checks, sample-answer preview), legal review workspace, publish/archive, analytics, audit log, settings | **Built**; builder clicked through in Chromium |
| **6 Testing & deployment** | `npm run build` on a real machine, end-to-end against a Supabase project, native Urdu review, security review, deploy | Next |

## 10. Future AI (not in v1)

The design leaves room for AI later. If AI is added:
- It works only on form data and explanations.
- Suggestions are shown as diffs that the user must accept.
- It never edits approved clause text or cites legislation.
- PII is redacted before anything is sent to an external model.
- AI-originated text is labelled.

## 11. Decisions that need the owner

0. **First real templates.** Nothing is live until a reviewer approves templates authored in the builder.
1. **Brand name and domain.** "QanoonDraft" is a placeholder.
2. **Safepay merchant account.** Sandbox keys are needed to finish Phase 4, and the `VERIFY` items in §4 need answers.
3. **Wallet payers.** Whether to offer a manual monthly JazzCash/Easypaisa option at launch (recommended for reach) or card-only.
4. **Legal reviewers.** Who reviews, how credentials are recorded, and which documents and provinces to launch with. A focused first set is recommended, for example Special/General POA, General Affidavit and Residential Rent Agreement for Punjab, ICT and Sindh.
5. **Hosting.** Vercel + Supabase + a small container for Gotenberg (recommended), or a single VPS. Data residency: Supabase has no Pakistan region; Singapore or Mumbai is closest. Confirm this is acceptable under your data-protection obligations.
