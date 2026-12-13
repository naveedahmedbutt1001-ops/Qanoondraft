-- 0009: category plans + AI.
--   * Plans can cover every document ("all") or only chosen categories
--     (e.g. "Property — PKR 300"). A user may hold several plans at once.
--   * Access to a document is checked against its category (sub-categories
--     are covered by a plan that covers their parent).
--   * AI connections (API keys stored encrypted by the app, never readable
--     through the API), per-category "subscribers may draft with AI", and a
--     log of AI use for monthly limits.
--   * AI-drafted documents are stored as generated_documents with source 'ai'.

-- ===================================================================
-- Plans
-- ===================================================================
alter table public.subscription_plans add column if not exists scope text not null default 'all';
alter table public.subscription_plans drop constraint if exists plan_scope_chk;
alter table public.subscription_plans add constraint plan_scope_chk check (scope in ('all', 'categories'));
alter table public.subscription_plans add column if not exists description text check (char_length(description) <= 300);
alter table public.subscription_plans add column if not exists sort_order integer not null default 0;
alter table public.subscription_plans add column if not exists ai_drafts_per_month integer not null default 5
  check (ai_drafts_per_month between 0 and 1000);

create table if not exists public.plan_categories (
  plan_id     uuid not null references public.subscription_plans(id) on delete cascade,
  category_id uuid not null references public.document_categories(id) on delete cascade,
  primary key (plan_id, category_id)
);
alter table public.plan_categories enable row level security;
drop policy if exists plan_categories_read on public.plan_categories;
create policy plan_categories_read on public.plan_categories for select using (true);
revoke insert, update, delete, truncate on public.plan_categories from anon, authenticated;

-- One live subscription per user PER PLAN (was: per user).
drop index if exists public.subscriptions_one_live_per_user;
create unique index if not exists subscriptions_one_live_per_plan
  on public.subscriptions(user_id, plan_id) where status in ('pending','active','past_due');

