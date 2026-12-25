-- Sweetpot Products — Supabase PostgreSQL Schema & Row Level Security
-- Run this once in Supabase Dashboard -> SQL Editor

-- 1. Order Bookings Table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  firebase_order_id text,
  firebase_user_id text,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_phone text not null check (char_length(customer_phone) between 7 and 20),
  customer_email text check (customer_email is null or char_length(customer_email) <= 160),
  address text not null check (char_length(address) between 4 and 500),
  pin_code text not null check (pin_code ~ '^[0-9]{6}$'),
  area_name text default 'Bengaluru',
  delivery_date text,
  time_slot text,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  delivery_charge numeric(10, 2) not null default 0 check (delivery_charge >= 0),
  deposit_total numeric(10, 2) not null default 0 check (deposit_total >= 0),
  tax_amount numeric(10, 2) not null default 0 check (tax_amount >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  coupon_code text,
  total numeric(10, 2) not null default 0 check (total >= 0),
  payment_method text not null check (payment_method in ('cod', 'razorpay', 'whatsapp')),
  payment_status text not null check (payment_status in ('pending', 'cod', 'verification_pending', 'paid', 'refunded', 'failed')),
  razorpay_order_id text,
  razorpay_payment_id text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  notes text check (notes is null or char_length(notes) <= 400),
  created_at timestamptz not null default now()
);

-- 2. Recurring Water & Microgreens Subscriptions Table
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  firebase_sub_id text,
  firebase_user_id text,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_phone text check (customer_phone is null or char_length(customer_phone) <= 20),
  type text not null check (type in ('water', 'microgreens')),
  frequency text not null check (frequency in ('daily', 'alternate_day', 'weekly')),
  quantity integer not null check (quantity between 1 and 200),
  varieties jsonb default '[]'::jsonb,
  size_label text,
  delivery_day text,
  start_date text not null,
  address text not null check (char_length(address) between 4 and 500),
  pin_code text,
  estimated_monthly_bill numeric(10, 2) not null default 0 check (estimated_monthly_bill >= 0),
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  created_at timestamptz not null default now()
);

-- 3. Contact Form Enquiries Table
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 20),
  email text check (email is null or char_length(email) <= 160),
  message text not null check (char_length(message) between 2 and 1200),
  status text not null default 'new' check (status in ('new', 'contacted', 'resolved')),
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (protects customer PII from public reads)
alter table public.orders enable row level security;
alter table public.subscriptions enable row level security;
alter table public.enquiries enable row level security;

-- Allow website visitors & signed-in customers to INSERT new records only
-- No public SELECT/UPDATE/DELETE policies are added so customer phone/address data stays private.
drop policy if exists "Allow public order booking insert" on public.orders;
create policy "Allow public order booking insert"
  on public.orders
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and payment_status in ('pending', 'cod', 'verification_pending')
    and total >= 0
  );

drop policy if exists "Allow public subscription insert" on public.subscriptions;
create policy "Allow public subscription insert"
  on public.subscriptions
  for insert
  to anon, authenticated
  with check (
    status = 'active'
    and quantity >= 1
    and estimated_monthly_bill >= 0
  );

drop policy if exists "Allow public enquiry insert" on public.enquiries;
create policy "Allow public enquiry insert"
  on public.enquiries
  for insert
  to anon, authenticated
  with check (
    status = 'new'
  );
