-- Apply once to a fresh Supabase project through SQL Editor.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'customer' check (role in ('customer','admin')),
  full_name text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.categories (
  id uuid primary key default gen_random_uuid(), name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '', image_path text, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.brands (
  id uuid primary key default gen_random_uuid(), name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), logo_path text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(), name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid references public.categories on delete set null,
  brand_id uuid references public.brands on delete set null,
  description text not null default '', specifications jsonb not null default '{}' check (jsonb_typeof(specifications) = 'object'),
  benefits text[] not null default '{}', instructions text not null default '',
  price numeric(12,2) not null check (price >= 0),
  sale_price numeric(12,2) check (sale_price > 0 and sale_price < price),
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default false, featured boolean not null default false,
  popularity integer not null default 0 check (popularity >= 0),
  seo_title text not null default '', meta_description text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index products_catalog on public.products (active, created_at desc, id);
create index products_category on public.products (category_id);
create index products_brand on public.products (brand_id);
create index products_popularity on public.products (popularity desc,id) where active;
create table public.product_images (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
  path text not null, alt text not null default '', position integer not null default 0 check (position >= 0),
  unique (product_id,path), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.customers (
  id uuid primary key default gen_random_uuid(), user_id uuid unique references auth.users on delete set null,
  email text not null, full_name text not null, phone text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index customers_guest_email on public.customers (lower(email)) where user_id is null;
create table public.addresses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade default auth.uid(),
  label text not null, full_name text not null, phone text not null, address text not null, city text not null, postal_code text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index addresses_user on public.addresses(user_id);
create table public.carts (
  id uuid primary key default gen_random_uuid(), user_id uuid unique not null references auth.users on delete cascade default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.cart_items (
  id uuid primary key default gen_random_uuid(), cart_id uuid not null references public.carts on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  quantity integer not null check (quantity between 1 and 99), unique (cart_id,product_id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.coupons (
  id uuid primary key default gen_random_uuid(), code text not null unique check (code ~ '^[A-Z0-9_-]{2,30}$'),
  kind text not null check (kind in ('fixed','percent')), amount numeric(12,2) not null check (amount > 0),
  minimum numeric(12,2) not null default 0 check (minimum >= 0),
  active boolean not null default true, expires_at timestamptz, check (kind <> 'percent' or amount <= 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.store_settings (
  id uuid primary key default gen_random_uuid(), singleton boolean unique not null default true check (singleton),
  name text not null, logo_path text, description text not null default '',
  email text not null default '', phone text not null default '', whatsapp text not null default '',
  address text not null default '', instagram text not null default '', facebook text not null default '',
  currency text not null default 'PKR' check (currency = 'PKR'),
  shipping numeric(12,2) not null default 250 check (shipping >= 0),
  free_shipping numeric(12,2) check (free_shipping > 0),
  announcement text not null default 'Cash on delivery available across Pakistan',
  homepage_banner text not null default 'Good things take root.',
  seo_title text not null default '', meta_description text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create sequence private.order_number;
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('FF-' || nextval('private.order_number')),
  request_key uuid not null unique,
  user_id uuid references auth.users on delete set null,
  customer_id uuid not null references public.customers on delete restrict,
  full_name text not null, phone text not null, email text not null, address text not null,
  city text not null, postal_code text not null, notes text not null default '',
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
  payment_method text not null default 'cod' check (payment_method = 'cod'),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  currency text not null default 'PKR' check (currency = 'PKR'),
  subtotal numeric(14,2) not null check (subtotal >= 0), discount numeric(14,2) not null check (discount between 0 and subtotal),
  shipping numeric(12,2) not null check (shipping >= 0),
  total numeric(14,2) generated always as (subtotal - discount + shipping) stored,
  coupon_id uuid references public.coupons on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index orders_customer on public.orders(customer_id, created_at desc);
create index orders_user on public.orders(user_id, created_at desc);
create index orders_status on public.orders(status, created_at desc);
create table private.order_notes (
  order_id uuid primary key references public.orders on delete cascade,
  body text not null default '', updated_at timestamptz not null default now()
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete cascade,
  product_id uuid not null references public.products on delete restrict,
  name text not null, quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price >= 0), unique (order_id,product_id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index order_items_product on public.order_items(product_id);
create table public.blog_categories (
  id uuid primary key default gen_random_uuid(), name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(), title text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  excerpt text not null default '', image_path text, image_alt text not null default '',
  category_id uuid references public.blog_categories on delete set null,
  author text not null, content text not null default '', seo_title text not null default '',
  meta_description text not null default '', focus_keyword text not null default '',
  keywords text[] not null default '{}', canonical_url text, featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz, check (status = 'draft' or published_at is not null),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index blog_publication on public.blog_posts(status,published_at desc);
create index blog_category on public.blog_posts(category_id);
create table public.blog_related_products (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.blog_posts on delete cascade,
  product_id uuid not null references public.products on delete cascade, unique (post_id,product_id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.reviews (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  display_name text not null check (length(display_name) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(body) between 1 and 2000), approved boolean not null default false,
  unique (product_id,user_id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(), email text not null unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index reviews_published_product on public.reviews(product_id) where approved;

create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke execute on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated, anon;
create function private.handle_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,full_name) values (new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),120))
    on conflict (id) do nothing;
  return new;
end $$;
create trigger field_fern_signup after insert on auth.users for each row execute function private.handle_signup();
insert into public.profiles(id,full_name) select id,left(coalesce(raw_user_meta_data->>'full_name',''),120) from auth.users;

do $$
declare t text;
begin
  foreach t in array array['profiles','categories','brands','products','product_images','customers','addresses','carts','cart_items',
    'orders','order_items','blog_categories','blog_posts','blog_related_products','reviews','coupons','store_settings','newsletter_subscribers']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()',t);
  end loop;
  foreach t in array array['categories','brands','products','product_images','blog_categories','blog_posts','blog_related_products','coupons','store_settings']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated',t);
    execute format('create policy admin_manage on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',t);
  end loop;
end $$;

grant select on public.categories,public.brands,public.products,public.product_images,public.blog_categories,public.blog_posts,
  public.blog_related_products,public.store_settings to anon;
grant select on public.profiles,public.customers,public.orders,public.order_items,public.newsletter_subscribers to authenticated;
grant update(full_name) on public.profiles to authenticated;
grant select,insert,update,delete on public.addresses,public.carts,public.cart_items to authenticated;
grant select(id,product_id,display_name,rating,body,approved,created_at,updated_at) on public.reviews to anon,authenticated;
grant insert(product_id,display_name,rating,body), update(approved) on public.reviews to authenticated;

create policy profile_read on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy profile_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy category_public on public.categories for select using (active);
create policy brand_public on public.brands for select using (true);
create policy product_public on public.products for select using (active);
create policy image_public on public.product_images for select using (exists(select 1 from public.products where id = product_id and active));
create policy settings_public on public.store_settings for select using (true);
create policy blog_category_public on public.blog_categories for select using (true);
create policy blog_public on public.blog_posts for select using (status = 'published' and published_at <= now());
create policy blog_product_public on public.blog_related_products for select using (
  exists(select 1 from public.blog_posts where id = post_id and status = 'published' and published_at <= now())
  and exists(select 1 from public.products where id = product_id and active));
create policy customer_read on public.customers for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy address_owner on public.addresses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cart_owner on public.carts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cart_item_owner on public.cart_items for all to authenticated
  using (exists(select 1 from public.carts where id = cart_id and user_id = (select auth.uid())))
  with check (exists(select 1 from public.carts where id = cart_id and user_id = (select auth.uid())));
create policy orders_read on public.orders for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy order_item_read on public.order_items for select to authenticated using (exists(select 1 from public.orders where id = order_id));
create policy reviews_read on public.reviews for select using (
  (approved and exists(select 1 from public.products where id=product_id and active))
  or user_id = (select auth.uid()) or (select private.is_admin()));
create policy reviews_moderate on public.reviews for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy reviews_purchase on public.reviews for insert to authenticated with check (
  user_id = (select auth.uid()) and not approved and exists(
    select 1 from public.orders o join public.order_items i on i.order_id = o.id
    where o.user_id = (select auth.uid()) and o.status = 'delivered' and i.product_id = reviews.product_id));
create policy newsletter_admin on public.newsletter_subscribers for select to authenticated using ((select private.is_admin()));

create function public.subscribe_newsletter(p_email text) returns void language plpgsql security definer set search_path = '' as $$
declare normalized text := lower(trim(p_email));
begin
  if normalized is null or length(normalized) > 254 or normalized !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address';
  end if;
  insert into public.newsletter_subscribers(email) values(normalized) on conflict do nothing;
end $$;

-- Used by quotes and placement. Placement locks product rows in UUID order.
create function private.calculate_quote(p_items jsonb,p_code text,p_lock boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n integer; chosen record; coupon public.coupons; config public.store_settings;
        subtotal numeric := 0; discount numeric := 0; shipping numeric; lines jsonb := '[]';
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Invalid cart'; end if;
  n := jsonb_array_length(p_items);
  if n not between 1 and 40 or exists(
    select 1 from jsonb_to_recordset(p_items) as i(product_id uuid, quantity integer)
    group by product_id having product_id is null or count(*) <> 1 or min(quantity) is null or min(quantity) not between 1 and 99
  ) then raise exception 'Invalid cart quantities'; end if;

  if p_lock then
    perform p.id from public.products p join jsonb_to_recordset(p_items) as i(product_id uuid, quantity integer)
      on i.product_id = p.id order by p.id for update of p;
  end if;
  for chosen in
    select i.product_id,i.quantity,p.name,p.active,p.stock,coalesce(p.sale_price,p.price) unit_price
    from jsonb_to_recordset(p_items) as i(product_id uuid,quantity integer)
    left join public.products p on p.id = i.product_id order by i.product_id
  loop
    if not coalesce(chosen.active,false) or chosen.stock < chosen.quantity then
      raise exception 'Insufficient stock for %',coalesce(chosen.name,'a product in your cart');
    end if;
    subtotal := subtotal + chosen.unit_price * chosen.quantity;
    lines := lines || jsonb_build_array(jsonb_build_object('product_id',chosen.product_id,'name',chosen.name,'quantity',chosen.quantity,'unit_price',chosen.unit_price));
  end loop;
  if nullif(trim(p_code),'') is not null then
    select * into coupon from public.coupons where code = upper(trim(p_code)) and active
      and (expires_at is null or expires_at > now()) and minimum <= subtotal;
    if not found then raise exception 'This discount code is unavailable for your cart'; end if;
    discount := least(subtotal,round(case coupon.kind when 'percent' then subtotal * coupon.amount / 100 else coupon.amount end,2));
  end if;
  select * into strict config from public.store_settings;
  shipping := case when subtotal - discount >= config.free_shipping then 0 else config.shipping end;
  return jsonb_build_object('subtotal',subtotal,'discount',discount,'shipping',shipping,'total',subtotal-discount+shipping,
    'currency',config.currency,'coupon_id',coupon.id,'lines',lines);
end $$;

create function public.checkout_quote(p_items jsonb,p_code text default null) returns jsonb
language sql security definer set search_path = '' as $$
  select private.calculate_quote(p_items,p_code,false) - 'coupon_id';
$$;

create function public.place_order(p_items jsonb,p_contact jsonb,p_request uuid,p_expected_total numeric,p_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; order_row public.orders; cid uuid; uid uuid := auth.uid();
  full_name text := trim(p_contact->>'full_name'); phone text := trim(p_contact->>'phone');
  contact_email text := lower(trim(p_contact->>'email')); address text := trim(p_contact->>'address');
  city text := trim(p_contact->>'city'); postal text := trim(p_contact->>'postal_code');
  notes text := coalesce(trim(p_contact->>'notes'),'');
begin
  if p_request is null or full_name is null or length(full_name) not between 2 and 120
    or phone is null or phone !~ '^[+]?[0-9 ()-]{10,20}$' or length(regexp_replace(phone,'[^0-9]','','g')) not between 10 and 15
    or contact_email is null or length(contact_email) > 254 or contact_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    or address is null or length(address) not between 8 and 300 or city is null or length(city) not between 2 and 80
    or postal is null or postal !~ '^[0-9]{5}$' or length(notes)>1000
  then raise exception 'Check your delivery information'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select * into order_row from public.orders where request_key = p_request;
  if found then
    if order_row.user_id is distinct from uid or order_row.email <> contact_email then raise exception 'Order reference unavailable'; end if;
  else
    q := private.calculate_quote(p_items,p_code,true);
    if (q->>'total')::numeric is distinct from p_expected_total then raise exception 'The total changed. Review the updated quote before placing the order'; end if;
    if uid is null then
      insert into public.customers(email,full_name,phone) values(contact_email,full_name,phone)
      on conflict (lower(email)) where user_id is null do update set full_name = excluded.full_name,phone = excluded.phone
      returning id into cid;
    else
      insert into public.customers(user_id,email,full_name,phone) values(uid,contact_email,full_name,phone)
      on conflict(user_id) do update set email = excluded.email,full_name = excluded.full_name,phone = excluded.phone
      returning id into cid;
    end if;
    insert into public.orders(request_key,user_id,customer_id,full_name,phone,email,address,city,postal_code,notes,subtotal,discount,shipping,coupon_id)
      values(p_request,uid,cid,full_name,phone,contact_email,address,city,postal,notes,
        (q->>'subtotal')::numeric,(q->>'discount')::numeric,(q->>'shipping')::numeric,(q->>'coupon_id')::uuid)
      returning * into order_row;
    insert into public.order_items(order_id,product_id,name,quantity,unit_price)
      select order_row.id,l.product_id,l.name,l.quantity,l.unit_price
      from jsonb_to_recordset(q->'lines') as l(product_id uuid,name text,quantity integer,unit_price numeric);
    update public.products p set stock=p.stock-l.quantity,popularity=p.popularity+l.quantity
      from jsonb_to_recordset(q->'lines') as l(product_id uuid,quantity integer) where p.id=l.product_id;
  end if;
  return jsonb_build_object('number',order_row.number,'total',order_row.total,'currency',order_row.currency);
end $$;

create function public.admin_order_note(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  return coalesce((select body from private.order_notes where order_id = p_id),'');
end $$;
create function public.recover_order(p_request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number',number,'total',total,'currency',currency)
  from public.orders where request_key=p_request and user_id is not distinct from auth.uid();
$$;
create function public.admin_update_order(p_id uuid,p_status text,p_payment text,p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare old_status text;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  select status into strict old_status from public.orders where id=p_id for update;
  if old_status = 'cancelled' and p_status <> 'cancelled' then raise exception 'Cancelled orders cannot be reopened'; end if;
  if p_status = 'cancelled' and old_status <> 'cancelled' then
    perform p.id from public.products p join public.order_items i on i.product_id=p.id where i.order_id=p_id order by p.id for update of p;
    update public.products p set stock=p.stock+i.quantity,popularity=greatest(0,p.popularity-i.quantity)
      from public.order_items i where i.order_id=p_id and p.id=i.product_id;
  end if;
  update public.orders set status=p_status,payment_status=p_payment where id=p_id;
  insert into private.order_notes(order_id,body) values(p_id,left(coalesce(p_note,''),4000))
    on conflict(order_id) do update set body=excluded.body,updated_at=now();
end $$;

create function public.selling_price(public.products) returns numeric language sql immutable
set search_path = '' as $$ select coalesce($1.sale_price,$1.price); $$;
create index products_selling_price on public.products(public.selling_price(products),id) where active;
create function public.rating_summary(public.products) returns jsonb language sql stable
set search_path = '' as $$
  select jsonb_build_object('average',round(avg(rating),1),'count',count(*))
  from public.reviews where product_id=$1.id and approved and $1.active;
$$;
revoke execute on function public.selling_price(public.products),public.rating_summary(public.products) from public;
grant execute on function public.selling_price(public.products),public.rating_summary(public.products) to anon,authenticated;

revoke execute on function public.subscribe_newsletter(text),public.checkout_quote(jsonb,text),
  public.place_order(jsonb,jsonb,uuid,numeric,text),public.admin_update_order(uuid,text,text,text),
  public.admin_order_note(uuid),public.recover_order(uuid) from public,anon,authenticated;
grant execute on function public.subscribe_newsletter(text),public.checkout_quote(jsonb,text),
  public.place_order(jsonb,jsonb,uuid,numeric,text),public.recover_order(uuid) to anon,authenticated;
grant execute on function public.admin_update_order(uuid,text,text,text),public.admin_order_note(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
select bucket,bucket,true,5242880,array['image/jpeg','image/png','image/webp','image/avif']
from unnest(array['product-images','blog-images','category-images','store-assets']) as bucket;
create policy field_fern_media_admin on storage.objects for all to authenticated
  using (bucket_id in ('product-images','blog-images','category-images','store-assets') and (select private.is_admin()))
  with check (bucket_id in ('product-images','blog-images','category-images','store-assets') and (select private.is_admin()));

insert into public.store_settings(name,description) values ('Field & Fern','Garden and lawn care essentials for growers across Pakistan.');
insert into public.categories(name,slug,description,image_path) values
 ('Lawn Care','lawn-care','Essentials for a well-tended lawn.','/images/lawn.webp'),
 ('Fertilizers','fertilizers','Find plant and lawn nutrition for your space.','/images/soil.webp'),
 ('Seeds','seeds','Start something from seed.','/images/seeds.webp'),
 ('Gardening Tools','gardening-tools','Tools for everyday work in the garden.','/images/tools.webp'),
 ('Plant Care','plant-care','Care for plants as they grow.','/images/seeds.webp'),
 ('Organic Fertilizers','organic-fertilizers','Organic options for feeding your garden.','/images/soil.webp'),
 ('Kitchen Gardening','kitchen-gardening','Grow food in your own patch.','/images/seeds.webp');
insert into public.brands(name,slug) values ('Greeno','greeno');
insert into public.products(name,slug,category_id,brand_id,description,specifications,benefits,price,featured,active)
select 'Greeno Lawn Fertilizer â€“ 2kg','greeno-lawn-fertilizer-2kg',c.id,b.id,
  'Powder lawn fertilizer suitable for lawns and green grass, kitchen gardens, horticulture plants, and nurseries.',
  '{"Form":"Powder","Weight":"2 kg","Approximate coverage":"5â€“8 Marla"}',
  array['Greener grass','Thicker lawn','Improved soil fertility','Strong root development','Longer-lasting effect'],0,true,false
from public.categories c cross join public.brands b where c.slug='lawn-care' and b.slug='greeno';
insert into public.blog_categories(name,slug) values ('Lawn Care Guides','lawn-care-guides'),
  ('Fertilizer Guides','fertilizer-guides'),('Gardening Tips','gardening-tips'),('Plant Care','plant-care'),
  ('Organic Farming','organic-farming'),('Kitchen Gardening','kitchen-gardening'),('Seasonal Gardening','seasonal-gardening');

create function public.save_cart(p_items jsonb,p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner then raise exception 'Cart owner required'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>40 then raise exception 'Invalid cart'; end if;
  insert into public.carts(user_id) values(p_owner)
  on conflict(user_id) do update set updated_at=now() returning id into target;
  delete from public.cart_items where cart_id=target;
  insert into public.cart_items(cart_id,product_id,quantity)
    select target,i.product_id,i.quantity from jsonb_to_recordset(p_items) as i(product_id uuid,quantity integer)
    join public.products p on p.id=i.product_id and p.active;
end $$;

create function public.admin_save_product(p_id uuid,p_values jsonb,p_photos jsonb,p_original_stock integer)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v public.products := jsonb_populate_record(null::public.products,p_values); target uuid; current_stock integer;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if v.active and v.price <= 0 then raise exception 'Set a selling price before publishing'; end if;
  if jsonb_array_length(p_photos)>12 then raise exception 'Use up to 12 images'; end if;
  if p_id is null then
    insert into public.products(name,slug,category_id,brand_id,price,sale_price,stock,description,specifications,benefits,instructions,seo_title,meta_description,active,featured)
      values(v.name,v.slug,v.category_id,v.brand_id,v.price,v.sale_price,v.stock,v.description,v.specifications,v.benefits,v.instructions,v.seo_title,v.meta_description,v.active,v.featured)
      returning id into target;
  else
    select stock into strict current_stock from public.products where id=p_id for update;
    if v.stock is distinct from p_original_stock and current_stock is distinct from p_original_stock then
      raise exception 'Stock changed while you were editing. Reload the product before adjusting stock.';
    end if;
    update public.products set name=v.name,slug=v.slug,category_id=v.category_id,brand_id=v.brand_id,price=v.price,
      sale_price=v.sale_price,stock=case when v.stock=p_original_stock then current_stock else v.stock end,
      description=v.description,specifications=v.specifications,benefits=v.benefits,instructions=v.instructions,
      seo_title=v.seo_title,meta_description=v.meta_description,active=v.active,featured=v.featured where id=p_id returning id into target;
  end if;
  delete from public.product_images img where img.product_id=target
    and not exists(select 1 from jsonb_to_recordset(p_photos) as p(path text) where p.path=img.path);
  insert into public.product_images(product_id,path,alt,position)
    select target,p.path,p.alt,p.position from jsonb_to_recordset(p_photos) as p(path text,alt text,position integer)
    on conflict(product_id,path) do update set alt=excluded.alt,position=excluded.position;
  return target;
end $$;

create function public.admin_save_post(p_id uuid,p_values jsonb,p_related uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v public.blog_posts := jsonb_populate_record(null::public.blog_posts,p_values); target uuid;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if p_id is null then
    insert into public.blog_posts(title,slug,excerpt,image_path,image_alt,category_id,author,content,seo_title,meta_description,focus_keyword,keywords,canonical_url,featured,status,published_at)
      values(v.title,v.slug,v.excerpt,v.image_path,v.image_alt,v.category_id,v.author,v.content,v.seo_title,v.meta_description,v.focus_keyword,v.keywords,v.canonical_url,v.featured,v.status,v.published_at)
      returning id into target;
  else
    update public.blog_posts set title=v.title,slug=v.slug,excerpt=v.excerpt,image_path=v.image_path,image_alt=v.image_alt,
      category_id=v.category_id,author=v.author,content=v.content,seo_title=v.seo_title,meta_description=v.meta_description,
      focus_keyword=v.focus_keyword,keywords=v.keywords,canonical_url=v.canonical_url,featured=v.featured,status=v.status,published_at=v.published_at
      where id=p_id returning id into strict target;
  end if;
  delete from public.blog_related_products where post_id=target and not(product_id=any(p_related));
  insert into public.blog_related_products(post_id,product_id) select target,unnest(p_related) on conflict do nothing;
  return target;
end $$;

create function public.admin_dashboard() returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  return jsonb_build_object(
    'revenue',(select coalesce(sum(total),0) from public.orders where status<>'cancelled' and payment_status='paid'),
    'orders',(select count(*) from public.orders), 'products',(select count(*) from public.products),
    'customers',(select count(*) from public.customers), 'low_stock',(select count(*) from public.products where active and stock < 5),
    'published',(select count(*) from public.blog_posts where status='published' and published_at<=now()),
    'recent',(select coalesce(jsonb_agg(o),'[]') from (select id,number,created_at,full_name,status,total from public.orders order by created_at desc limit 7) o),
    'low_items',(select coalesce(jsonb_agg(p),'[]') from (select id,name,stock from public.products where active and stock<5 order by stock,name limit 20) p),
    'statuses',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from public.orders group by status) counters),
    'sales',(select jsonb_agg(jsonb_build_object('day',days.day,'total',coalesce(sales.total,0)) order by days.day)
      from (select today-i as day from generate_series(0,6) i) days
      left join (select (created_at at time zone 'Asia/Karachi')::date as day,sum(total) total
        from public.orders where created_at >= ((today-6)::timestamp at time zone 'Asia/Karachi')
          and status<>'cancelled' and payment_status='paid' group by 1) sales using(day))
  );
end $$;

revoke execute on function private.calculate_quote(jsonb,text,boolean),private.handle_signup(),private.touch_updated_at()
  from public,anon,authenticated;
revoke execute on function public.save_cart(jsonb,uuid),public.admin_save_product(uuid,jsonb,jsonb,integer),
  public.admin_save_post(uuid,jsonb,uuid[]),public.admin_dashboard() from public,anon,authenticated;
grant execute on function public.save_cart(jsonb,uuid),public.admin_save_product(uuid,jsonb,jsonb,integer),
  public.admin_save_post(uuid,jsonb,uuid[]),public.admin_dashboard() to authenticated;

commit;

-- First admin: register and verify your account, then locate it by email in Authentication > Users.
-- Run the following as postgres in SQL Editor, replacing the UUID with that verified account's User UID.
-- update public.profiles set role = 'admin' where id = 'YOUR-VERIFIED-AUTH-USER-UUID';
-- Refresh the admin page after promotion.
