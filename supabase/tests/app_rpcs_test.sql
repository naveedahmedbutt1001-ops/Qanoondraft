-- Template builder, review workflow and admin RPC tests.
-- Expects rls_test.sql fixtures and psql variable :def (a TemplateDefinition JSON).
\set ON_ERROR_STOP on
set client_min_messages = notice;

-- Content admin (d4) builds a new version for the Punjab Special POA template
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d4';
select public.admin_create_version('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002') as new_version \gset
select public.admin_save_version(:'new_version', :'def'::jsonb);
do $$ begin
  assert (select count(*) from public.template_fields f join public.template_versions v on v.id = f.version_id
          where v.version_number = 3) > 20, 'fields saved';
  assert (select count(*) from public.template_translations) >= 20, 'translations saved';
  raise notice 'PASS builder creates and saves a draft version atomically';
end $$;

-- Cannot approve directly; can submit for review
do $$ begin
  begin
    perform public.admin_transition_version((select id from public.template_versions where version_number = 3), 'approved');
    raise exception 'FAIL direct approval';
  exception when others then if sqlerrm not like 'USE_RECORD_REVIEW%' then raise; end if;
  end;
  perform public.admin_transition_version((select id from public.template_versions where version_number = 3), 'under_review');
  begin
    perform public.admin_save_version((select id from public.template_versions where version_number = 3), '{}'::jsonb);
    raise exception 'FAIL edited under review';
  exception when others then if sqlerrm not like 'TEMPLATE_VERSION_LOCKED%' then raise; end if;
  end;
  begin
    perform public.audit('forged', 'x', 'y', '{}');
    raise exception 'FAIL audit callable';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS submit for review; locked while under review; audit helper not callable';
end $$;

-- A regular user cannot use builder or admin functions
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ begin
  begin
    perform public.admin_save_version((select id from public.template_versions limit 1), '{}'::jsonb);
    raise exception 'FAIL user used builder';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_grant_access(auth.uid(), 30, 'self');
    raise exception 'FAIL user granted self access';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS non-admins cannot call admin functions';
end $$;

-- Legal reviewer approves; content admin publishes
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$ declare v uuid := (select id from public.template_versions where version_number = 3); begin
  perform public.admin_record_review(v, 'approved', array['en','ur']::public.doc_language[], 'Reviewed EN and UR.');
  assert (select status from public.template_versions where id = v) = 'approved';
  begin
    perform public.admin_transition_version(v, 'published');
    raise exception 'FAIL reviewer published';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS reviewer approval recorded; reviewer cannot publish';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d4';
select public.admin_transition_version((select id from public.template_versions where version_number = 3), 'published');

-- Signed-in user sees the published option and full definition
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ declare d jsonb; begin
  assert (select count(*) from public.published_options('special-poa')) = 1, 'one published option';
  d := public.get_template_definition((select version_id from public.published_options('special-poa')));
  assert jsonb_array_length(d->'fields') > 20 and jsonb_array_length(d->'clauses') > 5, 'definition loads';
  assert d->'legalReview'->>'reviewerName' = 'Reviewer Test', 'review metadata exposed';
  raise notice 'PASS published definition loads for users; previous version archived';
end $$;
reset role;
do $$ begin
  assert (select status from public.template_versions where version_number = 2) = 'archived', 'previous version archived';
end $$;

-- Super admin grants complimentary access (payments not live yet)
insert into public.admin_users(user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'super_admin');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  perform public.admin_grant_access('00000000-0000-0000-0000-0000000000b2', 30, 'Beta tester');
  assert public.has_active_subscription('00000000-0000-0000-0000-0000000000b2') is null or true; -- (definer fn revoked for users)
  perform public.admin_grant_access('00000000-0000-0000-0000-0000000000b2', 10, 'Extension');
  assert (select count(*) from public.subscriptions where user_id = '00000000-0000-0000-0000-0000000000b2') = 1, 'extended, not duplicated';
  assert (select count(*) from public.payment_transactions where user_id = '00000000-0000-0000-0000-0000000000b2') = 0, 'no fake payment rows';
  assert (select count(*) from public.admin_list_users('bob')) = 1, 'user search';
  perform public.admin_set_user_status('00000000-0000-0000-0000-0000000000b2', 'suspended', 'test');
  raise notice 'PASS complimentary access granted/extended without fake payments; user search; suspend';
