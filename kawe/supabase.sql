-- Kawe — run this once in the Supabase SQL editor.
-- It creates per-user cloud progress storage with row-level security.

create table if not exists public.kawe_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.kawe_progress enable row level security;

drop policy if exists "Read own progress" on public.kawe_progress;
create policy "Read own progress" on public.kawe_progress
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Insert own progress" on public.kawe_progress;
create policy "Insert own progress" on public.kawe_progress
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Update own progress" on public.kawe_progress;
create policy "Update own progress" on public.kawe_progress
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ---------------------------------------------------------------------------
-- Plans and daily AI usage (Free / Plus)
-- ---------------------------------------------------------------------------
create table if not exists public.kawe_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.kawe_profiles enable row level security;

-- Users can read their own plan but cannot change it (only you / your server can).
drop policy if exists "Read own profile" on public.kawe_profiles;
create policy "Read own profile" on public.kawe_profiles
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.kawe_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.kawe_usage enable row level security;

drop policy if exists "Read own usage" on public.kawe_usage;
create policy "Read own usage" on public.kawe_usage
  for select to authenticated using (auth.uid() = user_id);

-- Create a profile automatically for every new account.
create or replace function public.kawe_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.kawe_profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists kawe_on_auth_user_created on auth.users;
create trigger kawe_on_auth_user_created
  after insert on auth.users
  for each row execute function public.kawe_handle_new_user();

-- Back-fill profiles for accounts that already exist.
insert into public.kawe_profiles (user_id)
select id from auth.users on conflict do nothing;

-- Called by the server for each heavy AI request. Counts one credit if the user is under their limit.
-- Limits: free = 15 per day, plus = 200 per day. Edit the numbers below to change them.
create or replace function public.kawe_consume_credit()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  current_plan text;
  expires timestamptz;
  lim int;
  used int;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'plan', 'guest', 'limit', 0, 'used', 0);
  end if;

  insert into public.kawe_profiles (user_id) values (uid) on conflict do nothing;
  select plan, plan_expires_at into current_plan, expires from public.kawe_profiles where user_id = uid;
  if current_plan = 'plus' and expires is not null and expires < now() then
    current_plan := 'free';
  end if;
  lim := case when current_plan = 'plus' then 200 else 15 end;

  insert into public.kawe_usage (user_id, day, count) values (uid, current_date, 0) on conflict do nothing;
  update public.kawe_usage set count = count + 1
    where user_id = uid and day = current_date and count < lim
    returning count into used;

  if used is null then
    return jsonb_build_object('allowed', false, 'plan', current_plan, 'limit', lim, 'used', lim);
  end if;
  return jsonb_build_object('allowed', true, 'plan', current_plan, 'limit', lim, 'used', used);
end $$;

revoke all on function public.kawe_consume_credit() from public;
revoke execute on function public.kawe_consume_credit() from anon;
grant execute on function public.kawe_consume_credit() to authenticated;


-- ---------------------------------------------------------------------------
-- Paystack payments: one row per successful payment (also prevents double-crediting)
-- ---------------------------------------------------------------------------
create table if not exists public.kawe_payments (
  reference text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null,
  amount_kobo bigint not null,
  paid_at timestamptz not null default now()
);
alter table public.kawe_payments enable row level security;

drop policy if exists "Read own payments" on public.kawe_payments;
create policy "Read own payments" on public.kawe_payments
  for select to authenticated using (auth.uid() = user_id);

-- Called ONLY by your server (service key) after Paystack confirms a payment.
-- Extends Plus by p_days. Safe to call twice with the same reference: it only counts once.
create or replace function public.kawe_apply_payment(
  p_reference text, p_user uuid, p_plan text, p_amount bigint, p_days int
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  inserted int;
  base timestamptz;
begin
  insert into public.kawe_payments (reference, user_id, plan, amount_kobo)
  values (p_reference, p_user, p_plan, p_amount)
  on conflict (reference) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return false; end if;

  insert into public.kawe_profiles (user_id) values (p_user) on conflict do nothing;
  select greatest(now(), coalesce(plan_expires_at, now())) into base
    from public.kawe_profiles where user_id = p_user;
  update public.kawe_profiles
    set plan = 'plus', plan_expires_at = base + make_interval(days => p_days)
    where user_id = p_user;
  return true;
end $$;

revoke all on function public.kawe_apply_payment(text, uuid, text, bigint, int) from public, anon, authenticated;
grant execute on function public.kawe_apply_payment(text, uuid, text, bigint, int) to service_role;
