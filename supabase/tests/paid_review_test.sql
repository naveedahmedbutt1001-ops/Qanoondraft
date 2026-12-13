-- Paid review by our lawyers (0011). Runs after plans_ai_test.sql on the library database
-- (reuses its users: aa01 super admin, bb02 subscriber with a generated document "ok").
\set ON_ERROR_STOP on
set client_min_messages = notice;

insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000ee05', 'reviewer@example.test', '{"full_name":"Adv. Reviewer"}'),
  ('00000000-0000-0000-0000-00000000ee06', 'reviewer2@example.test', '{"full_name":"Adv. Second"}');
insert into public.admin_users(user_id, role, credentials) values
  ('00000000-0000-0000-0000-00000000ee05', 'legal_reviewer', 'Advocate High Court'),
  ('00000000-0000-0000-0000-00000000ee06', 'legal_reviewer', 'Advocate High Court');

create temp table pr as select id as doc from public.generated_documents where title = 'ok' limit 1;
grant select on pr to authenticated, anon;

do $$ begin
  assert (public.paid_review_settings()->>'review_minor')::int + (public.paid_review_settings()->>'notary_minor')::int
       + (public.paid_review_settings()->>'delivery_minor')::int = 150000, 'default package PKR 1,500';
  assert (public.paid_review_settings()->>'enabled')::boolean, 'enabled by default';
  raise notice 'PASS default settings: review 500 + attestation 500 + delivery 500 = PKR 1,500, 48 hours';
end $$;

-- Server creates an order (service role); a second open order for the same document is refused
do $$ declare o uuid; r text; begin
  begin
    insert into public.paid_reviews(user_id, document_id, price_minor, provider, provider_tracker, attestation, posted)
    values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 150000, 'safepay', 'track_x', 'notary', false);
    raise exception 'FAIL attestation without posting';
  exception when check_violation then null; end;
  begin
    insert into public.paid_reviews(user_id, document_id, price_minor, provider, provider_tracker, attestation, posted)
    values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 150000, 'safepay', 'track_x', 'notary', true);
    raise exception 'FAIL posting without an address';
  exception when check_violation then null; end;
  insert into public.paid_reviews(user_id, document_id, price_minor, price_breakdown, provider, provider_tracker, note, attestation, posted,
                                  delivery_name, delivery_phone, delivery_address, delivery_city, delivery_postcode)
  values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 150000, '{"review":50000,"attestation":50000,"delivery":50000}', 'safepay', 'track_test_1',
          'Check the witnesses', 'notary', true, 'Sample Name', '0300 1234567', 'House 1, Street 2, Model Town', 'Lahore', '54000')
  returning id into o;
  begin
    insert into public.paid_reviews(user_id, document_id, price_minor, provider, provider_tracker)
    values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 50000, 'safepay', 'track_test_2');
    raise exception 'FAIL two open orders';
  exception when unique_violation then null; end;

  r := public.mark_paid_review_paid(o, 'track_other', 'txn');
  assert r = 'mismatch', 'wrong tracker: ' || r;
  assert (select status from public.paid_reviews where id = o) = 'awaiting_payment';
  r := public.mark_paid_review_paid(o, 'track_test_1', 'txn_1');
  assert r = 'applied', r;
  assert public.mark_paid_review_paid(o, 'track_test_1', 'txn_1') = 'duplicate';
  assert (select status = 'queued' and due_at between now() + interval '47 hours' and now() + interval '49 hours' from public.paid_reviews where id = o), 'queued, due in 48h';
  assert exists (select 1 from public.user_notifications where user_id = '00000000-0000-0000-0000-00000000bb02' and kind = 'paid_review'), 'customer notified';
  raise notice 'PASS payment confirmation needs the matching tracker, is idempotent, queues with a due time and notifies';
end $$;

-- API roles can't confirm payments or write orders
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000bb02';
do $$ begin
  begin perform public.mark_paid_review_paid((select id from public.paid_reviews limit 1), 'track_test_1', 'x'); raise exception 'FAIL user confirmed payment';
  exception when insufficient_privilege then null; end;
  begin update public.paid_reviews set status = 'completed'; raise exception 'FAIL user edited order';
  exception when insufficient_privilege then null; end;
  begin insert into public.paid_reviews(user_id, document_id, price_minor, provider) values (auth.uid(), (select doc from pr), 0, 'complimentary'); raise exception 'FAIL user created order';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.paid_reviews) = 1, 'owner sees own order';
  begin perform public.admin_list_paid_reviews('open'); raise exception 'FAIL user listed queue';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_start_paid_review((select id from public.paid_reviews limit 1)); raise exception 'FAIL user started review';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS customers can read their order but not change it, confirm payment or see the queue';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee99';
