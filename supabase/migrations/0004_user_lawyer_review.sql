-- =====================================================================
-- 0004_user_lawyer_review.sql
--
-- Business decision (Nov 2026): templates may be published as drafting aids
-- WITHOUT review by a platform lawyer, provided that
--   * they are clearly marked as such (review_basis = 'user_lawyer'),
--   * every generated document says it must be reviewed by the user's own
--     lawyer, and
--   * users can send each document to their own lawyer for review.
-- Platform-reviewed publishing (review_basis = 'platform') is unchanged.
-- =====================================================================

create type public.review_basis as enum ('platform', 'user_lawyer');
alter table public.template_versions add column review_basis public.review_basis not null default 'platform';

-- "Trusted backend": SQL editor / migrations / service jobs, not an API user.
create or replace function public.is_trusted_backend() returns boolean
language sql stable as $$
  select auth.uid() is null and session_user not in ('anon', 'authenticated', 'authenticator');
$$;

-- Replaces 0001's guard: adds the user_lawyer approval path and freezes review_basis.
create or replace function public.guard_template_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  if tg_op = 'UPDATE' then
    if old.status in ('approved','published','archived') and (
         new.sections is distinct from old.sections or
         new.legal_basis is distinct from old.legal_basis or
         new.formalities is distinct from old.formalities or
         new.languages is distinct from old.languages or
         new.is_placeholder is distinct from old.is_placeholder or
         new.review_basis is distinct from old.review_basis or
         new.template_id is distinct from old.template_id or
         new.version_number is distinct from old.version_number) then
      raise exception 'TEMPLATE_VERSION_LOCKED: create a new version instead';
    end if;

    if new.status is distinct from old.status then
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
        if new.review_basis = 'user_lawyer' then
          -- Drafting-aid publication: only a super admin or the trusted backend.
          if not (public.has_admin_role(array['super_admin']::public.admin_role[]) or public.is_trusted_backend()) then
            raise exception 'SUPER_ADMIN_REQUIRED';
          end if;
          new.approved_at := now();
          new.approved_by := auth.uid();
        else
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
      end if;

      if new.status = 'published' then new.published_at := now(); end if;
      if new.status = 'archived'  then new.archived_at  := now(); end if;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Split the builder's save into an internal function (no role check) so