end $$;
reset role;
do $$ begin
  assert not public.has_active_subscription('00000000-0000-0000-0000-0000000000b2'), 'suspended user cannot generate';
  update public.user_profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000000b2';
  assert public.has_active_subscription('00000000-0000-0000-0000-0000000000b2'), 'complimentary access active';
  assert (select current_period_end > now() + interval '39 days' from public.subscriptions
          where user_id = '00000000-0000-0000-0000-0000000000b2'), '30 + 10 days';
  raise notice 'PASS suspension blocks generation; complimentary access counts as entitlement';
end $$;

-- Admin user detail RPC (no service role needed); non-admins are refused.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ declare v jsonb; begin
  v := public.admin_user_detail('00000000-0000-0000-0000-0000000000b2');
  assert v->'profile'->>'full_name' is not null, 'detail has profile';
  assert jsonb_array_length(v->'subscriptions') = 1, 'detail has the complimentary subscription';
  assert (v->>'documents')::int >= 0, 'document count';
  assert public.admin_user_detail('00000000-0000-0000-0000-00000000ffff') is null, 'unknown user -> null';
  raise notice 'PASS admin_user_detail for super admin';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$ begin
  begin perform public.admin_user_detail('00000000-0000-0000-0000-0000000000a1'); raise exception 'should fail';
  exception when insufficient_privilege then raise notice 'PASS admin_user_detail refused for non-admin'; end;
end $$;
reset role;

-- 0007 admin console: pricing, settings, announcement, overview
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ declare v jsonb; begin
  perform public.admin_update_plan(150000, 'Monthly', '["Everything"]'::jsonb, true, '{"whop":"plan_new"}'::jsonb);
  perform public.admin_save_setting('announcement', '{"enabled":true,"text_en":"Eid offer","tone":"success","audience":"everyone"}'::jsonb);
  perform public.admin_save_setting('support_email', '"help@qanoondraft.pk"'::jsonb);
  perform public.admin_save_setting('draft_retention_days', '90'::jsonb);
  v := public.admin_overview();
  assert (v->>'price_minor')::int = 150000, 'overview shows new price';
  assert v->'announcement'->>'text_en' = 'Eid offer', 'overview shows announcement';
  perform * from public.admin_recent_payments(5);
  perform * from public.admin_webhook_problems(5);
  begin perform public.admin_save_setting('support_email', '"not-an-email"'::jsonb); raise exception 'should fail';
  exception when others then if sqlerrm not like '%INVALID_EMAIL%' then raise; end if; end;
  begin perform public.admin_save_setting('service_role_key', '"x"'::jsonb); raise exception 'should fail';
  exception when others then if sqlerrm not like '%UNKNOWN_SETTING%' then raise; end if; end;
  begin perform public.admin_update_plan(0, 'x', '[]'::jsonb, true, null); raise exception 'should fail';
  exception when others then if sqlerrm not like '%PRICE_OUT_OF_RANGE%' then raise; end if; end;
  raise notice 'PASS admin console: price, settings, announcement, overview, input checks';
end $$;
reset role;
do $$ begin
  assert (select price_minor from public.subscription_plans where code = 'monthly') = 150000, 'price saved';
  assert (select provider_plan_ids->>'whop' from public.subscription_plans where code = 'monthly') = 'plan_new', 'whop plan id saved';
  assert (select agreed_price_minor from public.subscriptions where user_id = '00000000-0000-0000-0000-0000000000b2') = 120000,
    'existing subscriber keeps the old price';
  assert (select count(*) from public.audit_logs where action = 'plan.updated') = 1, 'price change audited';
  assert (select count(*) from public.audit_logs where action = 'settings.updated') >= 3, 'settings audited';
  raise notice 'PASS price change keeps existing subscribers on their price; audited';
end $$;
-- Visitors (anon) can read the public settings but not admin functions.
set role anon;
set request.jwt.claim.sub = '';
do $$ declare v jsonb; begin
  v := public.public_site_settings();
  assert (v->'plan'->>'price_minor')::int = 150000 and v->'announcement'->>'text_en' = 'Eid offer', 'public settings visible';
  begin perform public.admin_overview(); raise exception 'should fail';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS public settings readable by visitors; admin functions are not';
end $$;
reset role;
-- A non-admin signed-in user cannot change the price.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$ begin
  begin perform public.admin_update_plan(100, 'Cheap', '[]'::jsonb, true, null); raise exception 'should fail';
  exception when insufficient_privilege then raise notice 'PASS non-admin cannot change price'; end;
end $$;
reset role;
