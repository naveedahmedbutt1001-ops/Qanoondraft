-- RLS and workflow tests. Run after supabase_stub.sql + migrations + grants.
-- Each check raises an exception on failure; success prints NOTICE lines.
\set ON_ERROR_STOP on
set client_min_messages = notice;

-- Fixture users
insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@example.test', '{"full_name":"Alice Test"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@example.test',   '{"full_name":"Bob Test"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'reviewer@example.test', '{"full_name":"Reviewer Test"}'),
  ('00000000-0000-0000-0000-0000000000d4', 'editor@example.test', '{"full_name":"Editor Test"}');
insert into public.admin_users(user_id, role, credentials) values
  ('00000000-0000-0000-0000-0000000000c3', 'legal_reviewer', 'TEST-ENROLMENT-0001'),
  ('00000000-0000-0000-0000-0000000000d4', 'content_admin', null);

-- Catalogue fixture (sample, placeholder template)
insert into public.document_categories(id, slug, name_en, name_ur) values
  ('10000000-0000-0000-0000-000000000001', 'power-of-attorney', 'Power of Attorney', 'مختار نامہ');
insert into public.legal_documents(id, category_id, slug, name_en, name_ur) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'special-poa', 'Special Power of Attorney', 'خصوصی مختار نامہ');
insert into public.document_variants(id, legal_document_id, slug, name_en, name_ur) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'standard', 'Standard', 'معیاری');
insert into public.document_templates(id, variant_id, jurisdiction) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'punjab');
insert into public.template_versions(id, template_id, version_number, is_placeholder, languages) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 1, true,  array['en','ur']::public.doc_language[]),
  ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 2, false, array['en','ur']::public.doc_language[]);

do $$ begin
  assert (select count(*) from public.user_profiles) = 4, 'profiles auto-created';
  raise notice 'PASS profiles auto-created on signup';
end $$;

-- ---------- Workflow: placeholder cannot be approved ----------
do $$ begin
  update public.template_versions set status='under_review' where id='50000000-0000-0000-0000-000000000001';
  begin
    update public.template_versions set status='approved' where id='50000000-0000-0000-0000-000000000001';
    raise exception 'FAIL placeholder approved';
  exception when others then
    if sqlerrm not like 'PLACEHOLDER_CANNOT_BE_APPROVED%' then raise; end if;
  end;
  raise notice 'PASS placeholder versions cannot be approved';
end $$;

-- ---------- Workflow: approval needs legal review ----------
do $$ begin
  update public.template_versions set status='under_review' where id='50000000-0000-0000-0000-000000000002';
  assert (select publication_status from public.legal_documents where id='20000000-0000-0000-0000-000000000001') = 'awaiting_review',
    'document shows awaiting review';
  begin
    update public.template_versions set status='approved' where id='50000000-0000-0000-0000-000000000002';
    raise exception 'FAIL approved without review';
  exception when others then
    if sqlerrm not like 'LEGAL_REVIEW_REQUIRED%' then raise; end if;
  end;
  -- Review covering only English is insufficient for an EN+UR version
  insert into public.legal_review_records(version_id, reviewer_id, reviewer_name, reviewer_credentials, languages_reviewed, decision)
  values ('50000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c3','Reviewer Test','TEST-ENROLMENT-0001', array['en']::public.doc_language[], 'approved');
  begin
    update public.template_versions set status='approved' where id='50000000-0000-0000-0000-000000000002';
    raise exception 'FAIL approved with partial language review';
  exception when others then
    if sqlerrm not like 'LEGAL_REVIEW_REQUIRED%' then raise; end if;
  end;
  insert into public.legal_review_records(version_id, reviewer_id, reviewer_name, reviewer_credentials, languages_reviewed, decision)
  values ('50000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c3','Reviewer Test','TEST-ENROLMENT-0001', array['en','ur']::public.doc_language[], 'approved');
  update public.template_versions set status='approved' where id='50000000-0000-0000-0000-000000000002';
  raise notice 'PASS approval requires legal review covering all languages';

  -- Locked once approved
  begin
    update public.template_versions set legal_basis='edited' where id='50000000-0000-0000-0000-000000000002';
    raise exception 'FAIL approved version edited';
  exception when others then
    if sqlerrm not like 'TEMPLATE_VERSION_LOCKED%' then raise; end if;
  end;
  begin
    insert into public.template_fields(version_id, key, section_key, field_type, label_en, label_ur)
    values ('50000000-0000-0000-0000-000000000002','sneaky','s1','text','x','x');
    raise exception 'FAIL field added to approved version';
  exception when others then
    if sqlerrm not like 'TEMPLATE_VERSION_LOCKED%' then raise; end if;
  end;
  raise notice 'PASS approved versions are immutable (incl. fields)';

  update public.template_versions set status='published' where id='50000000-0000-0000-0000-000000000002';
  assert (select published_version_id from public.document_templates where id='40000000-0000-0000-0000-000000000001')
         = '50000000-0000-0000-0000-000000000002', 'published pointer set';
  assert (select publication_status from public.legal_documents where id='20000000-0000-0000-0000-000000000001') = 'published',
    'document published';
  assert (select count(*) from public.audit_logs where entity_type='template_version') >= 5, 'workflow audited';
  raise notice 'PASS publish updates live pointer, document status and audit log';
