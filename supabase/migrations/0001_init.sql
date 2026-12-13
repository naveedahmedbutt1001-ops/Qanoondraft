-- =====================================================================
-- 0001_init.sql — Core schema for the Pakistan legal document platform
-- Target: Supabase (PostgreSQL 15+). auth.users is managed by Supabase.
--
-- Security model in one paragraph:
--   * Every user-owned row is protected by RLS keyed on auth.uid().
--   * Users can NEVER write subscriptions or payment_transactions; only the
--     service role (server-side webhook handler) can. A browser cannot
--     activate a subscription.
--   * generated_documents can only be inserted when the owner has a paid,
--     unexpired subscription period (enforced by trigger, not just the app).
--   * Template versions become immutable once approved, and cannot be
--     approved without a recorded legal review by a legal_reviewer.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type public.account_status      as enum ('active', 'suspended');
create type public.admin_role          as enum ('super_admin', 'content_admin', 'legal_reviewer', 'support');
create type public.subscription_status as enum ('pending', 'active', 'past_due', 'canceled', 'expired');
create type public.payment_status      as enum ('pending', 'succeeded', 'failed', 'refunded');
create type public.publication_status  as enum ('coming_soon', 'awaiting_review', 'published', 'unpublished');
create type public.template_status     as enum ('draft', 'under_review', 'approved', 'published', 'archived');
create type public.review_decision     as enum ('approved', 'changes_requested', 'rejected');
create type public.doc_language        as enum ('en', 'ur');
create type public.jurisdiction        as enum (
  'federal', 'punjab', 'sindh', 'kpk', 'balochistan', 'ict', 'ajk', 'gb'
);
create type public.clause_kind as enum (
  'title', 'preamble', 'recital', 'clause', 'signature_block', 'witness_block', 'note'
);

-- ---------------------------------------------------------------------
-- Utility: updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();   -- distinct within a transaction (optimistic locking)
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Users & roles
-- (Supabase's auth.users is the "users" table: it stores email, the
--  bcrypt password hash and email-verification state. We never duplicate
--  credentials in public schema.)
-- ---------------------------------------------------------------------
create table public.user_profiles (
  id                       uuid primary key references auth.users(id) on delete cascade,
  full_name                text not null check (char_length(full_name) between 2 and 120),
  phone                    text check (phone is null or phone ~ '^\+92[0-9]{10}$'),
  preferred_language       public.doc_language not null default 'en',
  status                   public.account_status not null default 'active',
  disclaimer_accepted_at   timestamptz,
  disclaimer_version       text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create trigger trg_profiles_touch before update on public.user_profiles
  for each row execute function public.touch_updated_at();

create table public.admin_users (
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.admin_role not null,
  -- legal reviewers must record their professional credentials
  credentials  text,
  granted_by   uuid references auth.users(id),
  granted_at   timestamptz not null default now(),
  primary key (user_id, role),
  constraint reviewer_needs_credentials
    check (role <> 'legal_reviewer' or (credentials is not null and char_length(credentials) > 3))
);

create or replace function public.has_admin_role(p_roles public.admin_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.role = any(p_roles)
  );
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;

-- Auto-create a profile when a user signs up (name comes from signup metadata)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, full_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), 'New user'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Subscriptions & payments (written ONLY by the service role)
-- ---------------------------------------------------------------------
create table public.subscription_plans (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name            text not null,
  price_minor     integer not null check (price_minor > 0),   -- paisa
  currency        char(3) not null default 'PKR',
  interval_months integer not null default 1 check (interval_months between 1 and 12),
  features        jsonb not null default '[]'::jsonb,
  is_active       boolean not null default true,
  -- provider-side plan identifiers, e.g. {"safepay": "plan_..."}
  provider_plan_ids jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create table public.subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid not null references auth.users(id) on delete cascade,
  plan_id                   uuid not null references public.subscription_plans(id),
  provider                  text not null,
  provider_subscription_id  text,
  provider_customer_id      text,
  status                    public.subscription_status not null default 'pending',
  current_period_start      timestamptz,
  current_period_end        timestamptz,
  cancel_at_period_end      boolean not null default false,
  canceled_at               timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint period_order check (current_period_end is null or current_period_end > current_period_start),
  constraint active_has_period check (status not in ('active','past_due') or current_period_end is not null)
);
create unique index subscriptions_provider_ref_uq
  on public.subscriptions(provider, provider_subscription_id) where provider_subscription_id is not null;
