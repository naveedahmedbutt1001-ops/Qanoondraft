-- 0010: "Pick your category" plans.
--   A plan with scope 'choose' has one price; at checkout the customer picks
--   which category (or how many, choose_count) it unlocks. The choice is stored
--   on the subscription and is fixed for its life: to get another category the
--   customer buys the plan again for that category.
--   The categories on offer are the plan's ticked categories, or, if none are
--   ticked, every active main (top-level) category, so new main categories
--   are offered automatically.
-- Safe to re-run.

alter table public.subscription_plans drop constraint if exists plan_scope_chk;
alter table public.subscription_plans add constraint plan_scope_chk check (scope in ('all', 'categories', 'choose'));
alter table public.subscription_plans add column if not exists choose_count integer not null default 1
  check (choose_count between 1 and 20);

alter table public.subscriptions add column if not exists chosen_categories uuid[];

-- The same "pick one" plan may be bought several times, once per category.
drop index if exists public.subscriptions_one_live_per_plan;
create unique index if not exists subscriptions_one_live_per_plan_choice
  on public.subscriptions(user_id, plan_id, coalesce(chosen_categories, '{}'::uuid[]))
  where status in ('pending','active','past_due');

-- Categories a customer may pick for this plan.
create or replace function public.plan_choice_categories(p_plan uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select pc.category_id from public.plan_categories pc
    join public.document_categories c on c.id = pc.category_id and c.is_active
   where pc.plan_id = p_plan
  union all
  select c.id from public.document_categories c
   where c.parent_id is null and c.is_active
     and not exists (select 1 from public.plan_categories pc where pc.plan_id = p_plan);
$$;
grant execute on function public.plan_choice_categories(uuid) to anon, authenticated;

-- Keep the choice tidy, valid when made, and fixed once paid.
create or replace function public.check_subscription_choice() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_plan public.subscription_plans; v_n int;
begin
  select * into v_plan from public.subscription_plans where id = new.plan_id;
  if v_plan.scope <> 'choose' then
    new.chosen_categories := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'pending' and new.chosen_categories is distinct from old.chosen_categories then
    raise exception 'CHOICE_LOCKED';
  end if;
  if tg_op = 'INSERT' or new.chosen_categories is distinct from old.chosen_categories then
    new.chosen_categories := (select array_agg(distinct c order by c) from unnest(new.chosen_categories) c);
    v_n := coalesce(array_length(new.chosen_categories, 1), 0);
    if v_n <> v_plan.choose_count then raise exception 'CHOOSE_EXACTLY_%', v_plan.choose_count; end if;
    if exists (select 1 from unnest(new.chosen_categories) c
                where c not in (select public.plan_choice_categories(new.plan_id))) then
      raise exception 'CATEGORY_NOT_OFFERED';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_subscription_choice on public.subscriptions;
create trigger trg_subscription_choice before insert or update of plan_id, chosen_categories, status on public.subscriptions
  for each row execute function public.check_subscription_choice();

-- Access now also counts picked categories (and their sub-categories).
create or replace function public.has_category_access(p_user uuid, p_category uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    where s.user_id = p_user
      and s.status in ('active', 'past_due', 'canceled')
      and s.current_period_end > now()
      and (p.scope = 'all'
        or (p.scope = 'categories' and exists (
              select 1 from public.plan_categories pc
               where pc.plan_id = p.id and pc.category_id in (select public.category_ancestors(p_category))))
        or (p.scope = 'choose' and s.chosen_categories && array(select public.category_ancestors(p_category))))
  ) and exists (select 1 from public.user_profiles u where u.id = p_user and u.status = 'active');
$$;
revoke execute on function public.has_category_access(uuid, uuid) from public, anon, authenticated;

create or replace function public.my_access() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_active boolean;
begin
  if v_uid is null then return jsonb_build_object('all', false, 'categories', '[]'::jsonb, 'plans', '[]'::jsonb, 'ai_limit', 0); end if;
  select status = 'active' into v_active from public.user_profiles where id = v_uid;
  return (
    with live as (
      select s.id, s.status, s.current_period_end, s.cancel_at_period_end, s.provider, s.chosen_categories,
             p.id as plan_id, p.code, p.name, p.scope, p.ai_drafts_per_month
        from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
       where s.user_id = v_uid and s.status in ('active','past_due','canceled') and s.current_period_end > now() and coalesce(v_active, false)
    ), roots as (
      select pc.category_id as id from live l join public.plan_categories pc on pc.plan_id = l.plan_id where l.scope = 'categories'
      union
      select unnest(l.chosen_categories) from live l where l.scope = 'choose'
    ), cats as (
      -- covered categories, expanded to their sub-categories
      select distinct d.id from public.document_categories d
       where exists (select 1 from roots r where r.id in (select public.category_ancestors(d.id)))
    )
    select jsonb_build_object(
      'all', exists (select 1 from live where scope = 'all'),
      'categories', coalesce((select jsonb_agg(id) from cats), '[]'::jsonb),
      'ai_limit', coalesce((select max(ai_drafts_per_month) from live), 0),
      'plans', coalesce((select jsonb_agg(jsonb_build_object('subscription_id', l.id, 'plan_id', l.plan_id, 'code', l.code, 'name', l.name, 'scope', l.scope,
                 'status', l.status, 'current_period_end', l.current_period_end, 'cancel_at_period_end', l.cancel_at_period_end, 'provider', l.provider,
                 'chosen', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name_en', c.name_en) order by c.sort_order)
                                       from public.document_categories c where c.id = any(l.chosen_categories)), '[]'::jsonb))
                 order by l.current_period_end desc) from live l), '[]'::jsonb)
    )
  );
