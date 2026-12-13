# Progress record

## Session 4 — 25 Nov 2026: templates for all 85 documents

**Built**
- **60 further bilingual templates**, so every catalogue document now has one (85/85):
  - *Powers of attorney:* irrevocable (coupled with interest), sale/purchase, court representation, overseas Pakistani (with consular attestation block).
  - *Affidavits:* financial support, ownership, heirship, unmarried status, no criminal record, undertaking.
  - *Family affidavits:* marriage, parental consent, declaration of heirs (all heirs listed).
  - *Property:* house lease, property sale agreement, possession (qabza nama), management, gift deed (hiba), exchange, rent increase notice, eviction notice, handover.
  - *Notices:* breach of contract, property dispute, contract termination, outstanding payments, defamation.
  - *Court (14):* adjournment, certified copies, restoration, exemption from appearance, summoning witnesses, production of documents, extension of time, transfer, stay order, interim relief, civil suit (plaint), recovery suit (incl. Order XXXVII), family court suit, bail (pre/post-arrest).
    - Each uses the standard court structure: heading, title, *Respectfully Sheweth*, numbered grounds, prayer, advocate signature, verification.
    - Each offers a choice of the commonly used provision (e.g. O.XVII R.1 CPC vs s.344 CrPC).
  - *Family:* MFLO s.7 talaq/tafweez notice, gift declaration (movables), multi-party family settlement, family undertaking.
  - *Family court:* custody (GWA s.25), guardianship (GWA ss.7/10), maintenance.
  - *Business:* multi-partner partnership deed, dissolution, MOU, service, independent contractor, employment, business sale.
  - *Authorisations:* collection of documents, declaration of ownership, consent letter, indemnity bond, general declaration.
- **Engine:**
  - centred bold "heading" block for court headings (migration `0005`; also available in the builder);
  - builder checks now catch duplicate clause and section keys;
  - optional repeating sections start empty.
- **Seed tag bumped to v2.** Re-running `seed_templates.sql` upgrades installs that loaded the first batch.

**Verified here**
- All 85 templates pass these checks, run for every option branch in EN and UR:
  - structural checks;
  - labels in both languages;
  - complete sample answers;
  - assembly with no leftover placeholders;
  - title and signature present;
  - DOCX render.
- All 85 load into a fresh database, idempotently, read back unchanged and assemble.
- PDFs inspected visually: bail application (EN/UR), declaration of heirs (UR), gift deed, partnership, civil suit.
- A court application wizard was clicked through to the review and preview.
- Totals: 114 tests, 32 database checks and the type-check all pass.

**Caution:** none of these templates has been reviewed by a lawyer. Court applications and suits especially depend on each court's practice, fees and limitation; their legal basis notes list what a lawyer should verify.


## Session 3 — 25 Nov 2026: drafted templates + optional lawyer review

**Decisions**
- Templates are drafted by Claude and published **without platform legal review**, clearly labelled as drafting templates.
- Legal review is **optional**, per document, by the user's own lawyer. It works by email link, with no sign-up for the lawyer.

**Built**
- **25 bilingual templates** (EN + UR), all published as drafting templates:
  - *Power of attorney:* General, Special, Property, Bank.
  - *Affidavits:* General, Single status, Residence, Lost documents, Name correction, No objection.
  - *Property:* Residential, Commercial and Shop rent agreements; Agreement to sell; Bayana agreement; Tenancy termination notice.
  - *Legal notices:* Recovery of money, Cheque dishonour, Non-payment of rent.
  - *Business:* NDA, Loan agreement (interest-free), Debt acknowledgment.
  - *Authorisations:* Authority letter, NOC, Undertaking.

  Each template:
  - lists its legal basis notes, for a lawyer to verify;
  - offers conditional options (e.g. power to sell, instalments, what happens if the seller backs out);
  - shows amounts in words using lakh/crore grouping;
  - includes the standard Pakistani affidavit verification wording.
- **Database** (`0004`):
  - drafting-template publication path, restricted to super admins;
  - idempotent library loader;
  - review link, lawyer decision and notification tables, with RLS.
- **Review flow:**
  - "Review it myself" vs "Send for legal review" on every document;
  - lawyer email with the PDF attached (Resend; logged in development);
  - lawyer page with Approve / Needs changes and comments;
  - in-app and email notifications, an unread badge, and request withdrawal.
- **Labelling:** drafting templates are marked on the form, the document page, and the footer of every generated file.
- **Fixes from Urdu PDF checks:** statute references keep left-to-right order; a hint explains that typed details appear as typed.

**Verified here**
| Check | Result |
|---|---|
| 25 templates: structural checks, labels in both languages, every option branch filled + assembled in EN and UR, DOCX render | 26/26 tests pass |
| Library loaded twice into a fresh DB (idempotent), read back unchanged, assembles | pass |
| DB: drafting-template publishing rules, review links, one decision per request, comments required, notification privacy | 32 database checks pass (all suites) |
| Engine, payments, review emails (content, escaping, providers) | all pass (54 tests total) |
| Review choice + lawyer decision form clicked through in Chromium | correct, no page errors |
| Urdu PDFs (rent agreement, affidavit, cheque notice) rendered in Nastaliq and inspected | good |

