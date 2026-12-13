-- =====================================================================
-- 0002_billing_rpc.sql — atomic application of a verified billing event.
-- Called only by the server (service role) after the webhook signature has
-- been verified and the TypeScript state machine has produced a decision.
-- One transaction: event recorded, subscription updated (optimistic lock),
-- ledger row written, audit row written. Replays are no-ops.
-- =====================================================================

create or replace function public.apply_billing_event(
  p_provider         text,
  p_event_id         text,
  p_event_type       text,
  p_payload          jsonb,
  p_subscription_id  uuid,
  p_expected_updated timestamptz,      -- optimistic concurrency token
  p_next             jsonb,            -- {status, provider_subscription_id, current_period_start, current_period_end, cancel_at_period_end}
  p_ledger           jsonb,            -- null or {status, provider_reference, amount_minor, currency, period_start, period_end, failure_reason}
  p_audit_action     text
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_inserted int;
  v_user uuid;
  v_rows int;
begin
  insert into public.payment_webhook_events(provider, event_id, event_type, signature_valid, payload)
  values (p_provider, p_event_id, p_event_type, true, p_payload)
  on conflict (provider, event_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return 'duplicate';
  end if;

  update public.subscriptions s set
    status                   = (p_next->>'status')::public.subscription_status,
    provider_subscription_id = coalesce(p_next->>'provider_subscription_id', s.provider_subscription_id),
    current_period_start     = (p_next->>'current_period_start')::timestamptz,
    current_period_end       = (p_next->>'current_period_end')::timestamptz,
    cancel_at_period_end     = coalesce((p_next->>'cancel_at_period_end')::boolean, s.cancel_at_period_end),
    canceled_at              = case when (p_next->>'status') in ('canceled','expired') and s.canceled_at is null then now() else s.canceled_at end
  where s.id = p_subscription_id and s.updated_at = p_expected_updated
  returning s.user_id into v_user;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'CONCURRENT_UPDATE' using errcode = '40001';   -- caller retries
  end if;

  if p_ledger is not null then
    insert into public.payment_transactions(
      user_id, subscription_id, provider, provider_reference, amount_minor, currency,
      status, failure_reason, period_start, period_end, verified_at)
    values (
      v_user, p_subscription_id, p_provider, p_ledger->>'provider_reference',
      (p_ledger->>'amount_minor')::int, coalesce(p_ledger->>'currency','PKR'),
      (p_ledger->>'status')::public.payment_status, p_ledger->>'failure_reason',
      (p_ledger->>'period_start')::timestamptz, (p_ledger->>'period_end')::timestamptz,
      case when p_ledger->>'status' = 'succeeded' then now() end)
    on conflict (provider, provider_reference) do nothing;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (null, p_audit_action, 'subscription', p_subscription_id::text,
          jsonb_build_object('provider', p_provider, 'event', p_event_type, 'status', p_next->>'status',
                             'period_end', p_next->>'current_period_end'));

  update public.payment_webhook_events set processed_at = now()
   where provider = p_provider and event_id = p_event_id;
  return 'applied';
end $$;

revoke execute on function public.apply_billing_event(text,text,text,jsonb,uuid,timestamptz,jsonb,jsonb,text)
  from public, anon, authenticated;

-- Record events that were verified but not applied (rejected or unmatched),
-- so they are visible to admins and never silently dropped.
create or replace function public.record_unapplied_event(
  p_provider text, p_event_id text, p_event_type text, p_payload jsonb, p_error text
) returns void language sql security definer set search_path = public as $$
  insert into public.payment_webhook_events(provider, event_id, event_type, signature_valid, payload, error)
  values (p_provider, p_event_id, p_event_type, true, p_payload, p_error)
  on conflict (provider, event_id) do nothing;
$$;
revoke execute on function public.record_unapplied_event(text,text,text,jsonb,text) from public, anon, authenticated;
