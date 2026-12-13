-- 0011: Review, attestation and delivery by QanoonDraft ("our lawyer" package).
--   The customer picks: our lawyer's review (always), optional attestation by a notary
--   public or a gazetted officer, and optional posting of the hard copy within Pakistan
--   (required with attestation). Each part has its own price, set in Admin; the default
--   full package is PKR 1,500 (review 500 + attestation 500 + delivery 500).
--   Steps: queued -> in_review -> reviewed -> [attested] -> [dispatched -> delivered] / completed.
--   A legal reviewer starts the review from Admin -> Paid reviews, which opens the
--   same review editor used for a customer's own lawyer; their decision moves the
--   order to "reviewed"; staff then record attestation, dispatch (courier, tracking)
--   and delivery.
--   Orders are written only by the server (service role) and the admin RPCs.
-- Safe to re-run.

create table if not exists public.paid_reviews (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  document_id      uuid not null references public.generated_documents(id) on delete cascade,
  status           text not null default 'awaiting_payment'
                   check (status in ('awaiting_payment', 'queued', 'in_review', 'reviewed', 'attested', 'dispatched', 'delivered', 'completed', 'cancelled', 'refunded')),
  price_minor      integer not null check (price_minor >= 0),          -- total in paisa; 0 only for an admin test order
  price_breakdown  jsonb not null default '{}'::jsonb,                  -- {review, attestation, delivery} in paisa
  currency         text not null default 'PKR',
  provider         text not null check (provider in ('safepay', 'complimentary')),
  provider_tracker text unique,                                         -- Safepay payment session (track_...)
  transaction_id   text,
  note             text check (char_length(note) <= 1000),              -- what the customer wants checked
  attestation      text not null default 'none' check (attestation in ('none', 'notary', 'gazetted')),
  posted           boolean not null default false,                      -- hard copy posted within Pakistan
  -- Delivery address in Pakistan (staff need it to post the hard copy).
  delivery_name    text check (char_length(delivery_name) between 2 and 120),
  delivery_phone   text check (delivery_phone ~ '^[+0-9 ()-]{7,20}$'),
  delivery_address text check (char_length(delivery_address) between 5 and 400),
  delivery_city    text check (char_length(delivery_city) between 2 and 80),
  delivery_postcode text check (delivery_postcode ~ '^[0-9]{5}$'),
  reviewed_at      timestamptz,
  attested_at      timestamptz,
  dispatched_at    timestamptz,
  courier          text check (char_length(courier) <= 60),
  tracking_number  text check (char_length(tracking_number) <= 60),
  delivered_at     timestamptz,
  paid_at          timestamptz,
  due_at           timestamptz,
  assigned_to      uuid references auth.users(id) on delete set null,
  assigned_at      timestamptz,
  review_link_id   uuid references public.document_review_links(id) on delete set null,
  completed_at     timestamptz,
  status_reason    text check (char_length(status_reason) <= 300),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint paid_needs_time check (status in ('awaiting_payment', 'cancelled') or paid_at is not null),
  -- Attestation is on paper, so it always comes with posting.
  constraint attestation_needs_post check (attestation = 'none' or posted),
  constraint post_needs_address check (not posted
    or (delivery_name is not null and delivery_phone is not null and delivery_address is not null and delivery_city is not null))
);
create index if not exists paid_reviews_queue_idx on public.paid_reviews(status, due_at);
create index if not exists paid_reviews_user_idx on public.paid_reviews(user_id, created_at desc);
-- One open order per document.
create unique index if not exists paid_reviews_one_open_per_doc
  on public.paid_reviews(document_id) where status in ('awaiting_payment', 'queued', 'in_review', 'reviewed', 'attested', 'dispatched');

alter table public.paid_reviews enable row level security;
drop policy if exists paid_reviews_owner_read on public.paid_reviews;
create policy paid_reviews_owner_read on public.paid_reviews for select using (user_id = auth.uid());
drop policy if exists paid_reviews_staff_read on public.paid_reviews;
create policy paid_reviews_staff_read on public.paid_reviews for select
  using (public.has_admin_role(array['super_admin','legal_reviewer','support']::public.admin_role[]));
