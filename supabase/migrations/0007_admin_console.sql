-- 0007: admin console — pricing, announcement bar, settings, overview.
-- Everything here runs as the signed-in admin through role-checked,
-- audited functions, so the admin screens do not need the service-role key.

-- ---------------------------------------------------------------------
-- Price changes must not break renewals of people who signed up at the
-- old price: record the price (and provider plan) each subscription agreed to.
-- ---------------------------------------------------------------------
alter table public.subscriptions add column if not exists agreed_price_minor integer check (agreed_price_minor is null or agreed_price_minor > 0);
alter table public.subscriptions add column if not exists provider_plan_id text;

-- ---------------------------------------------------------------------
-- Public site settings: what every visitor may see (announcement, support
-- email, current price). Safe for anon: no secrets live in these keys.
-- ---------------------------------------------------------------------
create or replace function public.public_site_settings()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'support_email', (select value from public.system_settings where key = 'support_email'),
    'announcement',  (select value from public.system_settings where key = 'announcement'),
    'plan', (select jsonb_build_object('name', name, 'price_minor', price_minor, 'currency', currency,
                                      'interval_months', interval_months, 'features', features, 'is_active', is_active)
               from public.subscription_plans where code = 'monthly')
  );
$$;
revoke execute on function public.public_site_settings() from public;
grant execute on function public.public_site_settings() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Settings: whitelisted keys, typed checks, audited.
-- ---------------------------------------------------------------------
create or replace function public.admin_save_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_key not in ('support_email', 'announcement', 'draft_retention_days', 'generation_rate_per_hour') then
    raise exception 'UNKNOWN_SETTING %', p_key;
  end if;
  if p_key = 'support_email' and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'INVALID_EMAIL';
  end if;
  if p_key in ('draft_retention_days', 'generation_rate_per_hour')
     and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric < 1 or (p_value #>> '{}')::numeric > 3650) then
    raise exception 'INVALID_NUMBER';
  end if;
  if p_key = 'announcement' and jsonb_typeof(p_value) not in ('null', 'object') then
    raise exception 'INVALID_ANNOUNCEMENT';
  end if;
  if p_key = 'announcement' and jsonb_typeof(p_value) = 'object' and length(coalesce(p_value->>'text_en', '')) > 300 then
    raise exception 'ANNOUNCEMENT_TOO_LONG';
  end if;

  select value into v_old from public.system_settings where key = p_key;
  insert into public.system_settings(key, value, updated_by, updated_at)
  values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform public.audit('settings.updated', 'settings', p_key, jsonb_build_object('old', v_old, 'new', p_value));
end $$;

create or replace function public.admin_get_settings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  return coalesce((select jsonb_object_agg(key, jsonb_build_object('value', value, 'updated_at', updated_at))
                     from public.system_settings), '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Pricing: change the monthly plan. New checkouts use the new price;
-- existing subscribers keep the price they agreed to (agreed_price_minor).
-- ---------------------------------------------------------------------
create or replace function public.admin_update_plan(
  p_price_minor int, p_name text, p_features jsonb, p_is_active boolean, p_provider_plan_ids jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_old public.subscription_plans;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_price_minor is null or p_price_minor < 100 or p_price_minor > 100000000 then raise exception 'PRICE_OUT_OF_RANGE'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'NAME_REQUIRED'; end if;
  if jsonb_typeof(coalesce(p_features, '[]'::jsonb)) <> 'array' then raise exception 'FEATURES_MUST_BE_LIST'; end if;
  if p_provider_plan_ids is not null and jsonb_typeof(p_provider_plan_ids) <> 'object' then raise exception 'BAD_PROVIDER_PLAN_IDS'; end if;

  select * into v_old from public.subscription_plans where code = 'monthly' for update;
  if v_old.id is null then raise exception 'PLAN_MISSING'; end if;

  -- Existing subscriptions without a recorded price keep the old one.
  update public.subscriptions set agreed_price_minor = v_old.price_minor
   where plan_id = v_old.id and agreed_price_minor is null and status <> 'pending';

  update public.subscription_plans
     set price_minor = p_price_minor, name = trim(p_name), features = coalesce(p_features, '[]'::jsonb),
         is_active = coalesce(p_is_active, true),
         provider_plan_ids = case when p_provider_plan_ids is null then provider_plan_ids
                                  else provider_plan_ids || jsonb_strip_nulls(p_provider_plan_ids) end
   where id = v_old.id;

  perform public.audit('plan.updated', 'subscription_plan', v_old.id::text, jsonb_build_object(
    'old_price_minor', v_old.price_minor, 'new_price_minor', p_price_minor,
    'old_name', v_old.name, 'new_name', p_name, 'provider_plan_ids', p_provider_plan_ids));
end $$;

-- ---------------------------------------------------------------------
-- Overview numbers + "needs attention" items for the admin home page.
-- ---------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_month timestamptz := date_trunc('month', now());
begin
  perform public.require_role(array['super_admin','content_admin','legal_reviewer','support']::public.admin_role[]);
  return jsonb_build_object(
    'users',            (select count(*) from public.user_profiles),
    'new_users_7d',     (select count(*) from public.user_profiles where created_at > now() - interval '7 days'),
    'active_paid',      (select count(*) from public.subscriptions where provider <> 'complimentary'
                            and status in ('active','past_due','canceled') and current_period_end > now()),
    'active_complimentary', (select count(*) from public.subscriptions where provider = 'complimentary'
                            and status = 'active' and current_period_end > now()),
    'past_due',         (select count(*) from public.subscriptions where status = 'past_due'),
    'revenue_month_minor', (select coalesce(sum(amount_minor), 0) from public.payment_transactions
                            where status = 'succeeded' and created_at >= v_month),
    'failed_month',     (select count(*) from public.payment_transactions where status = 'failed' and created_at >= v_month),
    'documents_total',  (select count(*) from public.generated_documents),
    'documents_7d',     (select count(*) from public.generated_documents where created_at > now() - interval '7 days'),
    'templates_in_review', (select count(*) from public.template_versions where status = 'under_review'),
    'templates_draft',  (select count(*) from public.template_versions where status = 'draft'),
    'documents_published', (select count(*) from public.legal_documents where publication_status = 'published'),
    'documents_coming_soon', (select count(*) from public.legal_documents where publication_status = 'coming_soon'),
    'categories',       (select count(*) from public.document_categories where is_active),
    'webhook_problems_7d', (select count(*) from public.payment_webhook_events
                            where error is not null and received_at > now() - interval '7 days'),
    'price_minor',      (select price_minor from public.subscription_plans where code = 'monthly'),
    'announcement',     (select value from public.system_settings where key = 'announcement')
  );
end $$;

-- Recent payments and webhook problems for the Pricing & payments page.
create or replace function public.admin_recent_payments(p_limit int default 25)
returns table (id uuid, created_at timestamptz, email text, amount_minor int, currency text, status text, provider text, failure_reason text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return query
  select t.id, t.created_at, u.email::text, t.amount_minor, t.currency::text, t.status::text, t.provider, t.failure_reason
    from public.payment_transactions t left join auth.users u on u.id = t.user_id
   order by t.created_at desc limit least(greatest(p_limit, 1), 200);
end $$;

create or replace function public.admin_webhook_problems(p_limit int default 20)
returns table (received_at timestamptz, provider text, event_type text, error text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return query
  select e.received_at, e.provider, e.event_type, e.error from public.payment_webhook_events e
   where e.error is not null order by e.received_at desc limit least(greatest(p_limit, 1), 100);
end $$;

revoke execute on function public.admin_save_setting(text, jsonb), public.admin_get_settings(),
  public.admin_update_plan(int, text, jsonb, boolean, jsonb), public.admin_overview(),
  public.admin_recent_payments(int), public.admin_webhook_problems(int) from public, anon;
grant execute on function public.admin_save_setting(text, jsonb), public.admin_get_settings(),
  public.admin_update_plan(int, text, jsonb, boolean, jsonb), public.admin_overview(),
  public.admin_recent_payments(int), public.admin_webhook_problems(int) to authenticated;
