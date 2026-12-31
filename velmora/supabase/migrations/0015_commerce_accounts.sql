-- 0015: commerce and customer accounts. Adds and re-keys; deletes no orders, customers or addresses.
-- BACK UP FIRST (tools/backup.sh). See docs/BACKUP-AND-RECOVERY.md.
create function public.bd_phone(p text) returns text language sql immutable set search_path = '' as
  $$ select right(regexp_replace(coalesce(p,''), '[^0-9]', '', 'g'), 11) $$;

-- registered customers: customers.id becomes the Auth user UUID; the old ID is kept for reference
create table public.customer_id_history (old_id uuid primary key, new_id uuid not null, changed_at timestamptz not null default now());
do $$ declare t text; c text; begin
  for t, c in select conrelid::regclass::text, conname from pg_constraint
    where confrelid = 'public.customers'::regclass and contype = 'f' loop
    execute format('alter table %s drop constraint %I', t, c);
  end loop;
end $$;
alter table public.orders add constraint orders_customer_fk foreign key (customer_id) references public.customers(id) on update cascade on delete restrict;
alter table public.customer_addresses add constraint addresses_customer_fk foreign key (customer_id) references public.customers(id) on update cascade on delete cascade;
alter table public.customer_notes add constraint notes_customer_fk foreign key (customer_id) references public.customers(id) on update cascade on delete cascade;
insert into public.customer_id_history (old_id, new_id) select id, user_id from public.customers where user_id is not null and id <> user_id;
update public.customers set id = user_id where user_id is not null and id <> user_id;
alter table public.customers add constraint registered_id_is_auth_uuid check (user_id is null or id = user_id);

-- email and phone are separate, optional contact fields (room for mobile OTP later)
alter table public.customers alter column email drop not null,
  add column locale text not null default 'en' check (locale in ('en','bn')),
  add column deletion_requested_at timestamptz;
drop index public.customers_one_guest_per_email;          -- email no longer identifies a person
create index on public.customers (email);
grant update (locale, deletion_requested_at) on public.customers to authenticated;

create table public.order_links (                          -- every guest order attached to an account
  order_id uuid primary key references public.orders(id) on delete cascade,
  from_customer uuid not null, to_customer uuid not null, linked_at timestamptz not null default now());
create table public.blocked_phones (phone text primary key check (phone ~ '^01[0-9]{9}$'), reason text not null default '', created_at timestamptz not null default now());
create table public.rate_limits (key text primary key, window_start timestamptz not null default now(), hits int not null default 1);
alter table public.store_settings
  add column email_delivery boolean not null default false,    -- turn on only after a real test email arrives
  add column business_name text not null default 'VELMORA', add column business_address text not null default '',
  add column business_phone text not null default '';

alter table public.customer_id_history enable row level security;
alter table public.order_links enable row level security;
alter table public.rate_limits enable row level security;
alter table public.blocked_phones enable row level security;
revoke all on public.customer_id_history, public.order_links, public.rate_limits, public.blocked_phones from anon, authenticated;
grant select on public.order_links, public.customer_id_history to authenticated;
create policy admin_read on public.order_links for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.customer_id_history for select to authenticated using ((select public.is_admin()));
grant select, insert, delete on public.blocked_phones to authenticated;
create policy admin_all on public.blocked_phones for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant insert on public.order_events to authenticated;
create policy admin_note on public.order_events for insert to authenticated with check ((select public.is_admin()) and status is null);

create function public.hit_limit(p_key text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.rate_limits (key) values (p_key) on conflict (key) do update set
    hits = case when public.rate_limits.window_start < now() - make_interval(secs => p_seconds) then 1 else public.rate_limits.hits + 1 end,
    window_start = case when public.rate_limits.window_start < now() - make_interval(secs => p_seconds) then now() else public.rate_limits.window_start end
  returning hits into n;
  return n <= p_max;
end $$;

create function public.refuse_blocked_phone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.blocked_phones where phone = public.bd_phone(new.phone)) then raise exception 'order cannot be placed'; end if;
  return new;