revoke insert, update, delete, truncate on public.paid_reviews from anon, authenticated;

create or replace function public.touch_paid_review() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists trg_paid_review_touch on public.paid_reviews;
create trigger trg_paid_review_touch before update on public.paid_reviews for each row execute function public.touch_paid_review();

-- A review link opened for a paid order (our lawyer, not the customer's).
alter table public.document_review_links add column if not exists paid_review boolean not null default false;

-- ===================================================================
-- Settings: enabled, price, review turnaround, delivery time
-- ===================================================================
insert into public.system_settings(key, value)
values ('paid_review', '{"enabled": true, "review_minor": 50000, "notary_enabled": true, "notary_minor": 50000, "gazetted_enabled": true, "gazetted_minor": 50000, "delivery_enabled": true, "delivery_minor": 50000, "turnaround_hours": 48, "turnaround_text": "24–48 hours", "delivery_text": "3–5 working days"}'::jsonb)
on conflict (key) do nothing;

create or replace function public.paid_review_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.system_settings where key = 'paid_review'),
                  '{"enabled": false, "review_minor": 50000, "notary_enabled": false, "notary_minor": 50000, "gazetted_enabled": false, "gazetted_minor": 50000, "delivery_enabled": false, "delivery_minor": 50000, "turnaround_hours": 48, "turnaround_text": "24–48 hours", "delivery_text": "3–5 working days"}'::jsonb);
$$;
grant execute on function public.paid_review_settings() to anon, authenticated;

