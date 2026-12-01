-- DECA Stage 5 | 0017 | customer workspace
-- No new tables. Fixes a privacy flaw, limits request spam, and adds three read functions so customers can see their
-- own bookings (including the professional's name after they are no longer listed) without any broader table access.

-- ---------- privacy fix: customers must not see a professional's DRAFT quotations ----------
drop policy if exists quote_read on public.quotations;
create policy quote_read on public.quotations for select using
  ((customer_id = auth.uid() and status <> 'draft') or public.owns_professional(professional_id) or public.is_admin());
drop policy if exists qitems_read on public.quotation_items;
create policy qitems_read on public.quotation_items for select using (exists
  (select 1 from public.quotations q where q.id = quotation_items.quotation_id
     and ((q.customer_id = auth.uid() and q.status <> 'draft') or public.owns_professional(q.professional_id) or public.is_admin())));
drop policy if exists qrev_read on public.quotation_revisions;
create policy qrev_read on public.quotation_revisions for select using (exists
  (select 1 from public.quotations q where q.id = quotation_revisions.quotation_id
     and ((q.customer_id = auth.uid() and q.status <> 'draft') or public.owns_professional(q.professional_id) or public.is_admin())));

-- ---------- request limits (replaces the 0006 definition) ----------
create or replace function public.request_quotation(p_professional uuid, p_service uuid, p_title text, p_description text,
  p_location uuid default null, p_address text default null, p_preferred_start timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; bid uuid;
begin
  if public.current_user_role() is distinct from 'customer' then raise exception 'customer account required'; end if;
  if not public.is_pro_public(p_professional) then raise exception 'professional is not available'; end if;
  if coalesce(trim(p_title), '') = '' or char_length(p_title) > 120 then raise exception 'give the job a short title'; end if;
  if char_length(coalesce(p_description, '')) > 2000 then raise exception 'the description is too long'; end if;
  if p_service is not null and not exists (select 1 from public.professional_services where id = p_service and professional_id = p_professional and is_active and deleted_at is null) then
    raise exception 'service does not belong to this professional'; end if;
  if (select count(*) from public.bookings where customer_id = auth.uid() and professional_id = p_professional and status in ('quotation_requested','awaiting_approval')) >= 3 then
    raise exception 'you already have open requests with this professional'; end if;
  if (select count(*) from public.bookings where customer_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'you have sent many requests today; please try again tomorrow'; end if;
  insert into public.conversations(customer_id, professional_id) values (auth.uid(), p_professional)
    on conflict (customer_id, professional_id) do update set last_message_at = now() returning id into cid;
  insert into public.bookings(customer_id, professional_id, service_id, conversation_id, status, title, description, location_id, address_text, scheduled_start)
    values (auth.uid(), p_professional, p_service, cid, 'quotation_requested', trim(p_title), p_description, p_location, p_address, p_preferred_start)
    returning id into bid;
  insert into public.booking_events(booking_id, actor_id, actor_role, from_status, to_status) values (bid, auth.uid(), 'customer', null, 'quotation_requested');
  return bid;
end $$;
revoke all on function public.request_quotation(uuid,uuid,text,text,uuid,text,timestamptz) from public, anon;
grant execute on function public.request_quotation(uuid,uuid,text,text,uuid,text,timestamptz) to authenticated, service_role;

-- ---------- customer dashboard (SECURITY INVOKER: RLS limits it to the caller's own bookings) ----------
create or replace function public.customer_dashboard() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'requests_open', count(*) filter (where status = 'quotation_requested'),
    'quotes_to_review', count(*) filter (where status = 'awaiting_approval'),
    'upcoming', count(*) filter (where status in ('confirmed','awaiting_payment','payment_secured','scheduled')),
    'in_progress', count(*) filter (where status = 'in_progress'),
    'to_confirm', count(*) filter (where status = 'awaiting_customer_confirmation'),
    'completed', count(*) filter (where status = 'completed'),
    'cancelled', count(*) filter (where status in ('cancelled','refunded')),
    'disputed', count(*) filter (where status = 'disputed'),
    'unreviewed', count(*) filter (where status = 'completed' and not exists (select 1 from public.reviews r where r.booking_id = b.id)),
    'saved', (select count(*) from public.saved_professionals where customer_id = auth.uid()))
  from public.bookings b where b.customer_id = auth.uid() $$;

-- ---------- the customer's bookings, with the professional's name even if they are no longer listed ----------
create or replace function public.customer_bookings(p_group text default 'active', p_limit int default 20, p_offset int default 0)
returns table (id uuid, reference text, status public.booking_status, title text, created_at timestamptz, scheduled_start timestamptz, agreed_amount_minor bigint, currency char(3),
  professional_name text, professional_slug text, professional_avatar text, quote_total_minor bigint, quote_status public.quotation_status, has_review boolean, has_dispute boolean, total_count bigint)
language sql stable security definer set search_path = public as $$
  select b.id, b.reference, b.status, b.title, b.created_at, b.scheduled_start, b.agreed_amount_minor, b.currency,
         pp.display_name, case when public.is_pro_public(pp.id) then pp.slug end, u.avatar_path,
         q.total_minor, q.status, exists (select 1 from public.reviews r where r.booking_id = b.id), exists (select 1 from public.disputes d where d.booking_id = b.id),
         count(*) over ()
    from public.bookings b
    join public.professional_profiles pp on pp.id = b.professional_id
    join public.profiles u on u.id = pp.user_id
    left join lateral (select x.total_minor, x.status from public.quotations x where x.booking_id = b.id and x.status <> 'draft' order by x.version desc limit 1) q on true
   where b.customer_id = auth.uid()
     and case when p_group = 'completed' then b.status = 'completed'
              when p_group = 'cancelled' then b.status in ('cancelled','refunded')
              when p_group = 'all' then true
              else b.status not in ('completed','cancelled','refunded') end
   order by b.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0) $$;

-- ---------- one booking in full: quotation, timeline, progress notes, dispute, review ----------
create or replace function public.customer_booking_detail(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.bookings; pp public.professional_profiles; q public.quotations;
begin
  select * into b from public.bookings where id = p_booking and customer_id = auth.uid();
  if b.id is null then return null; end if;
  select * into pp from public.professional_profiles where id = b.professional_id;
  select * into q from public.quotations where booking_id = b.id and status <> 'draft' order by version desc limit 1;   -- never a draft
  return jsonb_build_object(
    'booking', jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'title', b.title, 'description', b.description, 'address_text', b.address_text,
       'scheduled_start', b.scheduled_start, 'agreed_amount_minor', b.agreed_amount_minor, 'currency', b.currency, 'created_at', b.created_at, 'completed_at', b.completed_at,
       'cancel_reason', b.cancel_reason, 'cancelled_by', b.cancelled_by, 'conversation_id', b.conversation_id),
    'professional', jsonb_build_object('name', pp.display_name, 'slug', case when public.is_pro_public(pp.id) then pp.slug end, 'avatar_path', (select avatar_path from public.profiles where id = pp.user_id)),
    'quotation', case when q.id is null then null else jsonb_build_object('id', q.id, 'number', q.number, 'status', q.status, 'version', q.version, 'total_minor', q.total_minor, 'currency', q.currency,
       'valid_until', q.valid_until, 'job_description', q.job_description, 'scope_of_work', q.scope_of_work, 'terms', q.terms, 'estimated_completion_on', q.estimated_completion_on,
       'proposed_start', q.proposed_start, 'sent_at', q.sent_at,
       'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'description', i.description, 'quantity', i.quantity, 'unit_price_minor', i.unit_price_minor, 'amount_minor', i.amount_minor) order by i.kind, i.id) from public.quotation_items i where i.quotation_id = q.id), '[]'::jsonb)) end,
    'events', coalesce((select jsonb_agg(jsonb_build_object('from_status', e.from_status, 'to_status', e.to_status, 'actor_role', e.actor_role, 'note', e.note, 'created_at', e.created_at) order by e.created_at, e.id) from public.booking_events e where e.booking_id = b.id), '[]'::jsonb),
    'updates', coalesce((select jsonb_agg(jsonb_build_object('message', u.message, 'created_at', u.created_at) order by u.created_at) from public.job_updates u where u.booking_id = b.id), '[]'::jsonb),
    'dispute', (select jsonb_build_object('reference', d.reference, 'status', d.status, 'reason', d.reason, 'resolution_notes', case when d.status in ('resolved','rejected') then d.resolution_notes end, 'created_at', d.created_at)
                  from public.disputes d where d.booking_id = b.id order by d.created_at desc limit 1),
    'review', (select jsonb_build_object('rating_overall', r.rating_overall, 'body', r.body, 'created_at', r.created_at) from public.reviews r where r.booking_id = b.id));
end $$;

do $$ declare f text; begin
  foreach f in array array['customer_dashboard()','customer_bookings(text,int,int)','customer_booking_detail(uuid)']
  loop execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated, service_role', f); end loop;
end $$;