-- A category and all of its parents (a plan for "Property" covers "Property › Rent").
create or replace function public.category_ancestors(p_cat uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive c as (
    select id, parent_id, 0 as depth from public.document_categories where id = p_cat
    union all
    select d.id, d.parent_id, c.depth + 1 from public.document_categories d join c on d.id = c.parent_id where c.depth < 10
  ) select id from c;
$$;

-- Does this user currently have access to documents in this category?
create or replace function public.has_category_access(p_user uuid, p_category uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    where s.user_id = p_user
      and s.status in ('active', 'past_due', 'canceled')
      and s.current_period_end > now()
      and (p.scope = 'all' or exists (
        select 1 from public.plan_categories pc
        where pc.plan_id = p.id and pc.category_id in (select public.category_ancestors(p_category))))
  ) and exists (select 1 from public.user_profiles u where u.id = p_user and u.status = 'active');
$$;
revoke execute on function public.has_category_access(uuid, uuid) from public, anon, authenticated;

create or replace function public.my_category_access(p_category uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.has_category_access(auth.uid(), p_category);
$$;
grant execute on function public.my_category_access(uuid) to authenticated;

-- Everything the app needs to know about the signed-in user's access.
create or replace function public.my_access() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_active boolean;
begin
  if v_uid is null then return jsonb_build_object('all', false, 'categories', '[]'::jsonb, 'plans', '[]'::jsonb, 'ai_limit', 0); end if;
  select status = 'active' into v_active from public.user_profiles where id = v_uid;
  return (
    with live as (
      select s.id, s.status, s.current_period_end, s.cancel_at_period_end, s.provider, p.id as plan_id, p.code, p.name, p.scope, p.ai_drafts_per_month
        from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
       where s.user_id = v_uid and s.status in ('active','past_due','canceled') and s.current_period_end > now() and coalesce(v_active, false)
    ), cats as (
      -- categories covered, expanded to their sub-categories
      select distinct d.id from live l join public.plan_categories pc on pc.plan_id = l.plan_id
        join public.document_categories d on d.id = pc.category_id or pc.category_id in (select public.category_ancestors(d.id))
       where l.scope = 'categories'
    )
    select jsonb_build_object(
      'all', exists (select 1 from live where scope = 'all'),
      'categories', coalesce((select jsonb_agg(id) from cats), '[]'::jsonb),
      'ai_limit', coalesce((select max(ai_drafts_per_month) from live), 0),
      'plans', coalesce((select jsonb_agg(jsonb_build_object('subscription_id', id, 'plan_id', plan_id, 'code', code, 'name', name, 'scope', scope,
                 'status', status, 'current_period_end', current_period_end, 'cancel_at_period_end', cancel_at_period_end, 'provider', provider)
                 order by current_period_end desc) from live), '[]'::jsonb)
    )
  );
end $$;
grant execute on function public.my_access() to authenticated;

-- ===================================================================
-- AI-drafted documents live beside template documents
-- ===================================================================
alter table public.generated_documents alter column template_version_id drop not null;
alter table public.generated_documents alter column legal_document_id drop not null;
alter table public.generated_documents add column if not exists source text not null default 'template';
alter table public.generated_documents add column if not exists category_id uuid references public.document_categories(id) on delete restrict;
alter table public.generated_documents add column if not exists ai_blocks jsonb;          -- the wording as the AI drafted it
alter table public.generated_documents drop constraint if exists gd_source_shape;
alter table public.generated_documents add constraint gd_source_shape check (
  (source = 'template' and template_version_id is not null and legal_document_id is not null)
  or (source = 'ai' and category_id is not null and ai_blocks is not null and jsonb_typeof(ai_blocks) = 'array'));

-- Every document records its category (template documents take it from the catalogue),
-- so lists can filter by category whatever the source.
create or replace function public.fill_document_category() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.category_id is null and new.legal_document_id is not null then
    select category_id into new.category_id from public.legal_documents where id = new.legal_document_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_gd_category on public.generated_documents;   -- fires before trg_generated_entitlement (alphabetical)
create trigger trg_gd_category before insert on public.generated_documents
  for each row execute function public.fill_document_category();
update public.generated_documents g set category_id = d.category_id
  from public.legal_documents d where g.category_id is null and d.id = g.legal_document_id;

-- Generation is allowed only with access to the document's category.
create or replace function public.enforce_generation_entitlement() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status public.template_status; v_cat uuid;
begin
  if new.source = 'ai' then
    v_cat := new.category_id;
    if not exists (select 1 from public.document_categories where id = v_cat and ai_user_drafting and is_active) then
      raise exception 'AI_DRAFTING_DISABLED' using errcode = 'P0001';
    end if;
  else
    select category_id into v_cat from public.legal_documents where id = new.legal_document_id;
  end if;
  if not public.has_category_access(new.user_id, v_cat) then
    raise exception 'NO_ACTIVE_SUBSCRIPTION' using errcode = 'P0001';
  end if;
  if new.source = 'template' then
    select status into v_status from public.template_versions where id = new.template_version_id;
    if v_status is distinct from 'published' then
      raise exception 'TEMPLATE_NOT_PUBLISHED' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- ===================================================================
-- Admin: plans
-- ===================================================================
create or replace function public.admin_list_plans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'code', p.code, 'name', p.name, 'description', p.description, 'price_minor', p.price_minor,
      'scope', p.scope, 'features', p.features, 'is_active', p.is_active, 'sort_order', p.sort_order,
      'ai_drafts_per_month', p.ai_drafts_per_month, 'provider_plan_ids', p.provider_plan_ids,
      'categories', coalesce((select jsonb_agg(pc.category_id) from public.plan_categories pc where pc.plan_id = p.id), '[]'::jsonb),
      'subscribers', (select count(*) from public.subscriptions s where s.plan_id = p.id and s.status in ('active','past_due','canceled') and s.current_period_end > now())
    ) order by p.sort_order, p.price_minor desc) from public.subscription_plans p), '[]'::jsonb);
end $$;