end $$;

-- ---------- Subscriptions: only service role writes ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  begin
    insert into public.subscriptions(user_id, plan_id, provider, status, current_period_start, current_period_end)
    select auth.uid(), id, 'fake', 'active', now(), now() + interval '30 days' from public.subscription_plans limit 1;
    raise exception 'FAIL user self-activated subscription';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS users cannot create/activate their own subscription';
end $$;
reset role;

-- Alice gets a verified, paid period (as the webhook handler would do)
insert into public.subscriptions(user_id, plan_id, provider, provider_subscription_id, status, current_period_start, current_period_end)
select '00000000-0000-0000-0000-0000000000a1', id, 'safepay', 'sub_test_1', 'active', now() - interval '1 day', now() + interval '29 days'
from public.subscription_plans limit 1;

-- ---------- Generation entitlement trigger ----------
do $$ begin
  insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
  values ('00000000-0000-0000-0000-0000000000a1','50000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','en','Alice SPA','cipher');
  begin
    insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-0000000000b2','50000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','en','Bob SPA','cipher');
    raise exception 'FAIL unsubscribed user generated';
  exception when others then
    if sqlerrm not like 'NO_ACTIVE_SUBSCRIPTION%' then raise; end if;
  end;
  begin
    insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-0000000000a1','50000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','en','Draft tpl','cipher');
    raise exception 'FAIL generated from unpublished template';
  exception when others then
    if sqlerrm not like 'TEMPLATE_NOT_PUBLISHED%' then raise; end if;
  end;
  raise notice 'PASS generation requires active subscription and published template';
end $$;

-- ---------- Expiry: canceled keeps access until period end; expired loses it ----------
do $$ begin
  update public.subscriptions set status='canceled', cancel_at_period_end=true, canceled_at=now()
   where user_id='00000000-0000-0000-0000-0000000000a1';
  assert public.has_active_subscription('00000000-0000-0000-0000-0000000000a1'), 'canceled user keeps paid period';
  update public.subscriptions set current_period_start = now() - interval '31 days', current_period_end = now() - interval '1 minute'
   where user_id='00000000-0000-0000-0000-0000000000a1';
  assert not public.has_active_subscription('00000000-0000-0000-0000-0000000000a1'), 'lapsed period loses access';
  assert public.expire_lapsed_subscriptions() = 1, 'expiry job marks expired';
  raise notice 'PASS cancel keeps access to period end; lapsed access ends even before expiry job';
end $$;

-- ---------- Cross-user isolation ----------
insert into public.saved_drafts(user_id, template_version_id, legal_document_id, title, form_data_ciphertext)
values ('00000000-0000-0000-0000-0000000000a1','50000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','Alice draft','cipher');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ declare n int; begin
  select count(*) into n from public.generated_documents; assert n = 0, 'bob sees no alice docs';
  select count(*) into n from public.saved_drafts;        assert n = 0, 'bob sees no alice drafts';
  select count(*) into n from public.user_profiles;       assert n = 1, 'bob sees only own profile';
  select count(*) into n from public.subscriptions;       assert n = 0, 'bob sees no alice subscription';
  update public.saved_drafts set title='hacked';
  get diagnostics n = row_count; assert n = 0, 'bob cannot update alice draft';
  begin
    insert into public.saved_drafts(user_id, template_version_id, legal_document_id, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-0000000000a1','50000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','forged','x');
    raise exception 'FAIL bob wrote draft as alice';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.user_profiles set status='active' where id = auth.uid();
    raise exception 'FAIL user changed own status';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS users cannot read or write other users'' data or their own account status';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ declare n int; begin
  select count(*) into n from public.generated_documents; assert n = 1, 'alice sees her doc';
  select count(*) into n from public.saved_drafts;        assert n = 1, 'alice sees her draft';
  -- expired user can still view history
  raise notice 'PASS owner (even expired) still sees own documents and drafts';
end $$;

-- Anonymous visitors can browse the catalogue, not template content
set role anon;
set request.jwt.claim.sub = '';
do $$ declare n int; begin
  select count(*) into n from public.legal_documents; assert n = 1, 'anon sees catalogue';
  select count(*) into n from public.template_versions; assert n = 0, 'anon sees no template content';
  raise notice 'PASS anonymous users see catalogue only';
end $$;
reset role;

do $$ begin
  begin
    delete from public.audit_logs;
    raise exception 'FAIL audit log deleted';
  exception when others then
    if sqlerrm not like 'audit_logs is append-only%' then raise; end if;
  end;
  raise notice 'PASS audit log is append-only';
end $$;