create or replace function public.admin_save_paid_review_settings(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare k text; v jsonb;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  foreach k in array array['review_minor', 'notary_minor', 'gazetted_minor', 'delivery_minor'] loop
    if jsonb_typeof(p->k) <> 'number' or (p->>k)::numeric < 0 or (p->>k)::numeric > 10000000 or (p->>k)::numeric <> floor((p->>k)::numeric) then
      raise exception 'PRICE_OUT_OF_RANGE: %', k;
    end if;
  end loop;
  if (p->>'review_minor')::int < 100 then raise exception 'PRICE_OUT_OF_RANGE: review_minor'; end if;
  if jsonb_typeof(p->'turnaround_hours') <> 'number' or (p->>'turnaround_hours')::int not between 1 and 720 then raise exception 'TURNAROUND_OUT_OF_RANGE'; end if;
  if coalesce(trim(p->>'turnaround_text'), '') = '' or char_length(p->>'turnaround_text') > 40 then raise exception 'TURNAROUND_TEXT_REQUIRED'; end if;
  if coalesce(trim(p->>'delivery_text'), '') = '' or char_length(p->>'delivery_text') > 40 then raise exception 'DELIVERY_TEXT_REQUIRED'; end if;
  if ((p->>'notary_enabled')::boolean or (p->>'gazetted_enabled')::boolean) and not coalesce((p->>'delivery_enabled')::boolean, false) then
    raise exception 'ATTESTATION_NEEDS_DELIVERY';
  end if;
  v := jsonb_build_object(
    'enabled', coalesce((p->>'enabled')::boolean, false),
    'review_minor', (p->>'review_minor')::int,
    'notary_enabled', coalesce((p->>'notary_enabled')::boolean, false), 'notary_minor', (p->>'notary_minor')::int,
    'gazetted_enabled', coalesce((p->>'gazetted_enabled')::boolean, false), 'gazetted_minor', (p->>'gazetted_minor')::int,
    'delivery_enabled', coalesce((p->>'delivery_enabled')::boolean, false), 'delivery_minor', (p->>'delivery_minor')::int,
    'turnaround_hours', (p->>'turnaround_hours')::int, 'turnaround_text', trim(p->>'turnaround_text'), 'delivery_text', trim(p->>'delivery_text'));
  insert into public.system_settings(key, value, updated_by, updated_at) values ('paid_review', v, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform public.audit('paid_review.settings_saved', 'system_setting', 'paid_review', v);
end $$;
revoke execute on function public.admin_save_paid_review_settings(jsonb) from public, anon;
grant execute on function public.admin_save_paid_review_settings(jsonb) to authenticated;

-- ===================================================================
-- Payment confirmed (server only: after a signed webhook or a check with Safepay)
-- ===================================================================
create or replace function public.mark_paid_review_paid(p_id uuid, p_tracker text, p_transaction text)
returns text language plpgsql security definer set search_path = public as $$
declare v public.paid_reviews; v_hours int;
begin
  select * into v from public.paid_reviews where id = p_id for update;
  if v.id is null then return 'missing'; end if;
  if v.provider_tracker is distinct from p_tracker then return 'mismatch'; end if;
  if v.status <> 'awaiting_payment' then return 'duplicate'; end if;
  v_hours := coalesce((public.paid_review_settings()->>'turnaround_hours')::int, 48);
  update public.paid_reviews set status = 'queued', paid_at = now(), due_at = now() + make_interval(hours => v_hours),
         transaction_id = coalesce(p_transaction, transaction_id)
   where id = p_id;
  insert into public.user_notifications(user_id, kind, title, body, link)
  select v.user_id, 'paid_review', left('Payment received: our lawyer will review "' || d.title || '"', 200),
         'We will update you here at each step: review, attestation and dispatch.', '/my-documents/' || v.document_id || '#lawyer-review'
    from public.generated_documents d where d.id = v.document_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v.user_id, 'paid_review.paid', 'paid_review', p_id::text, jsonb_build_object('price_minor', v.price_minor, 'tracker', p_tracker));
  return 'applied';
end $$;
revoke execute on function public.mark_paid_review_paid(uuid, text, text) from public, anon, authenticated;

-- ===================================================================
-- Staff: queue, start, refund
-- ===================================================================
create or replace function public.admin_list_paid_reviews(p_scope text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','legal_reviewer','support']::public.admin_role[]);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'price_minor', r.price_minor, 'provider', r.provider, 'note', r.note,
      'paid_at', r.paid_at, 'due_at', r.due_at, 'completed_at', r.completed_at, 'created_at', r.created_at,
      'status_reason', r.status_reason, 'attestation', r.attestation, 'posted', r.posted, 'price_breakdown', r.price_breakdown,
      'delivery', jsonb_build_object('name', r.delivery_name, 'phone', r.delivery_phone, 'address', r.delivery_address,
                                     'city', r.delivery_city, 'postcode', r.delivery_postcode),
      'reviewed_at', r.reviewed_at, 'attested_at', r.attested_at, 'dispatched_at', r.dispatched_at, 'delivered_at', r.delivered_at,
      'courier', r.courier, 'tracking_number', r.tracking_number,
      'document', jsonb_build_object('id', d.id, 'title', d.title, 'language', d.language),
      'customer', jsonb_build_object('id', r.user_id, 'name', p.full_name, 'email', u.email),
      'assigned', case when r.assigned_to is null then null else jsonb_build_object('id', r.assigned_to, 'name', ap.full_name) end,
      'decision', (select lr.decision from public.document_lawyer_reviews lr where lr.link_id = r.review_link_id)
    ) order by case r.status when 'in_review' then 0 when 'queued' then 1 when 'reviewed' then 2 when 'attested' then 3 when 'dispatched' then 4 else 5 end, r.due_at nulls last, r.created_at desc)
    from public.paid_reviews r
    join public.generated_documents d on d.id = r.document_id
    left join public.user_profiles p on p.id = r.user_id
    left join auth.users u on u.id = r.user_id
    left join public.user_profiles ap on ap.id = r.assigned_to
   where (p_scope = 'all' and r.status <> 'awaiting_payment')
      or (p_scope = 'open' and r.status in ('queued', 'in_review', 'reviewed', 'attested', 'dispatched'))
      or (p_scope = 'done' and r.status in ('delivered', 'completed', 'refunded'))), '[]'::jsonb);
