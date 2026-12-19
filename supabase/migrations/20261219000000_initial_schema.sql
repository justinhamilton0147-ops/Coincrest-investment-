create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.investment_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text not null check (char_length(description) between 5 and 240),
  minimum numeric(14, 2) not null check (minimum > 0),
  duration text not null check (char_length(duration) between 2 and 80),
  risk text not null check (risk in ('Moderate', 'High', 'Very high')),
  return_summary text not null check (char_length(return_summary) between 2 and 120),
  created_at timestamptz not null default now()
);

create table public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  plan_id uuid not null references public.investment_plans (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 1000000),
  method text not null check (method in ('Bank transfer', 'Card', 'Other')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 1000000),
  payout_method text not null check (payout_method in ('Bank transfer', 'Original payment method')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.investment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  plan_id uuid not null references public.investment_plans (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 1000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 3 and 254),
  message text not null check (char_length(message) between 2 and 2000),
  created_at timestamptz not null default now()
);

create index deposit_requests_user_created_idx on public.deposit_requests (user_id, created_at desc);
create index withdrawal_requests_user_created_idx on public.withdrawal_requests (user_id, created_at desc);
create index investment_requests_user_created_idx on public.investment_requests (user_id, created_at desc);

create or replace function public.enforce_plan_minimum()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  plan_minimum numeric(14, 2);
begin
  select minimum into plan_minimum
  from public.investment_plans
  where id = new.plan_id;

  if plan_minimum is null or new.amount < plan_minimum then
    raise exception 'Request amount is below the selected option minimum';
  end if;

  return new;
end;
$$;

create trigger enforce_deposit_plan_minimum
  before insert on public.deposit_requests
  for each row execute procedure public.enforce_plan_minimum();

create trigger enforce_investment_plan_minimum
  before insert on public.investment_requests
  for each row execute procedure public.enforce_plan_minimum();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.is_active_customer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'customer' and status = 'active'
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_active_customer() from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_customer() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.investment_plans enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.investment_requests enable row level security;
alter table public.contact_messages enable row level security;

create policy "Profiles readable by owner and admins"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "Customers update own profile name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');
create policy "Admins update profile status"
  on public.profiles for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Investment options are public"
  on public.investment_plans for select to anon, authenticated
  using (true);
create policy "Admins manage investment options"
  on public.investment_plans for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Customers read own deposit requests"
  on public.deposit_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Active customers create deposit requests"
  on public.deposit_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active_customer()));
create policy "Admins update deposit request status"
  on public.deposit_requests for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Customers read own withdrawal requests"
  on public.withdrawal_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Active customers create withdrawal requests"
  on public.withdrawal_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active_customer()));
create policy "Admins update withdrawal request status"
  on public.withdrawal_requests for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Customers read own investment requests"
  on public.investment_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Active customers create investment requests"
  on public.investment_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active_customer()));
create policy "Admins update investment request status"
  on public.investment_requests for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Anyone can submit a contact message"
  on public.contact_messages for insert to anon, authenticated
  with check (true);
create policy "Admins read contact messages"
  on public.contact_messages for select to authenticated
  using ((select public.is_admin()));

revoke all on public.profiles, public.investment_plans, public.deposit_requests,
  public.withdrawal_requests, public.investment_requests, public.contact_messages
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant update (status) on public.profiles to authenticated;
grant select on public.investment_plans to anon, authenticated;
grant insert, update, delete on public.investment_plans to authenticated;
grant select on public.deposit_requests to authenticated;
grant insert (user_id, plan_id, amount, method) on public.deposit_requests to authenticated;
grant update (status) on public.deposit_requests to authenticated;
grant select on public.withdrawal_requests to authenticated;
grant insert (user_id, amount, payout_method) on public.withdrawal_requests to authenticated;
grant update (status) on public.withdrawal_requests to authenticated;
grant select on public.investment_requests to authenticated;
grant insert (user_id, plan_id, amount) on public.investment_requests to authenticated;
grant update (status) on public.investment_requests to authenticated;
grant insert (name, email, message) on public.contact_messages to anon, authenticated;
grant select on public.contact_messages to authenticated;

insert into public.investment_plans (name, description, minimum, duration, risk, return_summary)
values
  ('Balanced Growth', 'A diversified approach across established markets and income assets.', 250, '3+ years', 'Moderate', 'Variable; no return is promised'),
  ('Global Opportunities', 'Broader exposure to global companies, sectors, and currencies.', 1000, '5+ years', 'High', 'Market-linked; capital may fall'),
  ('Emerging Markets', 'A higher-volatility allocation to developing economies.', 500, '7+ years', 'Very high', 'Highly variable; loss is possible');