create or replace function public.admin_save_plan(
  p_id uuid, p_name text, p_description text, p_price_minor int, p_scope text, p_categories uuid[],
  p_features jsonb, p_is_active boolean, p_provider_plan_ids jsonb, p_sort int, p_ai_drafts int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_old public.subscription_plans; v_id uuid; v_code text;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_price_minor is null or p_price_minor < 100 or p_price_minor > 100000000 then raise exception 'PRICE_OUT_OF_RANGE'; end if;
  if coalesce(trim(p_name), '') = '' or char_length(p_name) > 60 then raise exception 'NAME_REQUIRED'; end if;
  if p_scope not in ('all', 'categories') then raise exception 'BAD_SCOPE'; end if;
  if p_scope = 'categories' and coalesce(array_length(p_categories, 1), 0) = 0 then raise exception 'CATEGORIES_REQUIRED'; end if;
  if jsonb_typeof(coalesce(p_features, '[]'::jsonb)) <> 'array' then raise exception 'FEATURES_MUST_BE_LIST'; end if;

  if p_id is not null then
    select * into v_old from public.subscription_plans where id = p_id for update;
    if v_old.id is null then raise exception 'PLAN_MISSING'; end if;
    if v_old.code = 'monthly' and p_scope <> 'all' then raise exception 'MAIN_PLAN_IS_ALL_ACCESS'; end if;
    -- Existing subscribers keep the price they agreed to.
    update public.subscriptions set agreed_price_minor = v_old.price_minor
     where plan_id = v_old.id and agreed_price_minor is null and status <> 'pending';
    update public.subscription_plans set
      name = trim(p_name), description = nullif(trim(coalesce(p_description, '')), ''), price_minor = p_price_minor, scope = p_scope,
      features = coalesce(p_features, '[]'::jsonb), is_active = coalesce(p_is_active, true), sort_order = coalesce(p_sort, 0),
      ai_drafts_per_month = coalesce(p_ai_drafts, 5),
      provider_plan_ids = case when p_provider_plan_ids is null then provider_plan_ids else provider_plan_ids || jsonb_strip_nulls(p_provider_plan_ids) end
     where id = p_id;
    v_id := p_id;
  else
    v_code := left(regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'), 40);
    v_code := 'plan-' || trim(both '-' from v_code) || '-' || substr(md5(random()::text), 1, 4);
    insert into public.subscription_plans(code, name, description, price_minor, currency, interval_months, features, is_active, provider_plan_ids, scope, sort_order, ai_drafts_per_month)
    values (v_code, trim(p_name), nullif(trim(coalesce(p_description, '')), ''), p_price_minor, 'PKR', 1, coalesce(p_features, '[]'::jsonb),
            coalesce(p_is_active, true), coalesce(jsonb_strip_nulls(p_provider_plan_ids), '{}'::jsonb), p_scope, coalesce(p_sort, 0), coalesce(p_ai_drafts, 5))
    returning id into v_id;
  end if;

  delete from public.plan_categories where plan_id = v_id;
  if p_scope = 'categories' then
    insert into public.plan_categories(plan_id, category_id)
    select v_id, c from unnest(p_categories) c where exists (select 1 from public.document_categories d where d.id = c)
    on conflict do nothing;
  end if;

  perform public.audit(case when p_id is null then 'plan.created' else 'plan.updated' end, 'subscription_plan', v_id::text, jsonb_build_object(
    'name', p_name, 'price_minor', p_price_minor, 'old_price_minor', v_old.price_minor, 'scope', p_scope, 'categories', to_jsonb(p_categories), 'active', p_is_active));
  return v_id;
end $$;

-- Complimentary access is always the all-access plan; paid category plans don't block it.
create or replace function public.admin_grant_access(p_user uuid, p_days int, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_sub public.subscriptions; v_plan uuid; v_id uuid;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_days not between 1 and 366 then raise exception 'DAYS_OUT_OF_RANGE'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select id into v_plan from public.subscription_plans where code = 'monthly';

  select * into v_sub from public.subscriptions
   where user_id = p_user and plan_id = v_plan and status in ('pending','active','past_due') for update;
  if v_sub.id is not null and v_sub.provider <> 'complimentary' and v_sub.status <> 'pending' then
    raise exception 'USER_HAS_PAID_SUBSCRIPTION';
  end if;
  if v_sub.id is not null and v_sub.status = 'pending' then
    delete from public.subscriptions where id = v_sub.id;
    v_sub := null;
  end if;
  if v_sub.id is not null then
    update public.subscriptions set current_period_end = greatest(current_period_end, now()) + make_interval(days => p_days)
     where id = v_sub.id returning id into v_id;
  else
    insert into public.subscriptions(user_id, plan_id, provider, status, current_period_start, current_period_end)
    values (p_user, v_plan, 'complimentary', 'active', now(), now() + make_interval(days => p_days))
    returning id into v_id;
  end if;
  perform public.audit('subscription.complimentary_granted', 'subscription', v_id::text,
                       jsonb_build_object('user', p_user, 'days', p_days, 'reason', p_reason));
  return v_id;
end $$;

-- Public price list (pricing page, subscription page).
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
        'features', p.features, 'ai_drafts_per_month', p.ai_drafts_per_month,
        'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name_en', c.name_en, 'name_ur', c.name_ur) order by c.sort_order)
                                  from public.plan_categories pc join public.document_categories c on c.id = pc.category_id where pc.plan_id = p.id), '[]'::jsonb)
      ) order by p.sort_order, p.price_minor desc) from public.subscription_plans p where p.is_active), '[]'::jsonb)
  );