**Not run here:** a real Resend send, and the full flow against a live Supabase project (link creation, the lawyer's page, notifications). Test this on staging with `EMAIL_PROVIDER=log` first.

**Next batches of templates:** the remaining 60 catalogue documents, court applications last (they need court-specific formats).


## Session 2 — 24 Nov 2026: web app completed (payments deferred)

**Decision:** online payments are set up later. `PAYMENT_PROVIDER=none` (the default) switches checkout off. A super admin grants **complimentary access** per user (Admin → Users). It is audited, kept separate from paid subscriptions, and creates no payment records. The Safepay adapter, webhook and billing logic stay in the code and are tested, ready for Phase 4.

### Built this session
- **Database (`0003_app_rpcs.sql`).** Functions for:
  - loading a template definition and the published options for a document;
  - the builder: ensure template, create or clone a version, save a version atomically;
  - the workflow: transitions and recording a legal review;
  - admin: list users, suspend or reactivate, grant or revoke complimentary access, usage statistics;
  - the private storage bucket.
- **User flow.** Variant and province picker, then the form wizard, then review, then generation:
  - The wizard covers all field types, conditional fields, repeating sections, progress, per-step validation, autosaved drafts, and English/Urdu form labels.
  - The review screen shows formality warnings, the disclaimer acknowledgement before the first document, and a live EN/UR preview.
  - Generation offers EN, UR or both, rendered to DOCX and PDF and stored in private Storage.
- **History.**
  - Document page: preview, PDF/DOCX download, print view, create the other-language version, duplicate as a new draft, delete.
  - Drafts: continue or delete.
- **Admin.**
  - Users: search, detail, suspend or reactivate, grant or revoke access.
  - Catalogue: categories, documents and variations; a document can be withdrawn instantly.
  - Template builder:
    - settings, sections, fields, options, simple and advanced conditions, and clauses with EN and UR side by side;
    - a live checks panel and a list of available placeholders;
    - a sample-answer preview in both languages.
  - Legal review workspace: both texts rendered side by side, clauses and conditions, the field table, and the approve / request changes / reject actions.
  - Publish and archive; analytics; audit log; settings (announcement banner, draft retention, generation rate limit, support email).
- **Maintenance cron** (`/api/cron/maintenance`): expires lapsed access and deletes stale drafts.
- **Urdu font** (supplied by you) bundled. PDFs now render in Nastaliq and embed the font.
- **Fixes from visual checks:** CNICs no longer break across lines in Urdu output; on-screen previews have margins; review dates are formatted; builder sample CNICs are distinct.

### Verified here
| Check | Result |
|---|---|
| Database: RLS, workflow, billing, builder, review, admin functions (PostgreSQL 16) | 21 checks pass |
| Template saved through the builder RPC reloads identical and generates | pass |
| Engine + renderers + payments + encryption + log redaction | 24/24 pass |
| Whole app type-check (strict; Next/React/Supabase types stubbed) | clean |
| Wizard in Chromium (real React + Tailwind + Nastaliq): validation, CNIC auto-format, conditional fields, add/remove witness, review, Urdu preview, disclaimer gate, generate call, autosave, Urdu RTL labels, mobile | all behaved correctly, no page errors |
| Template builder in Chromium: field editor, Urdu options, preview, checks block submit on a bad placeholder | all behaved correctly |

### Still not run here
Package installation is blocked in this environment, so these have not been run:
- `next build`
- the real Supabase (Auth, Storage)
- Gotenberg

On your machine:
```
npm install && npm run typecheck && npm run build && npm test
supabase start && supabase db reset && npm run dev
```
Then run the "Publishing the first document" steps in the README end to end.

### Next
1. First real templates, authored in the builder and approved by your legal reviewer.
2. Deployment: Supabase, Vercel and Gotenberg (README).
3. Phase 4 when ready: Safepay sandbox, set `PAYMENT_PROVIDER=safepay`, and confirm the `VERIFY` items.
4. Phase 6: Playwright end-to-end tests against a staging Supabase, a native Urdu reader's review, and a security review.

## 2026-11-26 — admin users fixes
- Users list: super admins can **Grant / Extend complimentary access** directly in each row.
- User detail page no longer uses the service-role key; it reads through `admin_user_detail` (migration `0006`, role-checked, audited).
- Error boundaries (`(portal)/error.tsx`, `global-error.tsx`): a server error now shows its message instead of a blank screen.
- `supabaseAdmin()` throws a clear message when `SUPABASE_SERVICE_ROLE_KEY` is missing or set to the anon key (generation and downloads still need it).

## 2026-11-27 — Whop payments, admin panel redesign, Hostinger package
- **Whop:** adapter (`src/lib/payments/whop.ts`), Standard Webhooks verification, plan and amount checks, cancel at period end. Guide: `docs/WHOP.md`.
- **Admin panel:** grouped sidebar, a dashboard with quick actions and items needing attention, and new pages:
  - **Pricing & payments**, where price changes keep existing subscribers on their price;
  - **Announcement bar**, with a live preview, colours, a link and a schedule;
  - plain-language **Settings**;
  - **Upload a template**, which converts Word or text files with `{{placeholders}}` into a guided form; a sample file is included.
- **Prices** on the site now come from the database. Migration `0007`.
- **PDF engine down:** the document is still generated as a Word file, and "Download PDF" opens a print view.
- **Deploy:** Dockerfile + docker-compose (app, Gotenberg, Caddy HTTPS, daily job) for a Hostinger VPS; managed Node.js Web App instructions. Guide: `docs/DEPLOY-HOSTINGER.md`.
