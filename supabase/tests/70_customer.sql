-- Stage 5 customer workspace: own bookings only, no drafts, full detail, limits, review and dispute.
do $$
declare ad uuid := '00000000-0000-0000-0000-0000000000ad'; cu1 uuid := '00000000-0000-0000-0000-000000000d01'; cu2 uuid := '00000000-0000-0000-0000-000000000d02';
        pr1 uuid := '00000000-0000-0000-0000-000000000d11'; pr2 uuid := '00000000-0000-0000-0000-000000000d12';
        pl uuid; k1 uuid; k2 uuid; b1 uuid; b2 uuid; b3 uuid; b4 uuid; qt uuid; v text; r text; d jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  select id into pl from public.service_categories where slug = 'plumbing';
  insert into auth.users(id,email,raw_user_meta_data) values (cu1,'cu1@t','{"role":"customer","full_name":"Ife Bello"}'),(cu2,'cu2@t','{"role":"customer","full_name":"Other Cust"}'),
    (pr1,'cp1@t','{"role":"professional","full_name":"CW Pro One"}'),(pr2,'cp2@t','{"role":"professional","full_name":"CW Pro Two"}');
  insert into public.professional_profiles(user_id,slug,display_name,primary_category_id,verification_status,is_listed) values (pr1,'cw-pro-one','CW Pro One',pl,'approved',true),(pr2,'cw-pro-two','CW Pro Two',pl,'approved',true);
  select id into k1 from public.professional_profiles where user_id = pr1; select id into k2 from public.professional_profiles where user_id = pr2;
  insert into public.verification_applications(professional_id,status,submitted_at,reviewed_by,reviewed_at) values (k1,'approved',now(),ad,now()),(k2,'approved',now(),ad,now());

  b1 := t.val(cu1,'authenticated', format('select public.request_quotation(%L,null,''Leaking tap'',''Kitchen tap leaks'')', k1))::uuid;
  perform t.check('request: a customer can ask a listed professional', b1 is not null);
  perform t.check('request: a title is required', t.fails(t.try(cu1,'authenticated', format('select public.request_quotation(%L,null,'''','' x'')', k1))));
  perform t.check('request: professionals cannot request (customer account required)', t.fails(t.try(pr2,'authenticated', format('select public.request_quotation(%L,null,''x'',''y'')', k1))));
  perform t.check('request: at most three open requests with one professional', t.val(cu1,'authenticated', format('select public.request_quotation(%L,null,''Second'',''x'')', k1)) is not null
     and t.val(cu1,'authenticated', format('select public.request_quotation(%L,null,''Third'',''x'')', k1)) is not null and t.fails(t.try(cu1,'authenticated', format('select public.request_quotation(%L,null,''Fourth'',''x'')', k1))));
  perform t.check('dashboard: open requests are counted', t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''requests_open''') = '3');

  -- quotation drafts stay private until sent
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.quotations(booking_id,professional_id,customer_id) values (b1,k1,cu1) returning id into qt;
  perform t.try(pr1,'authenticated', format('insert into public.quotation_items(quotation_id,kind,description,quantity,unit_price_minor) values (%L,''labour'',''Replace washer'',1,1500000),(%L,''material'',''Washer'',2,100000)', qt, qt));
  perform t.check('privacy: a customer cannot see a draft quotation or its items', t.val(cu1,'authenticated','select count(*)::text from public.quotations') = '0' and t.val(cu1,'authenticated','select count(*)::text from public.quotation_items') = '0');
  perform t.check('privacy: the detail view shows no quotation while it is a draft', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''quotation'')::text', b1))) = 'null');
  perform t.check('privacy: the professional still sees their own draft', t.val(pr1,'authenticated','select count(*)::text from public.quotations') = '1');
  r := t.try(pr1,'authenticated', format('select public.send_quotation(%L)', qt)); perform t.check('quote: professional sends', r = 'ok');
  perform t.check('quote: once sent the customer can read it and its items', t.val(cu1,'authenticated','select count(*)::text from public.quotations') = '1' and t.val(cu1,'authenticated','select count(*)::text from public.quotation_items') = '2');
  d := t.val(cu1,'authenticated', format('select public.customer_booking_detail(%L)::text', b1))::jsonb;
  perform t.check('detail: shows the quotation with itemised amounts and total', (d -> 'quotation' ->> 'total_minor') = '1700000' and jsonb_array_length(d -> 'quotation' -> 'items') = 2 and (d -> 'booking' ->> 'status') = 'awaiting_approval');
  perform t.check('detail: shows the timeline', jsonb_array_length(d -> 'events') >= 3);
  perform t.check('dashboard: a quote to review', t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''quotes_to_review''') = '1');
  r := t.try(cu2,'authenticated', format('select public.approve_quotation(%L)', qt)); perform t.check('quote: another customer cannot approve it', t.fails(r));
  r := t.try(cu1,'authenticated', format('select public.approve_quotation(%L)', qt)); perform t.check('quote: the customer approves', r = 'ok');
  perform t.check('detail: booking is confirmed with the agreed amount', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''booking'' ->> ''agreed_amount_minor'')', b1))) = '1700000');

  -- progress to completion, then review and dispute
  perform t.try(pr1,'authenticated', format('select public.transition_booking(%L,''scheduled'')', b1)); perform t.try(pr1,'authenticated', format('select public.transition_booking(%L,''in_progress'')', b1));
  perform t.try(pr1,'authenticated', format('insert into public.job_updates(booking_id,author_id,message) values (%L,%L,''Washer replaced'')', b1, pr1));
  perform t.try(pr1,'authenticated', format('select public.transition_booking(%L,''awaiting_customer_confirmation'')', b1));
  perform t.check('dashboard: a job waiting for the customer to confirm', t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''to_confirm''') = '1');
  perform t.check('detail: progress notes are visible to the customer', (t.val(cu1,'authenticated', format('select jsonb_array_length(public.customer_booking_detail(%L) -> ''updates'')::text', b1))) = '1');
  perform t.check('review: not allowed before completion', t.fails(t.try(cu1,'authenticated', format('insert into public.reviews(booking_id,customer_id,professional_id,rating_overall) values (%L,%L,%L,5)', b1, cu1, k1))));
  perform t.check('complete: only the customer confirms', t.fails(t.try(pr1,'authenticated', format('select public.transition_booking(%L,''completed'')', b1))) and t.try(cu1,'authenticated', format('select public.transition_booking(%L,''completed'')', b1)) = 'ok');
  perform t.check('dashboard: a completed job waiting for a review', t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''unreviewed''') = '1');
  perform t.check('review: the customer reviews the completed job', t.try(cu1,'authenticated', format('insert into public.reviews(booking_id,customer_id,professional_id,rating_overall,rating_quality,body) values (%L,%L,%L,5,5,''Fixed quickly'')', b1, cu1, k1)) = 'ok');
  perform t.check('review: a second review is refused, and so is another customer', t.fails(t.try(cu1,'authenticated', format('insert into public.reviews(booking_id,customer_id,professional_id,rating_overall) values (%L,%L,%L,1)', b1, cu1, k1))) and t.fails(t.try(cu2,'authenticated', format('insert into public.reviews(booking_id,customer_id,professional_id,rating_overall) values (%L,%L,%L,1)', b1, cu2, k1))));
  perform t.check('review: appears in the detail and clears the unreviewed count', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''review'' ->> ''rating_overall'')', b1))) = '5' and t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''unreviewed''') = '0');
  perform t.check('complete: a completed booking cannot be cancelled by the customer', t.fails(t.try(cu1,'authenticated', format('select public.transition_booking(%L,''cancelled'')', b1))));
  perform t.check('dispute: the customer reports a problem', t.try(cu1,'authenticated', format('select public.raise_dispute(%L,''Leak returned'',''Dripping again'')', b1)) = 'ok');
  perform t.check('dispute: appears in the detail; the booking is disputed', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''dispute'' ->> ''status'')', b1))) = 'submitted' and (select status::text from public.bookings where id = b1) = 'disputed');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.disputes set resolution_notes = 'INTERNAL admin notes' where booking_id = b1;
  perform t.check('dispute: resolution notes stay hidden until the case is resolved', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''dispute'' ->> ''resolution_notes'')', b1))) is null);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.disputes set status = 'resolved', resolution_notes = 'Refund agreed' where booking_id = b1;
  perform t.check('dispute: notes show once resolved', (t.val(cu1,'authenticated', format('select (public.customer_booking_detail(%L) -> ''dispute'' ->> ''resolution_notes'')', b1))) = 'Refund agreed');

  -- lists, isolation, unlisted professional
  b3 := t.val(cu2,'authenticated', format('select public.request_quotation(%L,null,''Other job'',''x'')', k2))::uuid;
  perform t.check('list: groups bookings (active, completed, cancelled)', t.val(cu1,'authenticated','select count(*)::text from public.customer_bookings(''active'')') = '3'
     and t.val(cu1,'authenticated','select count(*)::text from public.customer_bookings(''completed'')') = '0' and t.val(cu1,'authenticated','select count(*)::text from public.customer_bookings(''all'')') = '3');
  perform t.check('list: includes the professional name and the latest quote', t.val(cu1,'authenticated','select professional_name || '':'' || coalesce(quote_total_minor::text, ''none'') from public.customer_bookings(''all'') where title = ''Leaking tap''') = 'CW Pro One:1700000');
  perform t.check('isolation: another customer sees only their own', t.val(cu2,'authenticated','select count(*)::text from public.customer_bookings(''all'')') = '1'
     and t.val(cu2,'authenticated', format('select coalesce(public.customer_booking_detail(%L)::text, ''null'')', b1)) = 'null');
  perform t.check('isolation: professionals and anonymous visitors get nothing', t.val(pr1,'authenticated','select count(*)::text from public.customer_bookings(''all'')') = '0' and t.fails(t.try(null,'anon','select * from public.customer_bookings()')) and t.fails(t.try(null,'anon','select public.customer_dashboard()')));
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.profiles set status = 'suspended' where id = pr1;
  perform t.check('unlisted: the customer still sees the professional name, with no public link', t.val(cu1,'authenticated','select professional_name || '':'' || coalesce(professional_slug, ''no-link'') from public.customer_bookings(''all'') where title = ''Leaking tap''') = 'CW Pro One:no-link');
  perform t.check('unlisted: a suspended professional cannot be newly requested', t.fails(t.try(cu2,'authenticated', format('select public.request_quotation(%L,null,''x'',''y'')', k1))));
  -- cancelling an open request
  b4 := t.val(cu2,'authenticated', format('select public.request_quotation(%L,null,''Cancel me'',''x'')', k2))::uuid;
  perform t.check('cancel: the customer can cancel an open request with a reason', t.try(cu2,'authenticated', format('select public.transition_booking(%L,''cancelled'',''Changed my mind'')', b4)) = 'ok' and t.val(cu2,'authenticated','select count(*)::text from public.customer_bookings(''cancelled'')') = '1');
  -- saved professionals
  perform t.check('saved: a customer saves and sees only their own', t.try(cu1,'authenticated', format('insert into public.saved_professionals(customer_id,professional_id) values (%L,%L)', cu1, k2)) = 'ok' and t.val(cu2,'authenticated','select count(*)::text from public.saved_professionals') = '0' and t.val(cu1,'authenticated','select public.customer_dashboard() ->> ''saved''') = '1');
  perform t.check('saved: nobody can save on behalf of another customer', t.fails(t.try(cu2,'authenticated', format('insert into public.saved_professionals(customer_id,professional_id) values (%L,%L)', cu1, k1))));
end $$;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t.results;
select label as failed_check from t.results where not ok;
do $$ begin if exists (select 1 from t.results where not ok) then raise exception 'database tests failed'; end if; end $$;