$$;

-- ===================================================================
-- AI connections and usage
-- ===================================================================
create table if not exists public.ai_providers (
  id                 uuid primary key default gen_random_uuid(),
  label              text not null check (char_length(label) between 1 and 60),
  kind               text not null check (kind in ('openai', 'anthropic', 'gemini', 'openai_compatible')),
  base_url           text check (base_url is null or base_url ~ '^https://'),
  model              text not null check (char_length(model) between 1 and 100),
  api_key_ciphertext text not null,            -- encrypted by the app (AES-256-GCM); never sent to the browser
  key_hint           text,                     -- last 4 characters, for recognition
  is_default         boolean not null default false,
  is_active          boolean not null default true,
  last_test_at       timestamptz,
  last_test_ok       boolean,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create unique index if not exists ai_providers_one_default on public.ai_providers(is_default) where is_default;
alter table public.ai_providers enable row level security;     -- no policies: service role only
revoke all on public.ai_providers from anon, authenticated;

alter table public.document_categories add column if not exists ai_user_drafting boolean not null default false;

create table if not exists public.ai_generations (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete set null,
  kind         text not null check (kind in ('admin_template', 'user_document', 'test')),
  provider_id  uuid references public.ai_providers(id) on delete set null,
  category_id  uuid references public.document_categories(id) on delete set null,
  document_id  uuid references public.generated_documents(id) on delete set null,
  status       text not null check (status in ('ok', 'error')),
  input_chars  integer,
  output_chars integer,
  error        text check (char_length(error) <= 500),
  created_at   timestamptz not null default now()
);
create index if not exists ai_generations_user_idx on public.ai_generations(user_id, created_at desc);
alter table public.ai_generations enable row level security;
drop policy if exists ai_gen_own_read on public.ai_generations;
create policy ai_gen_own_read on public.ai_generations for select using (user_id = auth.uid());
revoke insert, update, delete, truncate on public.ai_generations from anon, authenticated;

-- AI drafts used by the signed-in user this calendar month (Pakistan time).
create or replace function public.my_ai_usage() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.ai_generations
   where user_id = auth.uid() and kind = 'user_document' and status = 'ok'
     and created_at >= (date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi');
$$;
grant execute on function public.my_ai_usage() to authenticated;

revoke execute on function public.admin_list_plans(), public.admin_save_plan(uuid, text, text, int, text, uuid[], jsonb, boolean, jsonb, int, int) from public, anon;
grant execute on function public.admin_list_plans(), public.admin_save_plan(uuid, text, text, int, text, uuid[], jsonb, boolean, jsonb, int, int) to authenticated;
revoke execute on function public.category_ancestors(uuid) from public, anon;
grant execute on function public.category_ancestors(uuid) to authenticated;
