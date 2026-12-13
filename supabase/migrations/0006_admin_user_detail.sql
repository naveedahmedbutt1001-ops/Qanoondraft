-- 0006: admin user detail via one role-checked RPC.
-- The detail page previously read auth.users and other tables with the
-- service-role key, so a missing/wrong key crashed the page. This function runs
-- as the signed-in admin (role re-checked here), returns account, subscription
-- and payment metadata only (never document contents), and records the view.

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  if not exists (select 1 from public.user_profiles where id = p_user) then
    return null;
  end if;

  select jsonb_build_object(
    'email',            (select u.email from auth.users u where u.id = p_user),
    'email_confirmed',  (select u.email_confirmed_at is not null from auth.users u where u.id = p_user),
    'profile', (select jsonb_build_object('full_name', p.full_name, 'phone', p.phone, 'status', p.status,
                                         'created_at', p.created_at, 'disclaimer_accepted_at', p.disclaimer_accepted_at)
                  from public.user_profiles p where p.id = p_user),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from (
        select id, provider, status, current_period_start, current_period_end, cancel_at_period_end, created_at
          from public.subscriptions where user_id = p_user) s), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select id, amount_minor, status, provider, created_at, failure_reason
          from public.payment_transactions where user_id = p_user
         order by created_at desc limit 20) t), '[]'::jsonb),
    'documents', (select count(*) from public.generated_documents g where g.user_id = p_user and g.deleted_at is null),
    'activity', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (
        select action, created_at from public.audit_logs
         where entity_id = p_user::text or actor_id = p_user
         order by created_at desc limit 15) a), '[]'::jsonb)
  ) into v;

  perform public.audit('admin.user_viewed', 'user', p_user::text);
  return v;
end $$;

revoke execute on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;
