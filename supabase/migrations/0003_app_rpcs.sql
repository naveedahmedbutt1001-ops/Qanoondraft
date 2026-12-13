-- =====================================================================
-- 0003_app_rpcs.sql — functions used by the form engine, the template
-- builder, the legal review workflow and the admin portal.
-- Every admin function checks the caller's role itself (security definer),
-- writes an audit row, and relies on 0001's triggers for workflow rules.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Template definition as one JSON document (what the engine consumes).
-- SECURITY INVOKER: RLS decides whether the caller may see this version.
-- ---------------------------------------------------------------------
-- Review records are admin-only; users see just the approving reviewer's
-- name and date for versions they can already read.
create or replace function public.version_review_summary(p_version uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('reviewedAt', r.reviewed_at, 'reviewerName', r.reviewer_name)
  from public.legal_review_records r
  join public.template_versions v on v.id = r.version_id
  where r.version_id = p_version and r.decision = 'approved' and v.status in ('approved','published','archived')
  order by r.seq desc limit 1;
$$;

create or replace function public.get_template_definition(p_version uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'versionId', v.id,
    'versionNumber', v.version_number,
    'status', v.status,
    'templateId', t.id,
    'documentId', d.id,
    'documentSlug', d.slug,
    'documentName', jsonb_build_object('en', d.name_en, 'ur', d.name_ur),
    'variantName', jsonb_build_object('en', va.name_en, 'ur', va.name_ur),
    'jurisdiction', t.jurisdiction,
    'languages', to_jsonb(v.languages),
    'isPlaceholder', v.is_placeholder,
    'legalBasis', v.legal_basis,
    'formalities', v.formalities,
    'sections', v.sections,
    'legalReview', public.version_review_summary(v.id),
    'fields', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'key', f.key, 'section', f.section_key, 'type', f.field_type,
        'label', jsonb_build_object('en', f.label_en, 'ur', f.label_ur),
        'help', case when f.help_en is not null then jsonb_build_object('en', f.help_en, 'ur', coalesce(f.help_ur, '')) end,
        'placeholder', f.placeholder,
        'required', f.required,
        'options', f.options,
        'validation', f.validation,
        'showWhen', f.condition->'show',
        'requiredWhen', f.condition->'required',
        'sensitive', f.is_sensitive)) order by f.sort_order, f.key)
      from public.template_fields f where f.version_id = v.id), '[]'::jsonb),
    'clauses', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'key', c.key, 'kind', c.kind, 'numbered', c.numbered,
        'includeWhen', c.condition, 'repeatOver', c.repeat_over,
        'body', coalesce((select jsonb_object_agg(tr.language, tr.body)
                          from public.template_translations tr where tr.clause_id = c.id), '{}'::jsonb)))
        order by c.sort_order, c.key)
      from public.template_clauses c where c.version_id = v.id), '[]'::jsonb)
  )
  from public.template_versions v
  join public.document_templates t on t.id = v.template_id
  join public.document_variants va on va.id = t.variant_id
  join public.legal_documents d on d.id = va.legal_document_id
  where v.id = p_version;
$$;

-- Published versions available for a document: what the variant/jurisdiction
-- picker offers. Only jurisdictions with a published template appear.
create or replace function public.published_options(p_document_slug text)
returns table (version_id uuid, variant_slug text, variant_en text, variant_ur text,
               variant_description text, jurisdiction public.jurisdiction, languages public.doc_language[])
language sql stable security invoker set search_path = public as $$
  select v.id, va.slug, va.name_en, va.name_ur, va.description_en, t.jurisdiction, v.languages
  from public.legal_documents d
  join public.document_variants va on va.legal_document_id = d.id and va.is_active
  join public.document_templates t on t.variant_id = va.id
  join public.template_versions v on v.id = t.published_version_id and v.status = 'published'
  where d.slug = p_document_slug and d.publication_status = 'published'
  order by va.sort_order, va.name_en, t.jurisdiction;
$$;

