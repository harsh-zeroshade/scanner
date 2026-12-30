-- Run this once in the Supabase SQL Editor to enable multi-store + subscriptions
-- and the newer order features on the live database.

-- 1. Stores (owner console). Each store has its own passcode, paid plan and expiry.
create table if not exists public.stores (
  id bigserial primary key,
  slug text not null unique,
  name text not null,
  business_type text not null default 'pharmacy',
  passcode text not null unique,
  owner_name text not null default '',
  phone text not null default '',
  plan text not null default 'starter',
  plan_label text not null default '',
  price numeric not null default 0,
  paid_total numeric not null default 0,
  status text not null default 'active',
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

insert into public.stores (id, slug, name, business_type, passcode, owner_name, plan, plan_label, price, paid_total, status, expires_at, notes)
values (1, 'medora-pharmacy', 'Medora Pharmacy', 'pharmacy', 'admin123', 'Store owner', 'pro', 'Pro · 365 days', 1999, 1999, 'active', now() + interval '365 days', 'Default store')
on conflict (id) do nothing;

select setval(pg_get_serial_sequence('public.stores', 'id'), greatest((select max(id) from public.stores), 1));

alter table public.stores add column if not exists business_type text not null default 'pharmacy';

-- 2. Every store owns its own rows.
alter table public.products add column if not exists store_id bigint not null default 1;
alter table public.cart_items add column if not exists store_id bigint not null default 1;
alter table public.orders add column if not exists store_id bigint not null default 1;
alter table public.settings add column if not exists store_id bigint not null default 1;
alter table public.settings add column if not exists theme_color text not null default '#0B7A5C';

create index if not exists products_store_idx on public.products (store_id);
create index if not exists orders_store_idx on public.orders (store_id);
create index if not exists cart_items_store_idx on public.cart_items (store_id);
create index if not exists settings_store_idx on public.settings (store_id);

-- 3. Order and stock fields used by the customer flow.
alter table public.products add column if not exists stock_qty integer;

alter table public.orders
  add column if not exists coupon_code text,
  add column if not exists pickup_otp text,
  add column if not exists prescription_image text,
  add column if not exists risk_flag text,
  add column if not exists points_earned integer not null default 0,
  add column if not exists points_used integer not null default 0,
  add column if not exists whatsapp_sent_at timestamptz;
