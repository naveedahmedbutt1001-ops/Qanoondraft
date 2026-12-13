\set ON_ERROR_STOP on
set client_min_messages = notice;

insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e5', 'carol@example.test', '{"full_name":"Carol Test"}');
insert into public.subscriptions(id, user_id, plan_id, provider, status)
select '60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000e5', id, 'safepay', 'pending'
from public.subscription_plans where code = 'monthly';

do $$
declare v_upd timestamptz; r text;
begin
  select updated_at into v_upd from public.subscriptions where id = '60000000-0000-0000-0000-000000000001';
  r := public.apply_billing_event('safepay', 'evt_1', 'subscription.payment.succeeded', '{"type":"x"}',
        '60000000-0000-0000-0000-000000000001', v_upd,
        jsonb_build_object('status','active','provider_subscription_id','sub_9',
          'current_period_start', now(), 'current_period_end', now() + interval '1 month', 'cancel_at_period_end', false),
        jsonb_build_object('status','succeeded','provider_reference','txn_9','amount_minor',120000,'currency','PKR',
          'period_start', now(), 'period_end', now() + interval '1 month'),
        'subscription.activated');
  assert r = 'applied', 'first delivery applied';
  assert public.has_active_subscription('00000000-0000-0000-0000-0000000000e5'), 'user now entitled';
  assert (select verified_at is not null from public.payment_transactions where provider_reference = 'txn_9'), 'ledger verified';

  r := public.apply_billing_event('safepay', 'evt_1', 'subscription.payment.succeeded', '{"type":"x"}',
        '60000000-0000-0000-0000-000000000001', v_upd, '{"status":"active"}', null, 'dup');
  assert r = 'duplicate', 'replayed event is a no-op';
  assert (select count(*) from public.payment_transactions where provider_reference = 'txn_9') = 1;
  raise notice 'PASS billing event applies atomically and replays are idempotent';

  begin
    perform public.apply_billing_event('safepay', 'evt_2', 'x', '{}', '60000000-0000-0000-0000-000000000001',
      v_upd, '{"status":"active"}', null, 'stale');
    raise exception 'FAIL stale update applied';
  exception when serialization_failure then null;
  end;
  raise notice 'PASS stale (concurrent) updates are refused for retry';
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e5';
do $$ begin
  begin
    perform public.apply_billing_event('fake','e','t','{}','60000000-0000-0000-0000-000000000001', now(), '{}', null, 'x');
    raise exception 'FAIL user could call billing RPC';
  exception when insufficient_privilege then null;
  end;
  assert public.my_subscription_active(), 'self check works';
  raise notice 'PASS users cannot call the billing RPC';
end $$;
reset role;