do $$ begin
  assert (select count(*) from public.paid_reviews) = 0, 'other users see nothing';
  raise notice 'PASS other users cannot see orders';
end $$;

-- Reviewer takes the order; a second reviewer can't take it over; super admin can
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee05';
do $$ declare q jsonb; s jsonb; begin
  q := public.admin_list_paid_reviews('open');
  assert jsonb_array_length(q) = 1, 'queue: ' || q::text;
  assert q->0->>'attestation' = 'notary' and (q->0->>'posted')::boolean and q->0->'delivery'->>'city' = 'Lahore', 'reviewer sees the package and address';
  assert q->0->>'note' = 'Check the witnesses';
  s := public.admin_start_paid_review((q->0->>'id')::uuid);
  assert s->>'document_id' = (select doc::text from pr);
  assert (select status = 'in_review' and assigned_to = auth.uid() from public.paid_reviews where id = (q->0->>'id')::uuid);
  perform public.admin_start_paid_review((q->0->>'id')::uuid);   -- re-opening own order is fine
  raise notice 'PASS a reviewer sees the queue and starts an order';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee06';
do $$ begin
  begin perform public.admin_start_paid_review((select id from public.paid_reviews limit 1)); raise exception 'FAIL took over';
  exception when others then if sqlerrm not like '%ASSIGNED_TO_SOMEONE_ELSE%' then raise; end if; end;
  begin perform public.admin_save_paid_review_settings('{}'::jsonb); raise exception 'FAIL reviewer changed price';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_refund_paid_review((select id from public.paid_reviews limit 1), 'x'); raise exception 'FAIL reviewer refunded';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS another reviewer cannot take it over, change the price or refund';
end $$;
reset role;

-- The decision on the order's review link completes it
do $$ declare o uuid; l uuid; begin
  select id into o from public.paid_reviews limit 1;
  insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, expires_at, paid_review)
  values ((select doc from pr), '00000000-0000-0000-0000-00000000bb02', 'hash-paid-1', 'QanoonDraft legal team', 'reviewer@example.test', now() + interval '14 days', true)
  returning id into l;
  update public.paid_reviews set review_link_id = l where id = o;
  insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision, comments)
  values (l, (select doc from pr), 'Adv. Reviewer', 'approved', null);
  assert (select status = 'reviewed' and reviewed_at is not null from public.paid_reviews where id = o), 'reviewed by decision';
  raise notice 'PASS the reviewer''s decision finishes the review step';
end $$;

-- Attestation, dispatch and delivery, in order, each notifying the customer
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee05';
do $$ declare o uuid; n int; begin
  select id into o from public.paid_reviews where provider_tracker = 'track_test_1';
  select count(*) into n from public.user_notifications;
  begin perform public.admin_advance_paid_review(o, 'delivered'); raise exception 'FAIL skipped steps';
  exception when others then if sqlerrm not like '%NOT_READY%' then raise; end if; end;
  perform public.admin_advance_paid_review(o, 'attested');
  begin perform public.admin_advance_paid_review(o, 'dispatched', 'TCS', ''); raise exception 'FAIL dispatch without tracking';
  exception when others then if sqlerrm not like '%TRACKING_REQUIRED%' then raise; end if; end;
  perform public.admin_advance_paid_review(o, 'dispatched', 'TCS', 'TCS-123456');
  perform public.admin_advance_paid_review(o, 'delivered');
  raise notice 'PASS staff record attestation, dispatch (with tracking) and delivery in order';
end $$;
reset role;
do $$ declare o uuid; begin
  select id into o from public.paid_reviews where provider_tracker = 'track_test_1';
  assert (select status = 'delivered' and tracking_number = 'TCS-123456' and attested_at is not null from public.paid_reviews where id = o);
  assert (select count(*) from public.user_notifications where kind = 'paid_review' and (title like '%attested%' or title like '%on its way%' or title like '%delivered%')) = 3, 'customer notified at each step';
  raise notice 'PASS the customer is notified at each step';