create index subscriptions_user_idx on public.subscriptions(user_id, current_period_end desc);
-- At most one live (pending/active/past_due) subscription per user
create unique index subscriptions_one_live_per_user
  on public.subscriptions(user_id) where status in ('pending','active','past_due');
create trigger trg_subs_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

create table public.payment_transactions (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  subscription_id       uuid references public.subscriptions(id) on delete set null,
  provider              text not null,
  provider_reference    text not null,               -- provider's tracker / order id
  amount_minor          integer not null check (amount_minor >= 0),
  currency              char(3) not null default 'PKR',
  status                public.payment_status not null default 'pending',
  failure_reason        text,
  period_start          timestamptz,
  period_end            timestamptz,
  verified_at           timestamptz,                  -- set only after server-side verification
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (provider, provider_reference),
  constraint succeeded_is_verified check (status <> 'succeeded' or verified_at is not null)
);
create index payments_user_idx on public.payment_transactions(user_id, created_at desc);
create index payments_status_idx on public.payment_transactions(status, created_at desc);
create trigger trg_pay_touch before update on public.payment_transactions
  for each row execute function public.touch_updated_at();

-- Raw inbound webhooks, for idempotency and forensic replay.
-- Payload is stored after the handler strips card/PII fields.
create table public.payment_webhook_events (
  id               uuid primary key default gen_random_uuid(),
  provider         text not null,
  event_id         text not null,
  event_type       text not null,
  signature_valid  boolean not null,
  payload          jsonb not null,
  received_at      timestamptz not null default now(),
  processed_at     timestamptz,
  error            text,
  unique (provider, event_id)
);