end $$;
create trigger blocked_phone before insert on public.orders for each row execute function public.refuse_blocked_phone();

create function public.get_cart(p_cart uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('variantId', v.id, 'productId', p.id, 'name', p.name, 'i18n', p.i18n, 'qty', ci.quantity,
    'price', pr.price_minor, 'available', coalesce(p.is_enabled and v.is_active and public.is_live_product(p.id) and i.on_hand - i.reserved >= ci.quantity, false),
    'label', coalesce((select string_agg(o.label, ' / ') from public.variant_option_values x join public.option_values o on o.id = x.option_value_id where x.variant_id = v.id), ''))
    order by p.name, v.sku), '[]')
  from public.cart_items ci join public.product_variants v on v.id = ci.variant_id join public.products p on p.id = v.product_id
  left join public.variant_prices pr on pr.variant_id = v.id left join public.inventory i on i.variant_id = v.id
  where ci.cart_id = p_cart;
$$;

create or replace function public.place_order(p_cart uuid, p_provider text, p_method uuid, p_contact jsonb,
  p_address jsonb, p_coupon text, p_idempotency uuid, p_expected_total bigint, p_user uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; o public.orders; cust uuid; l jsonb; mail text := lower(trim(p_contact->>'email')); offline boolean;
begin
  perform 1 from public.carts where id = p_cart for update;      -- stops double submits
  if not found then raise exception 'cart not found'; end if;
  select * into o from public.orders where idempotency_key = p_idempotency and cart_id = p_cart;
  if o.id is null then
    if p_provider is null or p_method is null then raise exception 'choose delivery and payment'; end if;
    if coalesce(mail,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(p_contact->>'phone','') !~ '^(\+?88)?01[3-9][0-9]{8}$'
       or coalesce(trim(p_contact->>'fullName'),'') = '' or coalesce(trim(p_address->>'line1'),'') = ''
       or coalesce(p_address->>'district','') = '' then
      raise exception 'contact and address are incomplete';
    end if;
    perform 1 from public.coupons where code = upper(trim(p_coupon)) for update;   -- enforces usage limits
    q := public.quote_cart(p_cart, p_method, p_address->>'district', p_coupon, mail, p_provider);
    if (q->>'total')::bigint <> p_expected_total then raise exception 'prices changed, please review your order'; end if;

    for l in select value from jsonb_array_elements(q->'lines') order by value->>'variantId' loop
      update public.inventory set reserved = reserved + (l->>'quantity')::int
        where variant_id = (l->>'variantId')::uuid and on_hand - reserved >= (l->>'quantity')::int;
      if not found then raise exception 'not enough stock for %', l->>'name'; end if;
    end loop;

    if p_user is not null then            -- registered: the Auth user UUID is the customer ID
      insert into public.customers (id, user_id, email, full_name, phone)
        values (p_user, p_user, mail, p_contact->>'fullName', p_contact->>'phone')
        on conflict (id) do update set phone = coalesce(public.customers.phone, excluded.phone) returning id into cust;
    else                                  -- guest: reuse a record only when BOTH email and mobile match
      select id into cust from public.customers where user_id is null and email = mail
        and public.bd_phone(phone) = public.bd_phone(p_contact->>'phone') order by created_at limit 1;
      if cust is null then
        insert into public.customers (email, full_name, phone)
          values (mail, p_contact->>'fullName', p_contact->>'phone') returning id into cust;
      end if;
    end if;

    select kind = 'offline' into offline from public.payment_providers where code = p_provider;
    insert into public.orders (idempotency_key, cart_id, customer_id, email, phone, full_name, shipping_address,
      tax_label, prices_include_tax, currency, payment_method, shipping_method_id, shipping_method_name, coupon_code, subtotal_minor,
      discount_minor, shipping_minor, fee_minor, tax_minor, tax_added_minor, total_minor, expires_at)
    values (p_idempotency, p_cart, cust, mail, p_contact->>'phone', p_contact->>'fullName', p_address,
      q->>'taxLabel', (q->>'pricesIncludeTax')::boolean, q->>'currency', p_provider, p_method, q->>'shippingMethod', q->>'coupon', (q->>'subtotal')::bigint,
      (q->>'discount')::bigint, (q->>'shipping')::bigint, (q->>'fee')::bigint, (q->>'tax')::bigint, (q->>'taxAdded')::bigint,
      (q->>'total')::bigint, case when offline then null else now() + interval '30 minutes' end)
    returning * into o;

    insert into public.order_items (order_id, variant_id, product_name, variant_label, sku, unit_price_minor, quantity, line_total_minor, tax_rate_bps)
    select o.id, (x->>'variantId')::uuid, x->>'name', x->>'label', x->>'sku', (x->>'unitPrice')::bigint,
           (x->>'quantity')::int, (x->>'lineTotal')::bigint, (q->>'taxRate')::int from jsonb_array_elements(q->'lines') x;
    insert into public.coupon_redemptions select o.id, id, mail from public.coupons where code = q->>'coupon';
    insert into public.order_events (order_id, status, note) values (o.id, 'pending', 'order placed');
    if offline then
      delete from public.cart_items where cart_id = p_cart;
      insert into public.email_outbox (order_id, template) values (o.id, 'order_received');
    end if;
  end if;
  return jsonb_build_object('orderId', o.id, 'orderNumber', o.order_number, 'accessToken', o.access_token,
                            'total', o.total_minor, 'currency', o.currency);
end $$;

-- a verified account gets its profile; nothing is linked automatically
create or replace function public.claim_customer() returns uuid language plpgsql security definer set search_path = '' as $$
declare mail text;
begin
  select lower(email) into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'verified email required' using errcode = '42501'; end if;
  insert into public.customers (id, user_id, email) values (auth.uid(), auth.uid(), mail) on conflict (id) do update set email = excluded.email;
  return auth.uid();
end $$;

-- link ONE guest order: needs a verified email matching the order, plus its number and mobile number
create function public.claim_order(p_number bigint, p_phone text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.claim_customer(); o record; mail text;
begin
  if not public.hit_limit('claim:' || me, 8, 3600) then return false; end if;
  select lower(email) into mail from auth.users where id = me;
  select ord.id, ord.customer_id into o from public.orders ord join public.customers c on c.id = ord.customer_id
    where ord.order_number = p_number and ord.email = mail and public.bd_phone(ord.phone) = public.bd_phone(p_phone) and c.user_id is null
    for update of ord;
  if o.id is null then return false; end if;
  insert into public.order_links (order_id, from_customer, to_customer) values (o.id, o.customer_id, me);
  update public.orders set customer_id = me where id = o.id;
  insert into public.order_events (order_id, note, actor) values (o.id, 'linked to customer account', me);
  return true;
end $$;

create function public.cleanup_jobs() returns int language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rate_limits where window_start < now() - interval '2 days';
  return public.expire_unpaid_orders();
end $$;

revoke execute on function public.bd_phone(text), public.hit_limit(text,int,int), public.refuse_blocked_phone(), public.get_cart(uuid),
  public.claim_order(bigint,text), public.cleanup_jobs() from public, anon, authenticated;
grant execute on function public.bd_phone(text) to authenticated, service_role;
grant execute on function public.claim_order(bigint,text) to authenticated;
grant execute on function public.hit_limit(text,int,int), public.get_cart(uuid), public.cleanup_jobs() to service_role;
grant select on public.customers to service_role;

update public.districts d set i18n = jsonb_build_object('bn', jsonb_build_object('name', v.bn))
  from (values ('Bagerhat','বাগেরহাট'),('Bandarban','বান্দরবান'),('Barguna','বরগুনা'),('Barishal','বরিশাল'),('Bhola','ভোলা'),('Bogura','বগুড়া'),('Brahmanbaria','ব্রাহ্মণবাড়িয়া'),('Chandpur','চাঁদপুর'),('Chapai Nawabganj','চাঁপাইনবাবগঞ্জ'),('Chattogram','চট্টগ্রাম'),('Chuadanga','চুয়াডাঙ্গা'),('Cox''s Bazar','কক্সবাজার'),('Cumilla','কুমিল্লা'),('Dhaka','ঢাকা'),('Dinajpur','দিনাজপুর'),('Faridpur','ফরিদপুর'),('Feni','ফেনী'),('Gaibandha','গাইবান্ধা'),('Gazipur','গাজীপুর'),('Gopalganj','গোপালগঞ্জ'),('Habiganj','হবিগঞ্জ'),('Jamalpur','জামালপুর'),('Jashore','যশোর'),('Jhalokathi','ঝালকাঠি'),('Jhenaidah','ঝিনাইদহ'),('Joypurhat','জয়পুরহাট'),('Khagrachhari','খাগড়াছড়ি'),('Khulna','খুলনা'),('Kishoreganj','কিশোরগঞ্জ'),('Kurigram','কুড়িগ্রাম'),('Kushtia','কুষ্টিয়া'),('Lakshmipur','লক্ষ্মীপুর'),('Lalmonirhat','লালমনিরহাট'),('Madaripur','মাদারীপুর'),('Magura','মাগুরা'),('Manikganj','মানিকগঞ্জ'),('Meherpur','মেহেরপুর'),('Moulvibazar','মৌলভীবাজার'),('Munshiganj','মুন্সিগঞ্জ'),('Mymensingh','ময়মনসিংহ'),('Naogaon','নওগাঁ'),('Narail','নড়াইল'),('Narayanganj','নারায়ণগঞ্জ'),('Narsingdi','নরসিংদী'),('Natore','নাটোর'),('Netrokona','নেত্রকোণা'),('Nilphamari','নীলফামারী'),('Noakhali','নোয়াখালী'),('Pabna','পাবনা'),('Panchagarh','পঞ্চগড়'),('Patuakhali','পটুয়াখালী'),('Pirojpur','পিরোজপুর'),('Rajbari','রাজবাড়ী'),('Rajshahi','রাজশাহী'),('Rangamati','রাঙ্গামাটি'),('Rangpur','রংপুর'),('Satkhira','সাতক্ষীরা'),('Shariatpur','শরীয়তপুর'),('Sherpur','শেরপুর'),('Sirajganj','সিরাজগঞ্জ'),('Sunamganj','সুনামগঞ্জ'),('Sylhet','সিলেট'),('Tangail','টাঙ্গাইল'),('Thakurgaon','ঠাকুরগাঁও')) v(en, bn) where d.name = v.en and d.i18n = '{}';
insert into public.ui_strings (key, en, bn) values
 ('shop.cart','Cart','কার্ট'),
 ('shop.checkout','Checkout','চেকআউট'),
 ('shop.continue','Continue shopping','কেনাকাটা চালিয়ে যান'),
 ('shop.qty','Quantity','পরিমাণ'),
 ('shop.subtotal','Subtotal','উপমোট'),
 ('shop.delivery','Delivery','ডেলিভারি'),
 ('shop.discount','Discount','ছাড়'),
 ('shop.fee','COD charge','সিওডি চার্জ'),
 ('shop.tax','VAT','ভ্যাট'),
 ('shop.coupon','Coupon code','কুপন কোড'),
 ('shop.apply','Calculate total','মোট হিসাব করুন'),
 ('shop.cod','Cash on delivery','ক্যাশ অন ডেলিভারি'),
 ('shop.name','Full name','পুরো নাম'),
 ('shop.email','Email','ইমেইল'),
 ('shop.address','Address','ঠিকানা'),
 ('shop.city','City or area','শহর বা এলাকা'),
 ('shop.choose','Choose','বেছে নিন'),
 ('shop.unavailable','No longer available','আর পাওয়া যাচ্ছে না'),
 ('shop.no_delivery','Checkout is not available yet','চেকআউট এখনো চালু হয়নি'),
 ('shop.thanks','Thank you. Your order is received.','ধন্যবাদ। আপনার অর্ডার পেয়েছি।'),
 ('shop.order','Order','অর্ডার'),
 ('shop.save_link','Save this page address to track your order','অর্ডার ট্র্যাক করতে এই পেজের ঠিকানা সংরক্ষণ করুন'),
 ('err.stock','Not enough stock','পর্যাপ্ত স্টক নেই'),
 ('err.coupon','This coupon cannot be used','এই কুপন ব্যবহার করা যাবে না'),
 ('err.price','Prices changed. Please check the total again.','দাম বদলেছে। আবার মোট দেখুন।'),
 ('err.details','Check your name, email, mobile number and address','নাম, ইমেইল, মোবাইল নম্বর ও ঠিকানা যাচাই করুন'),
 ('err.limit','Too many attempts. Please wait and try again.','অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।'),
 ('err.generic','Something went wrong. Please try again.','কিছু সমস্যা হয়েছে। আবার চেষ্টা করুন।'),
 ('auth.sign_in','Sign in','সাইন ইন'),
 ('auth.register','Create account','অ্যাকাউন্ট খুলুন'),
 ('auth.password','Password (10+ characters)','পাসওয়ার্ড (১০+ অক্ষর)'),
 ('auth.forgot','Forgot password?','পাসওয়ার্ড ভুলে গেছেন?'),
 ('auth.resend','Resend confirmation','নিশ্চিতকরণ আবার পাঠান'),
 ('auth.email_off','Registration and password reset are not available yet. You can still order as a guest.','রেজিস্ট্রেশন ও পাসওয়ার্ড রিসেট এখনো চালু হয়নি। আপনি অতিথি হিসেবে অর্ডার করতে পারেন।'),
 ('auth.check_email','If this address can receive it, an email with a link has been sent.','এই ঠিকানায় পাঠানো সম্ভব হলে লিংকসহ একটি ইমেইল পাঠানো হয়েছে।'),
 ('auth.send_failed','The email could not be sent. Please try later.','ইমেইল পাঠানো যায়নি। পরে চেষ্টা করুন।'),
 ('auth.bad_login','Email or password is not correct','ইমেইল বা পাসওয়ার্ড সঠিক নয়'),
 ('auth.unconfirmed','Confirm your email before signing in','সাইন ইনের আগে ইমেইল নিশ্চিত করুন'),
 ('auth.bad_link','This link has expired or was already used','লিংকটির মেয়াদ শেষ বা আগেই ব্যবহৃত'),
 ('auth.new_password','Set a new password','নতুন পাসওয়ার্ড দিন'),
 ('auth.current_password','Current password','বর্তমান পাসওয়ার্ড'),
 ('auth.change_email','Change email','ইমেইল পরিবর্তন'),
 ('auth.saved','Saved','সংরক্ষিত'),
 ('auth.sign_out','Sign out everywhere','সব জায়গা থেকে সাইন আউট'),
 ('auth.profile','Profile','প্রোফাইল'),
 ('auth.addresses','Addresses','ঠিকানাসমূহ'),
 ('auth.save','Save','সংরক্ষণ'),
 ('auth.delete','Remove','মুছুন'),
 ('auth.add_order','Add an earlier guest order','আগের অতিথি অর্ডার যোগ করুন'),
 ('auth.order_number','Order number','অর্ডার নম্বর'),
 ('auth.not_found','No matching order was found','মিল থাকা কোনো অর্ডার পাওয়া যায়নি'),
 ('auth.delete_account','Request account deletion','অ্যাকাউন্ট মুছতে অনুরোধ করুন')
on conflict (key) do nothing;
