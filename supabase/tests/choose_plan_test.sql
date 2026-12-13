-- "Pick your category" plans (0010). Runs after plans_ai_test.sql on the library database.
\set ON_ERROR_STOP on
set client_min_messages = notice;

insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000dd04', 'pick@example.test', '{"full_name":"Picker"}');

create temp table top as
  select id, row_number() over (order by sort_order, id) as rn from public.document_categories where parent_id is null and is_active;
grant select on top to authenticated, anon;

-- Admin creates "Any one category — PKR 300" (no ticks = any main category)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ declare v_id uuid; n int; begin
  v_id := public.admin_save_plan(null, 'Any one category', 'Pick the category you need', 30000, 'choose', array[]::uuid[], '[]'::jsonb, true, '{"safepay":"plan_pick"}'::jsonb, 2, 2, 1);
  select count(*) into n from public.plan_choice_categories(v_id);
  assert n = (select count(*) from top), 'every main category on offer: ' || n;
  begin perform public.admin_save_plan(null, 'Too many', null, 30000, 'choose', array[(select id from top where rn = 1)], '[]'::jsonb, true, null, 0, 0, 1); raise exception 'should fail';
  exception when others then if sqlerrm not like '%CHOOSE_NEEDS_MORE_CATEGORIES%' then raise; end if; end;
  raise notice 'PASS admin creates a pick-one plan offering every main category';
end $$;
reset role;

do $$ declare v_plan uuid; c1 uuid; c2 uuid; sub uuid; child uuid; begin
  select id into v_plan from public.subscription_plans where name = 'Any one category';
  select id into c1 from top where rn = 1;
  select id into c2 from top where rn = 2;

  -- a choice must be exactly one offered category
  begin insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
        values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', null); raise exception 'FAIL no choice accepted';
  exception when others then if sqlerrm not like '%CHOOSE_EXACTLY_1%' then raise; end if; end;
  begin insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
        values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', array[c1, c2]); raise exception 'FAIL two choices accepted';
  exception when others then if sqlerrm not like '%CHOOSE_EXACTLY_1%' then raise; end if; end;
  select id into child from public.document_categories where parent_id is not null limit 1;
  if child is not null then
    begin insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
          values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', array[child]); raise exception 'FAIL sub-category accepted';
    exception when others then if sqlerrm not like '%CATEGORY_NOT_OFFERED%' then raise; end if; end;
  end if;

  -- pending checkout can change its pick; once paid it is fixed
  insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
  values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', array[c2]) returning id into sub;
  update public.subscriptions set chosen_categories = array[c1] where id = sub;
  assert not public.has_category_access('00000000-0000-0000-0000-00000000dd04', c1), 'pending gives nothing';
  update public.subscriptions set status = 'active', current_period_start = now(), current_period_end = now() + interval '30 days' where id = sub;
  assert public.has_category_access('00000000-0000-0000-0000-00000000dd04', c1), 'picked category covered';
  assert not public.has_category_access('00000000-0000-0000-0000-00000000dd04', c2), 'other category not covered';
  if exists (select 1 from public.document_categories where parent_id = c1) then
    assert public.has_category_access('00000000-0000-0000-0000-00000000dd04', (select id from public.document_categories where parent_id = c1 limit 1)), 'sub-category covered';
  end if;
  begin update public.subscriptions set chosen_categories = array[c2] where id = sub; raise exception 'FAIL changed a paid choice';
  exception when others then if sqlerrm not like '%CHOICE_LOCKED%' then raise; end if; end;
  -- renewal updates are untouched by the choice check
  update public.subscriptions set current_period_end = current_period_end + interval '30 days' where id = sub;
  raise notice 'PASS the pick is validated, unlocks only that category, and is fixed once paid';

  -- the same plan again, for a different category: allowed; same category twice: not
  insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
  values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', array[c2]);
  begin insert into public.subscriptions(user_id, plan_id, provider, status, chosen_categories)
        values ('00000000-0000-0000-0000-00000000dd04', v_plan, 'safepay', 'pending', array[c1]); raise exception 'FAIL duplicate pick';
  exception when unique_violation then null; end;
  raise notice 'PASS the plan can be bought once per category';
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ declare v_plan uuid; begin
  select id into v_plan from public.subscription_plans where name = 'Any one category';
  begin perform public.admin_save_plan(v_plan, 'Any one category', null, 30000, 'categories', array[(select id from top where rn = 1)], '[]'::jsonb, true, null, 2, 2, 1); raise exception 'should fail';
  exception when others then if sqlerrm not like '%CHOOSE_PLAN_HAS_SUBSCRIBERS%' then raise; end if; end;
  perform public.admin_save_plan(v_plan, 'Any one category', null, 35000, 'choose', array[]::uuid[], '[]'::jsonb, true, null, 2, 2, 1);
  assert (select price_minor from public.subscription_plans where id = v_plan) = 35000;
  raise notice 'PASS price can change; the plan type is locked while people hold it';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000dd04';
do $$ declare a jsonb; c1 uuid; begin
  select id into c1 from top where rn = 1;
  a := public.my_access();
  assert a->'categories' ? c1::text, 'my_access categories: ' || a::text;
  assert (select p->'chosen'->0->>'id' from jsonb_array_elements(a->'plans') p where p->>'scope' = 'choose') = c1::text, 'my_access chosen';
  begin update public.subscriptions set chosen_categories = null; raise exception 'FAIL user edited own subscription';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS my_access shows the picked category; users cannot edit their pick';
end $$;
reset role;
set role anon;
do $$ begin
  assert exists (select 1 from jsonb_array_elements(public.public_site_settings()->'plans') p
                  where p->>'scope' = 'choose' and (p->>'choose_count')::int = 1
                    and jsonb_array_length(p->'categories') = (select count(*) from top)), 'public pick plan';
  raise notice 'PASS visitors see the pick plan with the categories on offer';
end $$;
reset role;
set role anon;
do $$ begin
  begin perform public.admin_save_plan(null, 'X', null, 30000, 'all', null, '[]'::jsonb, true, null, 0, 0, 1); raise exception 'FAIL anon called admin_save_plan';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS visitors cannot call the plan editor';
end $$;
reset role;