-- ---------------------------------------------------------------------
-- Template builder
-- ---------------------------------------------------------------------
create or replace function public.require_role(p_roles public.admin_role[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_admin_role(p_roles) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

create or replace function public.audit(p_action text, p_entity text, p_id text, p_meta jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_action, p_entity, p_id, coalesce(p_meta, '{}'::jsonb));
$$;

-- Ensure a template row exists for (variant, jurisdiction); returns its id.
create or replace function public.admin_ensure_template(p_variant uuid, p_jurisdiction public.jurisdiction)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
  insert into public.document_templates(variant_id, jurisdiction) values (p_variant, p_jurisdiction)
  on conflict (variant_id, jurisdiction) do nothing;
  select id into v_id from public.document_templates where variant_id = p_variant and jurisdiction = p_jurisdiction;
  return v_id;
end $$;

-- New draft version, optionally cloned from an existing version.
create or replace function public.admin_create_version(p_template uuid, p_clone_from uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_new uuid; v_num int; v_src public.template_versions;
begin
  perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
  select coalesce(max(version_number), 0) + 1 into v_num from public.template_versions where template_id = p_template;
  if p_clone_from is not null then
    select * into v_src from public.template_versions where id = p_clone_from;
    if v_src.template_id is distinct from p_template then raise exception 'CLONE_SOURCE_MISMATCH'; end if;
  end if;

  insert into public.template_versions(template_id, version_number, status, is_placeholder, sections, legal_basis,
                                       formalities, languages, created_by, change_notes)
  values (p_template, v_num, 'draft', coalesce(v_src.is_placeholder, false),
          coalesce(v_src.sections, '[]'::jsonb), v_src.legal_basis, coalesce(v_src.formalities, '{}'::jsonb),
          coalesce(v_src.languages, array['en','ur']::public.doc_language[]), auth.uid(),
          case when p_clone_from is not null then 'Cloned from v' || v_src.version_number end)
  returning id into v_new;

  if p_clone_from is not null then
    insert into public.template_fields(version_id, key, section_key, field_type, label_en, label_ur, help_en, help_ur,
      placeholder, required, options, validation, condition, repeat_group, is_sensitive, sort_order)
    select v_new, key, section_key, field_type, label_en, label_ur, help_en, help_ur,
      placeholder, required, options, validation, condition, repeat_group, is_sensitive, sort_order
    from public.template_fields where version_id = p_clone_from;

    insert into public.template_clauses(version_id, key, kind, numbered, is_default, condition, repeat_over, sort_order)
    select v_new, key, kind, numbered, is_default, condition, repeat_over, sort_order
    from public.template_clauses where version_id = p_clone_from;

    insert into public.template_translations(clause_id, language, body, translator_note)
    select nc.id, tr.language, tr.body, tr.translator_note
    from public.template_clauses oc
    join public.template_translations tr on tr.clause_id = oc.id
    join public.template_clauses nc on nc.version_id = v_new and nc.key = oc.key
    where oc.version_id = p_clone_from;
  end if;
  return v_new;
end $$;

-- Replace a DRAFT version's content with a builder definition, atomically.
-- p_def follows the engine's TemplateDefinition shape (sections, fields, clauses, ...).
create or replace function public.admin_save_version(p_version uuid, p_def jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_status public.template_status; f jsonb; c jsonb; i int := 0; v_clause uuid; lang text;
begin
  perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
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
  delete from public.template_clauses where version_id = p_version;   -- translations cascade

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

  perform public.audit('template_version.saved', 'template_version', p_version::text,
    jsonb_build_object('fields', jsonb_array_length(coalesce(p_def->'fields','[]')), 'clauses', jsonb_array_length(coalesce(p_def->'clauses','[]'))));
end $$;

-- Workflow transitions other than approval (approval goes through admin_record_review).
create or replace function public.admin_transition_version(p_version uuid, p_to public.template_status)
returns void language plpgsql security definer set search_path = public as $$
declare v_from public.template_status;
begin
  select status into v_from from public.template_versions where id = p_version;
  if p_to = 'approved' then raise exception 'USE_RECORD_REVIEW'; end if;
  if p_to = 'draft' and v_from = 'under_review' then
    perform public.require_role(array['super_admin','content_admin','legal_reviewer']::public.admin_role[]);
  else
    perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
  end if;
  update public.template_versions set status = p_to where id = p_version;   -- trigger validates & audits
end $$;

-- Legal reviewer records a decision; an approval moves the version to 'approved'.
create or replace function public.admin_record_review(
  p_version uuid, p_decision public.review_decision, p_languages public.doc_language[], p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_creds text; v_name text; v_status public.template_status;
begin
  perform public.require_role(array['legal_reviewer']::public.admin_role[]);
  select status into v_status from public.template_versions where id = p_version for update;
  if v_status <> 'under_review' then raise exception 'NOT_UNDER_REVIEW'; end if;
  select credentials into v_creds from public.admin_users where user_id = auth.uid() and role = 'legal_reviewer';
  select full_name into v_name from public.user_profiles where id = auth.uid();
  insert into public.legal_review_records(version_id, reviewer_id, reviewer_name, reviewer_credentials,
                                          languages_reviewed, decision, notes)
  values (p_version, auth.uid(), v_name, v_creds, p_languages, p_decision, p_notes);
  if p_decision = 'approved' then
    update public.template_versions set status = 'approved' where id = p_version;
  else
    update public.template_versions set status = 'draft' where id = p_version;
  end if;
  perform public.audit('legal_review.' || p_decision::text, 'template_version', p_version::text,
                       jsonb_build_object('languages', p_languages));
end $$;

-- ---------------------------------------------------------------------
-- User administration
-- ---------------------------------------------------------------------
create or replace function public.admin_set_user_status(p_user uuid, p_status public.account_status, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  if p_user = auth.uid() then raise exception 'CANNOT_CHANGE_OWN_STATUS'; end if;
  update public.user_profiles set status = p_status where id = p_user;
  perform public.audit('user.' || p_status::text, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- Complimentary access (testers, launch partners, before payments go live).
-- Clearly separated from paid subscriptions: provider = 'complimentary',
-- no payment ledger row, always audited, super_admin only.
create or replace function public.admin_grant_access(p_user uuid, p_days int, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_sub public.subscriptions; v_plan uuid; v_id uuid;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_days not between 1 and 366 then raise exception 'DAYS_OUT_OF_RANGE'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  select * into v_sub from public.subscriptions
   where user_id = p_user and status in ('pending','active','past_due') for update;
  if v_sub.id is not null and v_sub.provider <> 'complimentary' and v_sub.status <> 'pending' then
    raise exception 'USER_HAS_PAID_SUBSCRIPTION';
  end if;
  if v_sub.id is not null and v_sub.status = 'pending' then
    delete from public.subscriptions where id = v_sub.id;   -- abandoned checkout
    v_sub := null;
  end if;

  if v_sub.id is not null then
    update public.subscriptions
       set current_period_end = greatest(current_period_end, now()) + make_interval(days => p_days)
     where id = v_sub.id returning id into v_id;
  else
    select id into v_plan from public.subscription_plans where code = 'monthly';
    insert into public.subscriptions(user_id, plan_id, provider, status, current_period_start, current_period_end)
    values (p_user, v_plan, 'complimentary', 'active', now(), now() + make_interval(days => p_days))
    returning id into v_id;
  end if;
  perform public.audit('subscription.complimentary_granted', 'subscription', v_id::text,
                       jsonb_build_object('user', p_user, 'days', p_days, 'reason', p_reason));
  return v_id;
end $$;

create or replace function public.admin_revoke_access(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  update public.subscriptions set status = 'expired', current_period_end = now()
   where user_id = p_user and provider = 'complimentary' and status = 'active';
  perform public.audit('subscription.complimentary_revoked', 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- User list with subscription summary (admin search).
create or replace function public.admin_list_users(p_query text, p_limit int default 50, p_offset int default 0)
returns table (id uuid, email text, full_name text, status public.account_status, created_at timestamptz,
               sub_status public.subscription_status, sub_provider text, period_end timestamptz, documents bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return query
  select u.id, u.email::text, p.full_name, p.status, p.created_at, s.status, s.provider, s.current_period_end,
         (select count(*) from public.generated_documents g where g.user_id = u.id and g.deleted_at is null)
  from auth.users u
  join public.user_profiles p on p.id = u.id
  left join lateral (select * from public.subscriptions s2 where s2.user_id = u.id
                     order by s2.created_at desc limit 1) s on true
  where p_query is null or p_query = ''
     or u.email ilike '%' || p_query || '%' or p.full_name ilike '%' || p_query || '%'
  order by p.created_at desc
  limit least(p_limit, 200) offset greatest(p_offset, 0);
end $$;

-- Usage analytics (aggregates only).
create or replace function public.admin_usage_stats(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public.require_role(array['super_admin','content_admin']::public.admin_role[]);
  select jsonb_build_object(
    'topDocuments', coalesce((select jsonb_agg(x) from (
        select d.name_en as name, count(*) as n from public.generated_documents g
        join public.legal_documents d on d.id = g.legal_document_id
        where g.created_at > now() - make_interval(days => p_days)
        group by d.name_en order by n desc limit 10) x), '[]'),
    'topCategories', coalesce((select jsonb_agg(x) from (
        select c.name_en as name, count(*) as n from public.generated_documents g
        join public.legal_documents d on d.id = g.legal_document_id
        join public.document_categories c on c.id = d.category_id
        where g.created_at > now() - make_interval(days => p_days)
        group by c.name_en order by n desc limit 8) x), '[]'),
    'byLanguage', coalesce((select jsonb_object_agg(language, n) from (
        select language, count(*) n from public.generated_documents
        where created_at > now() - make_interval(days => p_days) group by language) x), '{}'),
    'daily', coalesce((select jsonb_agg(x order by x.day) from (
        select date_trunc('day', created_at)::date as day, count(*) as n from public.generated_documents
        where created_at > now() - make_interval(days => p_days) group by 1) x), '[]'),
    'signups', (select count(*) from public.user_profiles where created_at > now() - make_interval(days => p_days))
  ) into v;
  return v;
end $$;

revoke execute on function
  public.admin_ensure_template(uuid, public.jurisdiction), public.admin_create_version(uuid, uuid),
  public.admin_save_version(uuid, jsonb), public.admin_transition_version(uuid, public.template_status),
  public.admin_record_review(uuid, public.review_decision, public.doc_language[], text),
  public.admin_set_user_status(uuid, public.account_status, text), public.admin_grant_access(uuid, int, text),
  public.admin_revoke_access(uuid, text), public.admin_list_users(text, int, int), public.admin_usage_stats(int),
  public.audit(text, text, text, jsonb)
from public, anon;
-- audit() is an internal helper: never callable from the API.
revoke execute on function public.audit(text, text, text, jsonb) from authenticated;

-- ---------------------------------------------------------------------
-- Private storage bucket for generated files (only when Supabase Storage
-- exists). No client policies: files are served by the server through
-- short-lived signed URLs after an ownership check.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('generated-documents', 'generated-documents', false)
    on conflict (id) do nothing;
  end if;
end $$;