-- the trusted seed loader can reuse exactly the same code path.
-- ---------------------------------------------------------------------
create or replace function public._save_version_content(p_version uuid, p_def jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_status public.template_status; f jsonb; c jsonb; i int := 0; v_clause uuid; lang text;
begin
  select status into v_status from public.template_versions where id = p_version for update;
  if v_status is null then raise exception 'NOT_FOUND'; end if;
  if v_status <> 'draft' then raise exception 'TEMPLATE_VERSION_LOCKED: only drafts can be edited'; end if;

  update public.template_versions set
    sections     = coalesce(p_def->'sections', '[]'::jsonb),
    formalities  = coalesce(p_def->'formalities', '{}'::jsonb),
    languages    = coalesce((select array_agg(x::public.doc_language) from jsonb_array_elements_text(p_def->'languages') x),
                            array['en']::public.doc_language[]),
    legal_basis  = p_def->>'legalBasis',
    is_placeholder = coalesce((p_def->>'isPlaceholder')::boolean, false),
    change_notes = coalesce(p_def->>'changeNotes', change_notes)
  where id = p_version;

  delete from public.template_fields where version_id = p_version;
  delete from public.template_clauses where version_id = p_version;

  for f in select * from jsonb_array_elements(coalesce(p_def->'fields', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.template_fields(version_id, key, section_key, field_type, label_en, label_ur, help_en, help_ur,
      placeholder, required, options, validation, condition, repeat_group, is_sensitive, sort_order)
    values (p_version, f->>'key', f->>'section', f->>'type', f->'label'->>'en', coalesce(f->'label'->>'ur', ''),
      f->'help'->>'en', f->'help'->>'ur', f->>'placeholder', coalesce((f->>'required')::boolean, false),
      f->'options', coalesce(f->'validation', '{}'::jsonb),
      nullif(jsonb_strip_nulls(jsonb_build_object('show', f->'showWhen', 'required', f->'requiredWhen')), '{}'::jsonb),
      null, coalesce((f->>'sensitive')::boolean, false), i);
  end loop;

  i := 0;
  for c in select * from jsonb_array_elements(coalesce(p_def->'clauses', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.template_clauses(version_id, key, kind, numbered, condition, repeat_over, sort_order)
    values (p_version, c->>'key', coalesce(c->>'kind', 'clause')::public.clause_kind,
      coalesce((c->>'numbered')::boolean, (c->>'kind') = 'clause' or c->>'kind' is null),
      c->'includeWhen', c->>'repeatOver', i)
    returning id into v_clause;
    for lang in select jsonb_object_keys(coalesce(c->'body', '{}'::jsonb)) loop
      if lang in ('en','ur') and coalesce(c->'body'->>lang, '') <> '' then
        insert into public.template_translations(clause_id, language, body)
        values (v_clause, lang::public.doc_language, c->'body'->>lang);
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public._save_version_content(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_save_version(p_version uuid, p_def jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
  perform public._save_version_content(p_version, p_def);
  perform public.audit('template_version.saved', 'template_version', p_version::text,
    jsonb_build_object('fields', jsonb_array_length(coalesce(p_def->'fields','[]')), 'clauses', jsonb_array_length(coalesce(p_def->'clauses','[]'))));
end $$;

-- Super admin: publish a draft as a drafting aid (no platform legal review).
create or replace function public.admin_publish_for_user_review(p_version uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_status public.template_status;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  select status into v_status from public.template_versions where id = p_version for update;
  if v_status not in ('draft','under_review') then raise exception 'ONLY_DRAFTS_OR_UNDER_REVIEW'; end if;
  update public.template_versions set review_basis = 'user_lawyer' where id = p_version;
  if v_status = 'draft' then update public.template_versions set status = 'under_review' where id = p_version; end if;
  update public.template_versions set status = 'approved' where id = p_version;
  update public.template_versions set status = 'published' where id = p_version;
  perform public.audit('template_version.published_for_user_lawyer_review', 'template_version', p_version::text, '{}');
end $$;
revoke execute on function public.admin_publish_for_user_review(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- Trusted loader for the drafted template library (SQL editor / CI only).
-- Idempotent: a template whose live version already carries the same
-- changeNotes tag is skipped.
-- ---------------------------------------------------------------------
create or replace function public.seed_publish_template(
  p_doc_slug text, p_variant_slug text, p_jurisdiction public.jurisdiction, p_def jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_doc uuid; v_variant uuid; v_tpl uuid; v_ver uuid; v_num int; v_live text;
begin
  if not public.is_trusted_backend() then raise exception 'TRUSTED_BACKEND_ONLY' using errcode = '42501'; end if;
  select id into v_doc from public.legal_documents where slug = p_doc_slug;
  if v_doc is null then raise exception 'UNKNOWN_DOCUMENT %', p_doc_slug; end if;

  insert into public.document_variants(legal_document_id, slug, name_en, name_ur, description_en, description_ur)
  values (v_doc, p_variant_slug, coalesce(p_def->'variantName'->>'en', 'Standard'), coalesce(p_def->'variantName'->>'ur', 'معیاری'),
          p_def->>'variantDescriptionEn', p_def->>'variantDescriptionUr')
  on conflict (legal_document_id, slug) do update
    set name_en = excluded.name_en, name_ur = excluded.name_ur,
        description_en = coalesce(excluded.description_en, document_variants.description_en),
        description_ur = coalesce(excluded.description_ur, document_variants.description_ur)
  returning id into v_variant;

  if p_def ? 'documentDescriptionEn' then
    update public.legal_documents set description_en = p_def->>'documentDescriptionEn',
      description_ur = coalesce(p_def->>'documentDescriptionUr', description_ur) where id = v_doc;
  end if;

  insert into public.document_templates(variant_id, jurisdiction) values (v_variant, p_jurisdiction)
  on conflict (variant_id, jurisdiction) do nothing;
  select id into v_tpl from public.document_templates where variant_id = v_variant and jurisdiction = p_jurisdiction;

  select v.change_notes into v_live from public.document_templates t join public.template_versions v on v.id = t.published_version_id where t.id = v_tpl;
  if v_live is not distinct from (p_def->>'changeNotes') then return 'unchanged'; end if;

  select coalesce(max(version_number), 0) + 1 into v_num from public.template_versions where template_id = v_tpl;
  insert into public.template_versions(template_id, version_number, status, is_placeholder, review_basis)
  values (v_tpl, v_num, 'draft', false, 'user_lawyer') returning id into v_ver;
  perform public._save_version_content(v_ver, p_def);
  update public.template_versions set status = 'under_review' where id = v_ver;
  update public.template_versions set status = 'approved' where id = v_ver;
  update public.template_versions set status = 'published' where id = v_ver;
  return 'published v' || v_num;
end $$;
revoke execute on function public.seed_publish_template(text, text, public.jurisdiction, jsonb) from public, anon, authenticated;

-- Expose the basis to the engine.
create or replace function public.get_template_definition_v2(p_version uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select public.get_template_definition(p_version)
         || jsonb_build_object('reviewBasis', (select review_basis from public.template_versions where id = p_version));
$$;

-- ---------------------------------------------------------------------
-- Optional legal review by the user's own lawyer.
-- The user enters the lawyer's name and email; the server emails the lawyer
-- a secure, expiring link (no account needed). The lawyer approves or asks
-- for changes with comments; the user is notified in the app and by email.
-- All writes happen on the server (service role) after checks.
-- ---------------------------------------------------------------------
create type public.lawyer_decision as enum ('approved', 'changes_requested');

create table public.document_review_links (
  id             uuid primary key default gen_random_uuid(),
  document_id    uuid not null references public.generated_documents(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  token_hash     text not null unique,          -- sha256 of the secret token; the token itself is never stored
  lawyer_name    text not null check (char_length(lawyer_name) between 2 and 120),
  lawyer_email   citext not null check (lawyer_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message        text check (char_length(message) <= 1000),
  email_sent_at  timestamptz,
  email_error    text,
  expires_at     timestamptz not null,
  revoked_at     timestamptz,
  first_viewed_at timestamptz,
  view_count     integer not null default 0,
  decided_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index review_links_doc_idx on public.document_review_links(document_id, created_at desc);
create index review_links_user_idx on public.document_review_links(user_id, created_at desc);

create table public.document_lawyer_reviews (
  id            uuid primary key default gen_random_uuid(),
  link_id       uuid not null unique references public.document_review_links(id) on delete cascade,  -- one decision per request
  document_id   uuid not null references public.generated_documents(id) on delete cascade,
  lawyer_name   text not null check (char_length(lawyer_name) between 2 and 120),
  enrolment     text check (char_length(enrolment) <= 120),
  decision      public.lawyer_decision not null,
  comments      text check (char_length(comments) <= 5000),
  created_at    timestamptz not null default now(),
  constraint changes_need_comments check (decision = 'approved' or char_length(coalesce(comments, '')) >= 5)
);
create index lawyer_reviews_doc_idx on public.document_lawyer_reviews(document_id, created_at desc);

-- In-app notifications
create table public.user_notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,
  title       text not null check (char_length(title) <= 200),
  body        text check (char_length(body) <= 2000),
  link        text check (link ~ '^/'),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.user_notifications(user_id, created_at desc);

alter table public.document_review_links   enable row level security;
alter table public.document_lawyer_reviews enable row level security;
alter table public.user_notifications      enable row level security;
create policy rl_owner_read on public.document_review_links for select using (user_id = auth.uid());
create policy lr_owner_read on public.document_lawyer_reviews for select using (
  exists (select 1 from public.generated_documents g where g.id = document_id and g.user_id = auth.uid()));
create policy notif_owner_read on public.user_notifications for select using (user_id = auth.uid());
create policy notif_owner_mark on public.user_notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete, truncate on public.document_review_links, public.document_lawyer_reviews, public.user_notifications from anon, authenticated;
grant update (read_at) on public.user_notifications to authenticated;
revoke all on public.document_review_links, public.document_lawyer_reviews, public.user_notifications from anon;