-- Entitlement: a paid, unexpired period. Computed from dates, so access ends
-- on time even if the expiry job is late, and canceled-but-paid users keep
-- access until their period ends.
create or replace function public.has_active_subscription(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.status in ('active', 'past_due', 'canceled')
      and s.current_period_end > now()
  )
  and exists (
    select 1 from public.user_profiles p where p.id = p_user and p.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------
-- Document catalogue
-- ---------------------------------------------------------------------
create table public.document_categories (
  id           uuid primary key default gen_random_uuid(),
  parent_id    uuid references public.document_categories(id) on delete restrict,
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en      text not null,
  name_ur      text not null,
  description_en text,
  description_ur text,
  icon         text not null default 'file-text',     -- lucide icon name
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger trg_cat_touch before update on public.document_categories
  for each row execute function public.touch_updated_at();

create table public.legal_documents (
  id                  uuid primary key default gen_random_uuid(),
  category_id         uuid not null references public.document_categories(id) on delete restrict,
  slug                text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en             text not null,
  name_ur             text not null,
  description_en      text,
  description_ur      text,
  icon                text not null default 'file-text',
  -- Derived from template state by refresh_document_publication(); admins
  -- can additionally force 'unpublished'.
  publication_status  public.publication_status not null default 'coming_soon',
  search_tsv          tsvector generated always as (
                        to_tsvector('simple', coalesce(name_en,'') || ' ' || coalesce(description_en,''))
                      ) stored,
  sort_order          integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index legal_documents_cat_idx on public.legal_documents(category_id, sort_order);
create index legal_documents_search_idx on public.legal_documents using gin(search_tsv);
create trigger trg_ld_touch before update on public.legal_documents
  for each row execute function public.touch_updated_at();

create table public.document_variants (
  id                 uuid primary key default gen_random_uuid(),
  legal_document_id  uuid not null references public.legal_documents(id) on delete cascade,
  slug               text not null check (slug ~ '^[a-z0-9-]+$'),
  name_en            text not null,
  name_ur            text not null,
  description_en     text,
  description_ur     text,
  sort_order         integer not null default 0,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (legal_document_id, slug)
);

-- One template per (variant, jurisdiction). Content lives in versions.
create table public.document_templates (
  id                    uuid primary key default gen_random_uuid(),
  variant_id            uuid not null references public.document_variants(id) on delete cascade,
  jurisdiction          public.jurisdiction not null,
  published_version_id  uuid,          -- FK added after template_versions exists
  created_at            timestamptz not null default now(),
  unique (variant_id, jurisdiction)
);

create table public.template_versions (
  id                 uuid primary key default gen_random_uuid(),
  template_id        uuid not null references public.document_templates(id) on delete restrict,
  version_number     integer not null check (version_number > 0),
  status             public.template_status not null default 'draft',
  -- TRUE for development samples. Placeholder versions can never be approved.
  is_placeholder     boolean not null default true,
  -- Section metadata, ordering and step titles for the multi-step form.
  sections           jsonb not null default '[]'::jsonb,
  -- Free-text legal basis, entered and verified by the legal reviewer.
  -- Nothing here is pre-populated by developers.
  legal_basis        text,
  -- Formalities to warn about: {"stamp_paper":true,"notarization":true,...}
  formalities        jsonb not null default '{}'::jsonb,
  languages          public.doc_language[] not null default array['en']::public.doc_language[],
  change_notes       text,
  created_by         uuid references auth.users(id),
  submitted_at       timestamptz,
  approved_by        uuid references auth.users(id),
  approved_at        timestamptz,
  published_at       timestamptz,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  unique (template_id, version_number)
);
alter table public.document_templates
  add constraint document_templates_published_fk
  foreign key (published_version_id) references public.template_versions(id) on delete restrict;
create index template_versions_status_idx on public.template_versions(status);

create table public.template_fields (
  id             uuid primary key default gen_random_uuid(),
  version_id     uuid not null references public.template_versions(id) on delete cascade,
  key            text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  section_key    text not null,
  -- text | textarea | select | radio | checkbox | date | cnic | phone | email | number | currency
  field_type     text not null,
  label_en       text not null,
  label_ur       text not null,
  help_en        text,
  help_ur        text,
  placeholder    text,
  required       boolean not null default false,
  options        jsonb,            -- [{value,label_en,label_ur}]
  validation     jsonb not null default '{}'::jsonb,  -- {minLength,maxLength,min,max,pattern,notFuture...}
  condition      jsonb,            -- show/require only when condition holds
  repeat_group   text,             -- fields sharing a repeat_group form a repeatable section
  is_sensitive   boolean not null default false,       -- masked in logs/UI lists
  sort_order     integer not null default 0,
  unique (version_id, key)
);
create index template_fields_version_idx on public.template_fields(version_id, sort_order);

create table public.template_clauses (
  id           uuid primary key default gen_random_uuid(),
  version_id   uuid not null references public.template_versions(id) on delete cascade,
  key          text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  kind         public.clause_kind not null default 'clause',
  numbered     boolean not null default true,
  is_default   boolean not null default true,
  condition    jsonb,               -- include only when condition holds
  repeat_over  text,                -- render once per item of a repeat_group
  sort_order   integer not null default 0,
  unique (version_id, key)
);
create index template_clauses_version_idx on public.template_clauses(version_id, sort_order);

create table public.template_translations (
  id             uuid primary key default gen_random_uuid(),
  clause_id      uuid not null references public.template_clauses(id) on delete cascade,
  language       public.doc_language not null,
  body           text not null,      -- with {{field_key}} placeholders
  translator_note text,
  unique (clause_id, language)
);

create table public.legal_review_records (
  id                 uuid primary key default gen_random_uuid(),
  seq                bigint generated always as identity unique,  -- total order of reviews
  version_id         uuid not null references public.template_versions(id) on delete restrict,
  reviewer_id        uuid not null references auth.users(id),
  reviewer_name      text not null,
  reviewer_credentials text not null,    -- e.g. bar enrolment, as recorded
  languages_reviewed public.doc_language[] not null,
  decision           public.review_decision not null,
  notes              text,
  reviewed_at        timestamptz not null default clock_timestamp()
);
create index legal_review_version_idx on public.legal_review_records(version_id, seq desc);

-- ---------------------------------------------------------------------
-- User content
-- form data is encrypted by the application (AES-256-GCM) before storage:
-- it contains CNICs, addresses and legal facts.
-- ---------------------------------------------------------------------
create table public.generated_documents (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  template_version_id  uuid not null references public.template_versions(id) on delete restrict,
  legal_document_id    uuid not null references public.legal_documents(id) on delete restrict,
  language             public.doc_language not null,
  title                text not null check (char_length(title) <= 200),
  form_data_ciphertext text not null,
  storage_path_pdf     text,
  storage_path_docx    text,
  created_at           timestamptz not null default now(),
  deleted_at           timestamptz
);
create index generated_docs_user_idx on public.generated_documents(user_id, created_at desc) where deleted_at is null;
create index generated_docs_version_idx on public.generated_documents(template_version_id);

create table public.saved_drafts (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  template_version_id  uuid not null references public.template_versions(id) on delete restrict,
  legal_document_id    uuid not null references public.legal_documents(id) on delete restrict,
  title                text not null check (char_length(title) <= 200),
  form_data_ciphertext text not null,
  current_step         integer not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index saved_drafts_user_idx on public.saved_drafts(user_id, updated_at desc);
create trigger trg_drafts_touch before update on public.saved_drafts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Audit log (append-only) and settings
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references auth.users(id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  metadata     jsonb not null default '{}'::jsonb,   -- never full CNICs or form data
  ip_hash      text,
  created_at   timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs(actor_id, created_at desc);

create or replace function public.block_audit_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
create trigger trg_audit_immutable before update or delete on public.audit_logs
  for each row execute function public.block_audit_mutation();

create table public.system_settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references auth.users(id),
  updated_at  timestamptz not null default now()
);

-- =====================================================================
-- Integrity triggers
-- =====================================================================

-- 1. Generation requires entitlement (defence in depth beyond app checks).
create or replace function public.enforce_generation_entitlement() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status public.template_status;
begin
  if not public.has_active_subscription(new.user_id) then
    raise exception 'NO_ACTIVE_SUBSCRIPTION' using errcode = 'P0001';
  end if;
  select status into v_status from public.template_versions where id = new.template_version_id;
  if v_status is distinct from 'published' then
    raise exception 'TEMPLATE_NOT_PUBLISHED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_generated_entitlement before insert on public.generated_documents
  for each row execute function public.enforce_generation_entitlement();

-- 2. Template workflow: legal status transitions and immutability.
create or replace function public.guard_template_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  if tg_op = 'UPDATE' then
    -- Content is frozen once a version leaves draft/under_review.
    if old.status in ('approved','published','archived') and (
         new.sections is distinct from old.sections or
         new.legal_basis is distinct from old.legal_basis or
         new.formalities is distinct from old.formalities or
         new.languages is distinct from old.languages or
         new.is_placeholder is distinct from old.is_placeholder or
         new.template_id is distinct from old.template_id or
         new.version_number is distinct from old.version_number) then
      raise exception 'TEMPLATE_VERSION_LOCKED: create a new version instead';
    end if;

    if new.status is distinct from old.status then
      -- allowed transitions
      if not (
        (old.status = 'draft'        and new.status in ('under_review','archived')) or
        (old.status = 'under_review' and new.status in ('draft','approved','archived')) or
        (old.status = 'approved'     and new.status in ('published','archived')) or
        (old.status = 'published'    and new.status = 'archived')
      ) then
        raise exception 'INVALID_STATUS_TRANSITION % -> %', old.status, new.status;
      end if;

      if new.status = 'under_review' then new.submitted_at := now(); end if;

      if new.status = 'approved' then
        if new.is_placeholder then
          raise exception 'PLACEHOLDER_CANNOT_BE_APPROVED';
        end if;
        -- latest review must be an approval by a legal reviewer, covering every language offered
        select (r.decision = 'approved' and new.languages <@ r.languages_reviewed
                and exists (select 1 from public.admin_users a
                            where a.user_id = r.reviewer_id and a.role = 'legal_reviewer'))
          into v_ok
          from public.legal_review_records r
         where r.version_id = new.id
         order by r.seq desc limit 1;
        if coalesce(v_ok, false) = false then
          raise exception 'LEGAL_REVIEW_REQUIRED';
        end if;
        new.approved_at := now();
        new.approved_by := (select r.reviewer_id from public.legal_review_records r
                             where r.version_id = new.id order by r.seq desc limit 1);
      end if;

      if new.status = 'published' then new.published_at := now(); end if;
      if new.status = 'archived'  then new.archived_at  := now(); end if;
    end if;
  end if;
  return new;
end $$;
create trigger trg_guard_template_version before update on public.template_versions
  for each row execute function public.guard_template_version();

-- After publish: make it the template's live version, archive the previous one,
-- and refresh the document's public status.
create or replace function public.after_template_version_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_doc uuid; v_prev uuid;
begin
  if new.status is distinct from old.status then
    if new.status = 'published' then
      select published_version_id into v_prev from public.document_templates where id = new.template_id;
      update public.document_templates set published_version_id = new.id where id = new.template_id;
      if v_prev is not null and v_prev <> new.id then
        update public.template_versions set status = 'archived' where id = v_prev and status = 'published';
      end if;
    elsif new.status = 'archived' and old.status = 'published' then
      update public.document_templates set published_version_id = null
        where id = new.template_id and published_version_id = new.id;
    end if;

    select v.legal_document_id into v_doc
      from public.document_templates t join public.document_variants v on v.id = t.variant_id
     where t.id = new.template_id;
    perform public.refresh_document_publication(v_doc);
  end if;
  return null;
end $$;
create trigger trg_after_template_version_status after update on public.template_versions
  for each row execute function public.after_template_version_status();

create or replace function public.refresh_document_publication(p_doc uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_published boolean; v_reviewing boolean; v_current public.publication_status;
begin
  select publication_status into v_current from public.legal_documents where id = p_doc;
  if v_current = 'unpublished' then return; end if;  -- admin override wins

  select exists (
    select 1 from public.document_templates t
      join public.document_variants v on v.id = t.variant_id
     where v.legal_document_id = p_doc and t.published_version_id is not null
  ) into v_published;
  select exists (
    select 1 from public.template_versions tv
      join public.document_templates t on t.id = tv.template_id
      join public.document_variants v on v.id = t.variant_id
     where v.legal_document_id = p_doc and tv.status in ('under_review','approved')
  ) into v_reviewing;

  update public.legal_documents
     set publication_status = case when v_published then 'published'
                                   when v_reviewing then 'awaiting_review'
                                   else 'coming_soon' end::public.publication_status
   where id = p_doc;
end $$;

-- 3. Fields, clauses and translations are frozen with their version.
create or replace function public.guard_version_children() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_version uuid; v_status public.template_status;
begin
  if tg_table_name = 'template_translations' then
    select c.version_id into v_version from public.template_clauses c
     where c.id = coalesce(new.clause_id, old.clause_id);
  else
    v_version := coalesce(new.version_id, old.version_id);
  end if;
  select status into v_status from public.template_versions where id = v_version;
  if v_status in ('approved','published','archived') then
    raise exception 'TEMPLATE_VERSION_LOCKED: create a new version instead';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_fields_locked before insert or update or delete on public.template_fields
  for each row execute function public.guard_version_children();
create trigger trg_clauses_locked before insert or update or delete on public.template_clauses
  for each row execute function public.guard_version_children();
create trigger trg_translations_locked before insert or update or delete on public.template_translations
  for each row execute function public.guard_version_children();

-- 4. Audit template workflow changes automatically.
create or replace function public.audit_template_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(),
          case when tg_op = 'INSERT' then 'template_version.created'
               else 'template_version.' || new.status::text end,
          'template_version', new.id::text,
          jsonb_build_object('template_id', new.template_id,
                             'version', new.version_number,
                             'from', case when tg_op = 'UPDATE' then old.status end,
                             'to', new.status));
  return null;
end $$;
create trigger trg_audit_template_version_ins after insert on public.template_versions
  for each row execute function public.audit_template_version();
create trigger trg_audit_template_version_upd after update of status on public.template_versions
  for each row when (old.status is distinct from new.status)
  execute function public.audit_template_version();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.user_profiles          enable row level security;
alter table public.admin_users            enable row level security;
alter table public.subscription_plans     enable row level security;
alter table public.subscriptions          enable row level security;
alter table public.payment_transactions   enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.document_categories    enable row level security;
alter table public.legal_documents        enable row level security;
alter table public.document_variants      enable row level security;
alter table public.document_templates     enable row level security;
alter table public.template_versions      enable row level security;
alter table public.template_fields        enable row level security;
alter table public.template_clauses       enable row level security;
alter table public.template_translations  enable row level security;
alter table public.legal_review_records   enable row level security;
alter table public.generated_documents    enable row level security;
alter table public.saved_drafts           enable row level security;
alter table public.audit_logs             enable row level security;
alter table public.system_settings        enable row level security;

-- Profiles: own row; users may edit only name/phone/language (status and
-- disclaimer fields are set server-side).
create policy profiles_select_own on public.user_profiles for select
  using (id = auth.uid() or public.has_admin_role(array['super_admin','support']::public.admin_role[]));
create policy profiles_update_own on public.user_profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.user_profiles from authenticated;
grant update (full_name, phone, preferred_language) on public.user_profiles to authenticated;

create policy admin_users_select on public.admin_users for select
  using (user_id = auth.uid() or public.has_admin_role(array['super_admin']::public.admin_role[]));

-- Plans: public read of active plans
create policy plans_read on public.subscription_plans for select using (is_active or public.is_admin());

-- Subscriptions & payments: read own; NO user write policies at all.
create policy subs_read_own on public.subscriptions for select
  using (user_id = auth.uid() or public.has_admin_role(array['super_admin','support']::public.admin_role[]));
create policy pay_read_own on public.payment_transactions for select
  using (user_id = auth.uid() or public.has_admin_role(array['super_admin','support']::public.admin_role[]));
create policy webhooks_admin_read on public.payment_webhook_events for select
  using (public.has_admin_role(array['super_admin']::public.admin_role[]));

-- Catalogue: anyone can browse active categories and listed documents
create policy cat_read on public.document_categories for select using (is_active or public.is_admin());
create policy cat_admin_write on public.document_categories for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy ld_read on public.legal_documents for select
  using (publication_status <> 'unpublished' or public.is_admin());
create policy ld_admin_write on public.legal_documents for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy var_read on public.document_variants for select using (is_active or public.is_admin());
create policy var_admin_write on public.document_variants for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy tpl_read on public.document_templates for select using (true);
create policy tpl_admin_write on public.document_templates for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

-- Template content: signed-in users see published versions (and versions
-- they own documents for, so history stays viewable); admins see all.
create or replace function public.user_used_version(p_version uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.generated_documents g
     where g.template_version_id = p_version and g.user_id = auth.uid());
$$;
create policy tv_read on public.template_versions for select using (
  public.is_admin()
  or (auth.uid() is not null and status = 'published')
  or public.user_used_version(id)
);
create policy tv_admin_insert on public.template_versions for insert
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));
create policy tv_admin_update on public.template_versions for update
  using (public.has_admin_role(array['super_admin','content_admin','legal_reviewer']::public.admin_role[]));

create policy tf_read on public.template_fields for select using (
  exists (select 1 from public.template_versions v where v.id = version_id)  -- inherits tv_read
);
create policy tf_admin_write on public.template_fields for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy tc_read on public.template_clauses for select using (
  exists (select 1 from public.template_versions v where v.id = version_id)
);
create policy tc_admin_write on public.template_clauses for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy tt_read on public.template_translations for select using (
  exists (select 1 from public.template_clauses c where c.id = clause_id)
);
create policy tt_admin_write on public.template_translations for all
  using (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin','content_admin']::public.admin_role[]));

create policy lrr_read on public.legal_review_records for select using (public.is_admin());
create policy lrr_insert on public.legal_review_records for insert
  with check (reviewer_id = auth.uid()
              and public.has_admin_role(array['legal_reviewer']::public.admin_role[]));

-- User documents: strictly own rows. Inserts happen through the server
-- (service role) after entitlement checks; the trigger re-checks anyway.
create policy gd_select_own on public.generated_documents for select
  using (user_id = auth.uid() and deleted_at is null);
create policy gd_softdelete_own on public.generated_documents for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.generated_documents from authenticated;
grant update (deleted_at, title) on public.generated_documents to authenticated;

create policy drafts_all_own on public.saved_drafts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_admin_read on public.audit_logs for select
  using (public.has_admin_role(array['super_admin']::public.admin_role[]));

create policy settings_admin on public.system_settings for all
  using (public.has_admin_role(array['super_admin']::public.admin_role[]))
  with check (public.has_admin_role(array['super_admin']::public.admin_role[]));

-- Belt and braces: billing, webhook and audit tables are never writable
-- through the public API roles, whatever the project's default grants.
revoke insert, update, delete, truncate on
  public.subscriptions, public.payment_transactions, public.payment_webhook_events,
  public.audit_logs, public.generated_documents, public.admin_users, public.subscription_plans
  from anon, authenticated;
grant update (deleted_at, title) on public.generated_documents to authenticated;
revoke all on public.user_profiles from anon;
revoke all on public.saved_drafts, public.generated_documents from anon;

-- =====================================================================
-- Scheduled maintenance (run daily via pg_cron or a Vercel cron route)
-- =====================================================================
create or replace function public.expire_lapsed_subscriptions() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.subscriptions
     set status = 'expired'
   where status in ('active','past_due','canceled')
     and current_period_end <= now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.expire_lapsed_subscriptions() from public, anon, authenticated;
-- Don't let one user probe another's subscription; expose a self-only wrapper.
revoke execute on function public.has_active_subscription(uuid) from public, anon, authenticated;
create or replace function public.my_subscription_active() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.has_active_subscription(auth.uid());
$$;

-- Seed: the single plan (PKR 1,200 = 120000 paisa)
insert into public.subscription_plans (code, name, price_minor, currency, interval_months, features)
values ('monthly', 'Monthly', 120000, 'PKR', 1,
  '["Full access to every published template","English and Urdu drafts","PDF and editable DOCX downloads","Saved drafts and document history"]'::jsonb);
