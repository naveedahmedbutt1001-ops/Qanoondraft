-- Drafting-aid publication (review_basis = 'user_lawyer') and lawyer review links.
-- Runs after app_rpcs_test.sql; :def is a TemplateDefinition JSON.
\set ON_ERROR_STOP on
set client_min_messages = notice;

-- Trusted loader (SQL editor session) publishes a drafted template
do $$ declare r text; begin
  r := public.seed_publish_template('general-poa-test', 'standard', 'federal', '{}'::jsonb);
  raise exception 'FAIL unknown document accepted';
exception when others then
  if sqlerrm not like 'UNKNOWN_DOCUMENT%' then raise; end if;
  raise notice 'PASS loader rejects unknown documents';
end $$;

insert into public.legal_documents(category_id, slug, name_en, name_ur)
select id, 'general-poa-test', 'General POA (test)', 'عام مختار نامہ' from public.document_categories limit 1;

select public.seed_publish_template('general-poa-test', 'standard', 'federal',
  (:'def'::jsonb) || '{"changeNotes":"seed:test-v1","variantName":{"en":"Standard","ur":"معیاری"}}') as r1 \gset
select public.seed_publish_template('general-poa-test', 'standard', 'federal',
  (:'def'::jsonb) || '{"changeNotes":"seed:test-v1"}') as r2 \gset
select case when :'r1' = 'published v1' and :'r2' = 'unchanged' then 'ok' else (1/0)::text end as idempotent_check \gset
do $$ begin
  assert (select publication_status from public.legal_documents where slug = 'general-poa-test') = 'published';
  assert (select review_basis from public.template_versions v join public.document_templates t on t.published_version_id = v.id
          join public.document_variants va on va.id = t.variant_id join public.legal_documents d on d.id = va.legal_document_id
          where d.slug = 'general-poa-test') = 'user_lawyer', 'marked as user-lawyer review';
  assert not exists (select 1 from public.legal_review_records r join public.template_versions v on v.id = r.version_id
          where v.review_basis = 'user_lawyer'), 'no fabricated legal review records';
  raise notice 'PASS loader publishes drafting-aid templates idempotently, without fake review records';
end $$;

-- API users cannot use the loader; content admin cannot publish without review; super admin can
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ begin
  begin
    perform public.seed_publish_template('general-poa-test', 'standard', 'punjab', '{}'::jsonb);
    raise exception 'FAIL user used loader';
  exception when insufficient_privilege then null;
  end;
  assert (public.get_template_definition_v2((select version_id from public.published_options('general-poa-test') limit 1)))->>'reviewBasis' = 'user_lawyer',
    'definition exposes review basis';
  raise notice 'PASS API users cannot call the loader; definition exposes review basis';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d4';
select public.admin_create_version((select t.id from public.document_templates t join public.document_variants va on va.id = t.variant_id
  join public.legal_documents d on d.id = va.legal_document_id where d.slug = 'general-poa-test'), null) as v_new \gset
select public.admin_save_version(:'v_new', :'def'::jsonb);
do $$ begin
  begin
    perform public.admin_publish_for_user_review((select id from public.template_versions where status = 'draft' order by created_at desc limit 1));
    raise exception 'FAIL content admin published without review';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS content admins cannot publish without legal review';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';   -- super admin (from app_rpcs_test)
select public.admin_publish_for_user_review(:'v_new');
do $$ begin
  assert (select count(*) from public.template_versions v join public.document_templates t on t.id = v.template_id
          join public.document_variants va on va.id = t.variant_id join public.legal_documents d on d.id = va.legal_document_id
          where d.slug = 'general-poa-test' and v.status = 'archived') = 1, 'previous version archived';
  raise notice 'PASS super admin publishes for user-lawyer review; previous version archived';
end $$;
reset role;