end $$;

-- Review only (no attestation, no post): the decision completes the order
do $$ declare o uuid; l uuid; begin
  insert into public.paid_reviews(user_id, document_id, price_minor, provider, provider_tracker)
  values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 50000, 'safepay', 'track_review_only') returning id into o;
  perform public.mark_paid_review_paid(o, 'track_review_only', 't');
  insert into public.document_review_links(document_id, user_id, token_hash, lawyer_name, lawyer_email, expires_at, paid_review)
  values ((select doc from pr), '00000000-0000-0000-0000-00000000bb02', 'hash-paid-2', 'QanoonDraft legal team', 'reviewer@example.test', now() + interval '14 days', true)
  returning id into l;
  update public.paid_reviews set review_link_id = l, status = 'in_review' where id = o;
  insert into public.document_lawyer_reviews(link_id, document_id, lawyer_name, decision, comments) values (l, (select doc from pr), 'Adv. Reviewer', 'approved', null);
  assert (select status = 'completed' from public.paid_reviews where id = o), 'review-only completes';
  raise notice 'PASS a review-only order completes with the decision';
end $$;

-- Super admin: settings and refunds
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ declare o uuid; begin
  perform public.admin_save_paid_review_settings('{"enabled":true,"review_minor":70000,"notary_enabled":true,"notary_minor":60000,"gazetted_enabled":false,"gazetted_minor":0,"delivery_enabled":true,"delivery_minor":40000,"stamp_included_minor":30000,"turnaround_hours":24,"turnaround_text":"24 hours","delivery_text":"3–5 working days"}');
  assert (public.paid_review_settings()->>'review_minor')::int = 70000 and (public.paid_review_settings()->>'gazetted_enabled')::boolean = false;
  begin perform public.admin_save_paid_review_settings('{"enabled":true,"review_minor":50,"notary_minor":0,"gazetted_minor":0,"delivery_minor":0,"stamp_included_minor":0,"turnaround_hours":24,"turnaround_text":"x","delivery_text":"x"}'); raise exception 'FAIL tiny price';
  exception when others then if sqlerrm not like '%PRICE_OUT_OF_RANGE%' then raise; end if; end;
  begin perform public.admin_save_paid_review_settings('{"enabled":true,"review_minor":50000,"notary_enabled":true,"notary_minor":0,"gazetted_minor":0,"delivery_enabled":false,"delivery_minor":0,"stamp_included_minor":0,"turnaround_hours":24,"turnaround_text":"x","delivery_text":"x"}'); raise exception 'FAIL attestation without delivery';
  exception when others then if sqlerrm not like '%ATTESTATION_NEEDS_DELIVERY%' then raise; end if; end;
  assert jsonb_array_length(public.admin_list_paid_reviews('done')) = 2;
  raise notice 'PASS super admin changes price and turnaround';
end $$;
reset role;
do $$ declare o uuid; begin
  insert into public.paid_reviews(user_id, document_id, price_minor, provider, provider_tracker)
  values ('00000000-0000-0000-0000-00000000bb02', (select doc from pr), 70000, 'safepay', 'track_test_3') returning id into o;
  perform public.mark_paid_review_paid(o, 'track_test_3', 't3');
  assert (select due_at < now() + interval '25 hours' from public.paid_reviews where id = o), 'new turnaround used';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ declare o uuid; begin
  select id into o from public.paid_reviews where provider_tracker = 'track_test_3';
  begin perform public.admin_refund_paid_review(o, ''); raise exception 'FAIL refund without reason';
  exception when others then if sqlerrm not like '%REASON_REQUIRED%' then raise; end if; end;
  perform public.admin_refund_paid_review(o, 'Document outside our review scope');
  raise notice 'PASS super admin refunds with a reason';
end $$;
reset role;
do $$ begin
  assert (select status from public.paid_reviews where provider_tracker = 'track_test_3') = 'refunded';
  assert exists (select 1 from public.user_notifications where kind = 'paid_review' and title like '%refunded%'), 'customer told about refund';
  raise notice 'PASS refunds notify the customer';
end $$;
set role anon;
do $$ begin
  assert (public.paid_review_settings()->>'review_minor')::int = 70000, 'visitors read the prices';
  begin perform public.admin_list_paid_reviews('open'); raise exception 'FAIL anon listed';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS visitors read the price only';