end $$;
grant execute on function public.my_access() to authenticated;

-- ===================================================================
-- Admin
-- ===================================================================
create or replace function public.admin_list_plans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'code', p.code, 'name', p.name, 'description', p.description, 'price_minor', p.price_minor,
      'scope', p.scope, 'choose_count', p.choose_count, 'features', p.features, 'is_active', p.is_active, 'sort_order', p.sort_order,
      'ai_drafts_per_month', p.ai_drafts_per_month, 'provider_plan_ids', p.provider_plan_ids,
      'categories', coalesce((select jsonb_agg(pc.category_id) from public.plan_categories pc where pc.plan_id = p.id), '[]'::jsonb),
      'subscribers', (select count(*) from public.subscriptions s where s.plan_id = p.id and s.status in ('active','past_due','canceled') and s.current_period_end > now())
    ) order by p.sort_order, p.price_minor desc) from public.subscription_plans p), '[]'::jsonb);
end $$;

drop function if exists public.admin_save_plan(uuid, text, text, int, text, uuid[], jsonb, boolean, jsonb, int, int);
create or replace function public.admin_save_plan(
  p_id uuid, p_name text, p_description text, p_price_minor int, p_scope text, p_categories uuid[],
  p_features jsonb, p_is_active boolean, p_provider_plan_ids jsonb, p_sort int, p_ai_drafts int, p_choose_count int default 1)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_old public.subscription_plans; v_id uuid; v_code text; v_offered int;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_price_minor is null or p_price_minor < 100 or p_price_minor > 100000000 then raise exception 'PRICE_OUT_OF_RANGE'; end if;
  if coalesce(trim(p_name), '') = '' or char_length(p_name) > 60 then raise exception 'NAME_REQUIRED'; end if;
  if p_scope not in ('all', 'categories', 'choose') then raise exception 'BAD_SCOPE'; end if;
  if p_scope = 'categories' and coalesce(array_length(p_categories, 1), 0) = 0 then raise exception 'CATEGORIES_REQUIRED'; end if;
  if coalesce(p_choose_count, 1) not between 1 and 20 then raise exception 'CHOOSE_COUNT_OUT_OF_RANGE'; end if;
  if p_scope = 'choose' then
    v_offered := case when coalesce(array_length(p_categories, 1), 0) > 0
                      then (select count(*) from public.document_categories where id = any(p_categories) and is_active)
                      else (select count(*) from public.document_categories where parent_id is null and is_active) end;
    if v_offered <= coalesce(p_choose_count, 1) then raise exception 'CHOOSE_NEEDS_MORE_CATEGORIES'; end if;
  end if;
  if jsonb_typeof(coalesce(p_features, '[]'::jsonb)) <> 'array' then raise exception 'FEATURES_MUST_BE_LIST'; end if;

  if p_id is not null then
    select * into v_old from public.subscription_plans where id = p_id for update;
    if v_old.id is null then raise exception 'PLAN_MISSING'; end if;
    if v_old.code = 'monthly' and p_scope <> 'all' then raise exception 'MAIN_PLAN_IS_ALL_ACCESS'; end if;
    -- A "pick your category" plan can't turn into another kind (or back, or change
    -- how many are picked) while people hold it: their choices would stop making sense.
    if (v_old.scope <> p_scope and 'choose' in (v_old.scope, p_scope)
        or v_old.scope = 'choose' and v_old.choose_count <> coalesce(p_choose_count, 1))
       and exists (select 1 from public.subscriptions s where s.plan_id = p_id and s.status in ('pending','active','past_due','canceled') and s.current_period_end > now()) then
      raise exception 'CHOOSE_PLAN_HAS_SUBSCRIBERS';
    end if;
    update public.subscriptions set agreed_price_minor = v_old.price_minor
     where plan_id = v_old.id and agreed_price_minor is null and status <> 'pending';
    update public.subscription_plans set
      name = trim(p_name), description = nullif(trim(coalesce(p_description, '')), ''), price_minor = p_price_minor, scope = p_scope,
      choose_count = coalesce(p_choose_count, 1),
      features = coalesce(p_features, '[]'::jsonb), is_active = coalesce(p_is_active, true), sort_order = coalesce(p_sort, 0),
      ai_drafts_per_month = coalesce(p_ai_drafts, 5),
      provider_plan_ids = case when p_provider_plan_ids is null then provider_plan_ids else provider_plan_ids || jsonb_strip_nulls(p_provider_plan_ids) end
     where id = p_id;
    v_id := p_id;
  else
    v_code := left(regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'), 40);
    v_code := 'plan-' || trim(both '-' from v_code) || '-' || substr(md5(random()::text), 1, 4);
    insert into public.subscription_plans(code, name, description, price_minor, currency, interval_months, features, is_active, provider_plan_ids, scope, sort_order, ai_drafts_per_month, choose_count)
    values (v_code, trim(p_name), nullif(trim(coalesce(p_description, '')), ''), p_price_minor, 'PKR', 1, coalesce(p_features, '[]'::jsonb),
            coalesce(p_is_active, true), coalesce(jsonb_strip_nulls(p_provider_plan_ids), '{}'::jsonb), p_scope, coalesce(p_sort, 0), coalesce(p_ai_drafts, 5),
            coalesce(p_choose_count, 1))
    returning id into v_id;
  end if;

  delete from public.plan_categories where plan_id = v_id;
  if p_scope in ('categories', 'choose') then
    insert into public.plan_categories(plan_id, category_id)
    select v_id, c from unnest(coalesce(p_categories, '{}'::uuid[])) c where exists (select 1 from public.document_categories d where d.id = c)
    on conflict do nothing;
  end if;

  perform public.audit(case when p_id is null then 'plan.created' else 'plan.updated' end, 'subscription_plan', v_id::text, jsonb_build_object(
    'name', p_name, 'price_minor', p_price_minor, 'old_price_minor', v_old.price_minor, 'scope', p_scope, 'choose_count', p_choose_count,
    'categories', to_jsonb(p_categories), 'active', p_is_active));
  return v_id;
end $$;

-- Public price list: a "pick" plan lists the categories on offer.
create or replace function public.public_site_settings()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'support_email', (select value from public.system_settings where key = 'support_email'),
    'announcement',  (select value from public.system_settings where key = 'announcement'),
    'plan', (select jsonb_build_object('name', name, 'price_minor', price_minor, 'currency', currency,
                                      'interval_months', interval_months, 'features', features, 'is_active', is_active)
               from public.subscription_plans where code = 'monthly'),
    'plans', coalesce((select jsonb_agg(jsonb_build_object(
        'code', p.code, 'name', p.name, 'description', p.description, 'price_minor', p.price_minor, 'scope', p.scope,
        'choose_count', p.choose_count, 'features', p.features, 'ai_drafts_per_month', p.ai_drafts_per_month,
        'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name_en', c.name_en, 'name_ur', c.name_ur) order by c.sort_order, c.name_en)
                                  from public.document_categories c
                                 where (p.scope = 'categories' and c.id in (select pc.category_id from public.plan_categories pc where pc.plan_id = p.id))
                                    or (p.scope = 'choose' and c.id in (select public.plan_choice_categories(p.id)))), '[]'::jsonb)
      ) order by p.sort_order, p.price_minor desc) from public.subscription_plans p where p.is_active), '[]'::jsonb)
  );
$$;

-- Permissions for the replaced/new functions.
revoke execute on function public.admin_save_plan(uuid, text, text, int, text, uuid[], jsonb, boolean, jsonb, int, int, int) from public, anon;
grant execute on function public.admin_save_plan(uuid, text, text, int, text, uuid[], jsonb, boolean, jsonb, int, int, int) to authenticated;
revoke execute on function public.admin_list_plans() from public, anon;
grant execute on function public.admin_list_plans() to authenticated;
grant execute on function public.public_site_settings() to anon, authenticated;
revoke execute on function public.check_subscription_choice() from public, anon, authenticated;
