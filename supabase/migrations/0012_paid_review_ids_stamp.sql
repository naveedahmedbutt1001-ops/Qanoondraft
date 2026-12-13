-- 0012: For the "our lawyer + attestation + post" package:
--   * ID cards of every person in the document (CNIC front and back, NICOP or passport),
--     uploaded with the request; files live in the private documents bucket and are
--     readable only by the customer and staff (through the server).
--   * Stamp paper: the package includes stamp paper up to a set value (default PKR 300).
--     Each document can carry the stamp value it needs (Admin -> Categories & documents);
--     anything above the included value is added to the price.
-- Safe to re-run.

alter table public.legal_documents add column if not exists stamp_paper_minor integer
  check (stamp_paper_minor is null or stamp_paper_minor between 0 and 100000000);   -- paisa; null = within the included value

alter table public.paid_reviews add column if not exists stamp_paper_minor integer not null default 0 check (stamp_paper_minor >= 0);

create table if not exists public.paid_review_ids (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.paid_reviews(id) on delete cascade,
  person_name text not null check (char_length(person_name) between 2 and 120),
  id_type     text not null check (id_type in ('cnic', 'nicop', 'passport')),
  front_path  text not null,
  back_path   text,
  created_at  timestamptz not null default now(),
  -- CNIC and NICOP have two sides; a passport's photo page is enough.
  constraint id_back_needed check (id_type = 'passport' or back_path is not null)
);
create index if not exists paid_review_ids_order_idx on public.paid_review_ids(order_id);
alter table public.paid_review_ids enable row level security;
drop policy if exists paid_review_ids_owner_read on public.paid_review_ids;
create policy paid_review_ids_owner_read on public.paid_review_ids for select
  using (exists (select 1 from public.paid_reviews r where r.id = order_id and r.user_id = auth.uid()));
drop policy if exists paid_review_ids_staff_read on public.paid_review_ids;
create policy paid_review_ids_staff_read on public.paid_review_ids for select
  using (public.has_admin_role(array['super_admin','legal_reviewer','support']::public.admin_role[]));
revoke insert, update, delete, truncate on public.paid_review_ids from anon, authenticated;

-- Included stamp value is part of the paid-review settings (default PKR 300).
update public.system_settings set value = value || '{"stamp_included_minor": 30000}'::jsonb
 where key = 'paid_review' and not (value ? 'stamp_included_minor');

create or replace function public.admin_save_paid_review_settings(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare k text; v jsonb;
begin
  perform public.require_role(array['super_admin']::public.admin_role[]);
  foreach k in array array['review_minor', 'notary_minor', 'gazetted_minor', 'delivery_minor', 'stamp_included_minor'] loop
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
    'stamp_included_minor', (p->>'stamp_included_minor')::int,
    'turnaround_hours', (p->>'turnaround_hours')::int, 'turnaround_text', trim(p->>'turnaround_text'), 'delivery_text', trim(p->>'delivery_text'));
  insert into public.system_settings(key, value, updated_by, updated_at) values ('paid_review', v, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform public.audit('paid_review.settings_saved', 'system_setting', 'paid_review', v);
end $$;
revoke execute on function public.admin_save_paid_review_settings(jsonb) from public, anon;
grant execute on function public.admin_save_paid_review_settings(jsonb) to authenticated;

-- Staff queue: add the stamp value and the ID documents.
create or replace function public.admin_list_paid_reviews(p_scope text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_role(array['super_admin','legal_reviewer','support']::public.admin_role[]);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'price_minor', r.price_minor, 'provider', r.provider, 'note', r.note,
      'paid_at', r.paid_at, 'due_at', r.due_at, 'completed_at', r.completed_at, 'created_at', r.created_at,
      'status_reason', r.status_reason, 'attestation', r.attestation, 'posted', r.posted, 'price_breakdown', r.price_breakdown,
      'stamp_paper_minor', r.stamp_paper_minor,
      'delivery', jsonb_build_object('name', r.delivery_name, 'phone', r.delivery_phone, 'address', r.delivery_address,
                                     'city', r.delivery_city, 'postcode', r.delivery_postcode),
      'reviewed_at', r.reviewed_at, 'attested_at', r.attested_at, 'dispatched_at', r.dispatched_at, 'delivered_at', r.delivered_at,
      'courier', r.courier, 'tracking_number', r.tracking_number,
      'ids', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.person_name, 'type', i.id_type, 'back', i.back_path is not null) order by i.created_at)
                         from public.paid_review_ids i where i.order_id = r.id), '[]'::jsonb),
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