-- Review links are owner-readable only, never writable via the API
insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
select '00000000-0000-0000-0000-0000000000b2', t.published_version_id, d.id, 'en', 'Bob GPA', 'cipher'
from public.legal_documents d join public.document_variants va on va.legal_document_id = d.id
join public.document_templates t on t.variant_id = va.id where d.slug = 'general-poa-test';
insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, expires_at)
select id, user_id, 'hash-1', 'Adv. Test', 'lawyer@example.test', now() + interval '14 days' from public.generated_documents where title = 'Bob GPA';
insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, enrolment, decision)
select l.id, l.document_id, 'Adv. Test', 'LHC-0000', 'approved' from public.document_review_links l;
insert into public.user_notifications(user_id, kind, title, link) values ('00000000-0000-0000-0000-0000000000b2', 'lawyer_review', 'Approved', '/my-documents');
do $$ begin
  begin
    insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision)
    select l.id, l.document_id, 'Adv. Test', 'approved' from public.document_review_links l;
    raise exception 'FAIL second decision on same request';
  exception when unique_violation then null;
  end;
  begin
    insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, expires_at)
    select id, user_id, 'hash-2', 'Adv. Test', 'lawyer@example.test', now() from public.generated_documents where title = 'Bob GPA';
    insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision, comments)
    select l.id, l.document_id, 'Adv. Test', 'changes_requested', '' from public.document_review_links l where token_hash = 'hash-2';
    raise exception 'FAIL changes without comments';
  exception when check_violation then null;
  end;
  raise notice 'PASS one decision per review request; requested changes must carry comments';
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ begin
  assert (select count(*) from public.document_review_links) = 1 and (select count(*) from public.document_lawyer_reviews) = 1, 'owner sees links and reviews';
  assert (select count(*) from public.user_notifications) = 1, 'owner sees notification';
  update public.user_notifications set read_at = now();
  begin
    update public.user_notifications set title = 'forged';
    raise exception 'FAIL notification title editable';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, enrolment, decision)
    select id, document_id, 'Fake Lawyer', 'X1', 'approved' from public.document_review_links;
    raise exception 'FAIL user forged a lawyer review';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS owners read their review links; nobody can forge a lawyer review through the API';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$ begin
  assert (select count(*) from public.document_review_links) = 0 and (select count(*) from public.document_lawyer_reviews) = 0
     and (select count(*) from public.user_notifications) = 0, 'others see nothing';
  raise notice 'PASS other users cannot see someone else''s review links or lawyer feedback';
end $$;
reset role;

-- 0008 lawyer editor: revisions need content; users cannot write the document's wording themselves.
do $$ begin
  insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, lawyer_phone, expires_at)
  select id, user_id, 'hash-ed', 'Adv. Editor', 'editor@example.test', '+92 300 1234567', now() + interval '1 day' from public.generated_documents where title = 'Bob GPA';
  begin
    insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, lawyer_phone, expires_at)
    select id, user_id, 'hash-badphone', 'Adv. X', 'x@example.test', 'call me', now() + interval '1 day' from public.generated_documents where title = 'Bob GPA';
    raise exception 'FAIL bad phone accepted';
  exception when check_violation then null; end;
  -- a revision request with only wording edits (no notes) is valid
  insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision, edits)
  select l.id, l.document_id, 'Adv. Editor', 'changes_requested', '[{"i":2,"before":"a","after":"b"}]'::jsonb
    from public.document_review_links l where l.token_hash = 'hash-ed';
  begin
    insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, expires_at)
    select id, user_id, 'hash-empty', 'Adv. E', 'e@example.test', now() + interval '1 day' from public.generated_documents where title = 'Bob GPA';
    insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision)
    select l.id, l.document_id, 'Adv. E', 'changes_requested' from public.document_review_links l where l.token_hash = 'hash-empty';
    raise exception 'FAIL empty revision request accepted';
  exception when check_violation then null; end;
  update public.generated_documents set content_blocks = '[{"kind":"clause","text":"x"}]'::jsonb, revision = 1 where title = 'Bob GPA';
  raise notice 'PASS revision requests need notes, comments or edits; phone format checked';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ begin
  assert (select revision from public.generated_documents where title = 'Bob GPA') = 1, 'owner sees the revision';
  assert (select lawyer_phone from public.document_review_links where token_hash = 'hash-ed') is not null, 'owner sees the lawyer phone';
  begin
    update public.generated_documents set content_blocks = '[]'::jsonb where title = 'Bob GPA';
    raise exception 'FAIL user rewrote the document wording directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.document_review_links set work = '{}'::jsonb;
    raise exception 'FAIL user edited the lawyer work';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS users read their revisions but cannot rewrite wording or the lawyer''s work';
end $$;
reset role;