end $$;
reset role;

-- Staff roles from Admin -> Users
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ begin
  begin perform public.admin_set_staff_role('00000000-0000-0000-0000-00000000bb02', 'legal_reviewer', true, ''); raise exception 'FAIL reviewer without credentials';
  exception when others then if sqlerrm not like '%CREDENTIALS_REQUIRED%' then raise; end if; end;
  perform public.admin_set_staff_role('00000000-0000-0000-0000-00000000bb02', 'legal_reviewer', true, 'Advocate, LHC');
  assert public.admin_staff_roles('00000000-0000-0000-0000-00000000bb02')->0->>'role' = 'legal_reviewer';
  perform public.admin_set_staff_role('00000000-0000-0000-0000-00000000bb02', 'legal_reviewer', false);
  assert jsonb_array_length(public.admin_staff_roles('00000000-0000-0000-0000-00000000bb02')) = 0;
  begin perform public.admin_set_staff_role(auth.uid(), 'super_admin', false); raise exception 'FAIL removed own super admin';
  exception when others then if sqlerrm not like '%CANNOT_REMOVE_OWN_SUPER_ADMIN%' then raise; end if; end;
  raise notice 'PASS super admin adds and removes legal reviewers (credentials required) but not their own super admin role';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee05';
do $$ begin
  begin perform public.admin_set_staff_role('00000000-0000-0000-0000-00000000ee05', 'super_admin', true); raise exception 'FAIL reviewer promoted self';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS reviewers cannot change roles';
end $$;
reset role;

-- 0012: ID documents and stamp value
do $$ declare o uuid; begin
  assert (public.paid_review_settings()->>'stamp_included_minor')::int = 30000 or (public.paid_review_settings() ? 'stamp_included_minor') = false, 'stamp included default';
  select id into o from public.paid_reviews where provider_tracker = 'track_test_1';
  begin insert into public.paid_review_ids(order_id, person_name, id_type, front_path) values (o, 'Sample Name', 'cnic', 'ids/x/front.jpg'); raise exception 'FAIL CNIC without back';
  exception when check_violation then null; end;
  insert into public.paid_review_ids(order_id, person_name, id_type, front_path, back_path) values (o, 'Sample Name', 'cnic', 'ids/x/front.jpg', 'ids/x/back.jpg');
  insert into public.paid_review_ids(order_id, person_name, id_type, front_path) values (o, 'Overseas Party', 'passport', 'ids/x/pp.jpg');
  raise notice 'PASS ID documents: CNIC/NICOP need both sides, a passport page is enough';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000bb02';
do $$ declare n int; begin
  assert (select count(*) from public.paid_review_ids) = 2, 'owner sees their IDs';
  begin insert into public.paid_review_ids(order_id, person_name, id_type, front_path) values ((select id from public.paid_reviews limit 1), 'X Y', 'passport', 'p'); raise exception 'FAIL user wrote IDs';
  exception when insufficient_privilege then null; end;
  update public.legal_documents set stamp_paper_minor = 0;
  get diagnostics n = row_count;
  assert n = 0, 'FAIL user set stamp value';
  raise notice 'PASS customers read but cannot write ID records or stamp values';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee99';
do $$ begin
  assert (select count(*) from public.paid_review_ids) = 0, 'others see no IDs';
  raise notice 'PASS other users cannot see ID documents';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000ee05';
do $$ declare q jsonb; begin
  q := public.admin_list_paid_reviews('done');
  assert exists (select 1 from jsonb_array_elements(q) e where jsonb_array_length(e->'ids') = 2), 'staff see the IDs on the order';
  raise notice 'PASS staff see the ID documents on the order';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ begin
  perform public.admin_save_paid_review_settings('{"enabled":true,"review_minor":50000,"notary_enabled":true,"notary_minor":50000,"gazetted_enabled":true,"gazetted_minor":50000,"delivery_enabled":true,"delivery_minor":50000,"stamp_included_minor":30000,"turnaround_hours":48,"turnaround_text":"24–48 hours","delivery_text":"3–5 working days"}');
  assert (public.paid_review_settings()->>'stamp_included_minor')::int = 30000;
  raise notice 'PASS super admin sets the included stamp value';
end $$;
reset role;
