-- Category plans + AI tables (0009). Runs on the database loaded with the full library.
\set ON_ERROR_STOP on
set client_min_messages = notice;

insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000aa01', 'admin@example.test', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-00000000bb02', 'prop@example.test',  '{"full_name":"Property Buyer"}'),
  ('00000000-0000-0000-0000-00000000cc03', 'none@example.test',  '{"full_name":"No Plan"}');
insert into public.admin_users(user_id, role) values ('00000000-0000-0000-0000-00000000aa01', 'super_admin');

-- Two categories that each have a published document
create temp table fx as
with pub as (
  select d.category_id, d.id as doc_id, t.published_version_id as version_id,
         row_number() over (partition by d.category_id order by d.slug) as rn
    from public.document_templates t join public.document_variants v on v.id = t.variant_id
    join public.legal_documents d on d.id = v.legal_document_id where t.published_version_id is not null)
select * from pub where rn = 1 order by category_id limit 2;
grant select on fx to authenticated, anon;

-- Admin creates a category plan
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ declare v_id uuid; v_cat uuid; begin
  select category_id into v_cat from fx order by category_id limit 1;
  v_id := public.admin_save_plan(null, 'Property', 'Property drafts only', 30000, 'categories', array[v_cat], '["Property drafts"]'::jsonb, true, '{"safepay":"plan_prop"}'::jsonb, 1, 3);
  assert (select count(*) from public.plan_categories where plan_id = v_id) = 1, 'category linked';
  begin perform public.admin_save_plan(null, 'Empty', null, 30000, 'categories', array[]::uuid[], '[]'::jsonb, true, null, 1, 3); raise exception 'should fail';
  exception when others then if sqlerrm not like '%CATEGORIES_REQUIRED%' then raise; end if; end;
  begin perform public.admin_save_plan((select id from public.subscription_plans where code = 'monthly'), 'Monthly', null, 120000, 'categories', array[v_cat], '[]'::jsonb, true, null, 0, 5); raise exception 'should fail';
  exception when others then if sqlerrm not like '%MAIN_PLAN_IS_ALL_ACCESS%' then raise; end if; end;
  assert jsonb_array_length(public.admin_list_plans()) = 2, 'two plans listed';
  raise notice 'PASS admin creates category plans; main plan stays all-access';
end $$;
reset role;

-- The buyer subscribes to the Property plan only
insert into public.subscriptions(user_id, plan_id, provider, status, current_period_start, current_period_end)
select '00000000-0000-0000-0000-00000000bb02', id, 'manual_test', 'active', now(), now() + interval '30 days'
  from public.subscription_plans where name = 'Property';

do $$ declare c1 uuid; c2 uuid; d1 uuid; d2 uuid; v1 uuid; v2 uuid; begin
  select category_id, doc_id, version_id into c1, d1, v1 from fx order by category_id limit 1;
  select category_id, doc_id, version_id into c2, d2, v2 from fx order by category_id offset 1 limit 1;
  assert public.has_category_access('00000000-0000-0000-0000-00000000bb02', c1), 'covered category';
  assert not public.has_category_access('00000000-0000-0000-0000-00000000bb02', c2), 'other category not covered';
  assert not public.has_category_access('00000000-0000-0000-0000-00000000cc03', c1), 'no plan, no access';
  insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
  values ('00000000-0000-0000-0000-00000000bb02', v1, d1, 'en', 'ok', 'x');
  begin
    insert into public.generated_documents(user_id, template_version_id, legal_document_id, language, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-00000000bb02', v2, d2, 'en', 'blocked', 'x');
    raise exception 'FAIL generated outside the plan';
  exception when others then if sqlerrm not like '%NO_ACTIVE_SUBSCRIPTION%' then raise; end if; end;
  raise notice 'PASS a category plan unlocks only its categories';

  -- several plans at once: buying the full plan as well is allowed
  insert into public.subscriptions(user_id, plan_id, provider, status)
  select '00000000-0000-0000-0000-00000000bb02', id, 'manual_test', 'pending' from public.subscription_plans where code = 'monthly';
  begin
    insert into public.subscriptions(user_id, plan_id, provider, status)
    select '00000000-0000-0000-0000-00000000bb02', id, 'manual_test', 'pending' from public.subscription_plans where name = 'Property';
    raise exception 'FAIL two live subscriptions to the same plan';
  exception when unique_violation then null; end;
  raise notice 'PASS one live subscription per plan, several plans per user';

  -- AI drafts: only where the category allows it
  begin
    insert into public.generated_documents(user_id, source, category_id, ai_blocks, content_blocks, language, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-00000000bb02', 'ai', c1, '[{"kind":"title","text":"X"}]', null, 'en', 'ai', 'x');
    raise exception 'FAIL AI draft where disabled';
  exception when others then if sqlerrm not like '%AI_DRAFTING_DISABLED%' then raise; end if; end;
  update public.document_categories set ai_user_drafting = true where id in (c1, c2);
  insert into public.generated_documents(user_id, source, category_id, ai_blocks, language, title, form_data_ciphertext)
  values ('00000000-0000-0000-0000-00000000bb02', 'ai', c1, '[{"kind":"title","text":"X"}]', 'en', 'ai ok', 'x');
  begin
    insert into public.generated_documents(user_id, source, category_id, ai_blocks, language, title, form_data_ciphertext)
    values ('00000000-0000-0000-0000-00000000bb02', 'ai', c2, '[{"kind":"title","text":"X"}]', 'en', 'ai blocked', 'x');
    raise exception 'FAIL AI draft outside the plan';
  exception when others then if sqlerrm not like '%NO_ACTIVE_SUBSCRIPTION%' then raise; end if; end;
  raise notice 'PASS AI drafts need the category switched on and a plan covering it';
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000bb02';
do $$ declare a jsonb; c1 uuid; begin
  select category_id into c1 from fx order by category_id limit 1;
  a := public.my_access();
  assert (a->>'all')::boolean = false and a->'categories' ? c1::text and (a->>'ai_limit')::int = 3, 'my_access: ' || a::text;
  assert public.my_category_access(c1), 'self check';
  begin perform public.admin_save_plan(null, 'Cheap', null, 100, 'all', null, '[]'::jsonb, true, null, 0, 0); raise exception 'should fail';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.ai_providers; raise exception 'FAIL ai_providers readable';
  exception when insufficient_privilege then null; end;
  begin insert into public.ai_generations(user_id, kind, status) values (auth.uid(), 'user_document', 'ok'); raise exception 'FAIL user logged own AI use';
  exception when insufficient_privilege then null; end;
  assert public.my_ai_usage() = 0;
  raise notice 'PASS my_access lists covered categories and AI limit; keys and usage log are server-only';
end $$;
reset role;
set role anon;
do $$ begin
  assert exists (select 1 from jsonb_array_elements(public.public_site_settings()->'plans') p where p->>'name' = 'Property'
                   and jsonb_array_length(p->'categories') = 1), 'public plan list';
  raise notice 'PASS visitors see the plan list with categories';
end $$;
reset role;