end $$;
revoke execute on function public.admin_list_paid_reviews(text) from public, anon;
grant execute on function public.admin_list_paid_reviews(text) to authenticated;

-- A reviewer takes (or re-opens) an order. Returns what the server needs to open the editor.
create or replace function public.admin_start_paid_review(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.paid_reviews; v_uid uuid := auth.uid(); v_super boolean;
begin
  perform public.require_role(array['super_admin','legal_reviewer']::public.admin_role[]);
  v_super := public.has_admin_role(array['super_admin']::public.admin_role[]);
  select * into v from public.paid_reviews where id = p_id for update;
  if v.id is null then raise exception 'ORDER_MISSING'; end if;
  if v.status not in ('queued', 'in_review') then raise exception 'ORDER_NOT_OPEN'; end if;
  if v.status = 'in_review' and v.assigned_to is distinct from v_uid and not v_super then raise exception 'ASSIGNED_TO_SOMEONE_ELSE'; end if;
  if v.status = 'queued' or (v_super and v.assigned_to is distinct from v_uid) then
    update public.paid_reviews set status = 'in_review', assigned_to = v_uid, assigned_at = now() where id = p_id;
    perform public.audit('paid_review.started', 'paid_review', p_id::text, jsonb_build_object('previous', v.assigned_to));
  end if;
  return jsonb_build_object('id', v.id, 'document_id', v.document_id, 'user_id', v.user_id, 'note', v.note,
                            'review_link_id', v.review_link_id, 'due_at', v.due_at);
end $$;
revoke execute on function public.admin_start_paid_review(uuid) from public, anon;
grant execute on function public.admin_start_paid_review(uuid) to authenticated;

create or replace function public.admin_refund_paid_review(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.paid_reviews;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select * into v from public.paid_reviews where id = p_id for update;
  if v.id is null then raise exception 'ORDER_MISSING'; end if;
  if v.status not in ('queued', 'in_review', 'reviewed', 'attested') then raise exception 'ORDER_NOT_OPEN'; end if;
  update public.paid_reviews set status = 'refunded', status_reason = left(trim(p_reason), 300) where id = p_id;
  update public.document_review_links set revoked_at = now() where id = v.review_link_id and decided_at is null;
  insert into public.user_notifications(user_id, kind, title, body, link)
  select v.user_id, 'paid_review', left('Your paid review of "' || d.title || '" was cancelled and refunded', 200),
         left(trim(p_reason), 2000), '/my-documents/' || v.document_id
    from public.generated_documents d where d.id = v.document_id;
  perform public.audit('paid_review.refunded', 'paid_review', p_id::text, jsonb_build_object('reason', p_reason, 'price_minor', v.price_minor));
end $$;
revoke execute on function public.admin_refund_paid_review(uuid, text) from public, anon;
grant execute on function public.admin_refund_paid_review(uuid, text) to authenticated;

-- The reviewer's decision finishes the review step (attestation and posting follow).
create or replace function public.complete_paid_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Review only (no attestation, no post): the order is complete.
  update public.paid_reviews
     set status = case when attestation = 'none' and not posted then 'completed' else 'reviewed' end,
         reviewed_at = now(), completed_at = case when attestation = 'none' and not posted then now() end
   where review_link_id = new.link_id and status in ('queued', 'in_review');
  return new;
end $$;
drop trigger if exists trg_complete_paid_review on public.document_lawyer_reviews;
create trigger trg_complete_paid_review after insert on public.document_lawyer_reviews
  for each row execute function public.complete_paid_review();
revoke execute on function public.complete_paid_review() from public, anon, authenticated;

-- ===================================================================
-- Staff roles from Admin -> Users (so you can add legal reviewers)
-- ===================================================================
create or replace function public.admin_staff_roles(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','support']::public.admin_role[]);
  return coalesce((select jsonb_agg(jsonb_build_object('role', role, 'credentials', credentials, 'granted_at', granted_at) order by role)
                     from public.admin_users where user_id = p_user), '[]'::jsonb);
end $$;
revoke execute on function public.admin_staff_roles(uuid) from public, anon;
grant execute on function public.admin_staff_roles(uuid) to authenticated;

create or replace function public.admin_set_staff_role(p_user uuid, p_role public.admin_role, p_on boolean, p_credentials text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  if p_user = auth.uid() and p_role = 'super_admin' and not p_on then raise exception 'CANNOT_REMOVE_OWN_SUPER_ADMIN'; end if;
  if p_on then
    if p_role = 'legal_reviewer' and char_length(coalesce(trim(p_credentials), '')) <= 3 then raise exception 'CREDENTIALS_REQUIRED'; end if;
    insert into public.admin_users(user_id, role, credentials, granted_by)
    values (p_user, p_role, nullif(trim(coalesce(p_credentials, '')), ''), auth.uid())
    on conflict (user_id, role) do update set credentials = coalesce(excluded.credentials, public.admin_users.credentials);
  else
    delete from public.admin_users where user_id = p_user and role = p_role;
  end if;
  perform public.audit(case when p_on then 'staff_role.granted' else 'staff_role.removed' end, 'user', p_user::text,
                       jsonb_build_object('role', p_role));
end $$;
revoke execute on function public.admin_set_staff_role(uuid, public.admin_role, boolean, text) from public, anon;
grant execute on function public.admin_set_staff_role(uuid, public.admin_role, boolean, text) to authenticated;

-- ===================================================================
-- Staff record attestation, dispatch and delivery (in that order)
-- ===================================================================
create or replace function public.admin_advance_paid_review(p_id uuid, p_step text, p_courier text default null, p_tracking text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v public.paid_reviews; v_title text; v_msg text; v_body text;
begin
  perform public.require_role(array['super_admin','legal_reviewer','support']::public.admin_role[]);
  select * into v from public.paid_reviews where id = p_id for update;
  if v.id is null then raise exception 'ORDER_MISSING'; end if;
  select title into v_title from public.generated_documents where id = v.document_id;
  if p_step = 'attested' then
    if v.status <> 'reviewed' or v.attestation = 'none' then raise exception 'NOT_READY'; end if;
    update public.paid_reviews set status = 'attested', attested_at = now() where id = p_id;
    v_msg := 'Your document "' || v_title || '" has been attested';
    v_body := case v.attestation when 'gazetted' then 'Attested by a gazetted officer. ' else 'Attested by a notary public. ' end || 'It will be posted to you next.';
  elsif p_step = 'dispatched' then
    if not v.posted or v.status <> (case when v.attestation = 'none' then 'reviewed' else 'attested' end) then raise exception 'NOT_READY'; end if;
    if coalesce(trim(p_courier), '') = '' or coalesce(trim(p_tracking), '') = '' then raise exception 'TRACKING_REQUIRED'; end if;
    update public.paid_reviews set status = 'dispatched', dispatched_at = now(), courier = left(trim(p_courier), 60), tracking_number = left(trim(p_tracking), 60) where id = p_id;
    v_msg := 'Your document "' || v_title || '" is on its way';
    v_body := 'Sent by ' || trim(p_courier) || ', tracking number ' || trim(p_tracking) || '.';
  elsif p_step = 'delivered' then
    if v.status <> 'dispatched' then raise exception 'NOT_READY'; end if;
    update public.paid_reviews set status = 'delivered', delivered_at = now(), completed_at = now() where id = p_id;
    v_msg := 'Your document "' || v_title || '" has been delivered';
    v_body := 'Thank you for using QanoonDraft.';
  else
    raise exception 'BAD_STEP';
  end if;
  insert into public.user_notifications(user_id, kind, title, body, link)
  values (v.user_id, 'paid_review', left(v_msg, 200), left(v_body, 2000), '/my-documents/' || v.document_id);
  perform public.audit('paid_review.' || p_step, 'paid_review', p_id::text, jsonb_build_object('courier', p_courier, 'tracking', p_tracking));
end $$;
revoke execute on function public.admin_advance_paid_review(uuid, text, text, text) from public, anon;
grant execute on function public.admin_advance_paid_review(uuid, text, text, text) to authenticated;
