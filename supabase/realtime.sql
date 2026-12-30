-- ============================================================
-- BMT Lifeprint — Supabase Realtime slot-sync setup
-- Run ONCE in the Supabase SQL Editor after supabase/schema.sql.
-- Safe to run more than once.
--
-- Why a signal table instead of subscribing to bookings directly?
--   The `bookings` table holds customer PII (name, WhatsApp, address,
--   photos) and is server-only: RLS blocks browser reads, and Supabase
--   Realtime postgres_changes respects RLS for anonymous browsers.
--   So triggers on `bookings` and `blocked_slots` write a tiny,
--   PII-free signal row into `slot_updates` (event type + date + slot),
--   which browsers ARE allowed to subscribe to. Both the booking page
--   and /admin listen for INSERTs on `slot_updates` and refresh their
--   availability data instantly.
-- ============================================================

-- 1. PII-free signal table
create table if not exists public.slot_updates (
  id bigint generated always as identity primary key,
  event_type text not null,
  booking_date date,
  start_slot text,
  slot_time text,
  created_at timestamptz not null default now()
);

create index if not exists idx_slot_updates_created_at
  on public.slot_updates (created_at);

-- 2. RLS: browsers may read signals only. No PII columns live here.
alter table public.slot_updates enable row level security;

drop policy if exists "public_read_slot_updates" on public.slot_updates;
create policy "public_read_slot_updates"
  on public.slot_updates for select
  to anon, authenticated
  using (true);

revoke all on table public.slot_updates from anon, authenticated;
grant select on table public.slot_updates to anon, authenticated;
grant all on table public.slot_updates to service_role;

-- 3. Trigger function: any booking/block change writes one signal row
create or replace function public.notify_slot_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date;
  v_start text;
  v_slot text;
begin
  if tg_table_name = 'bookings' then
    if tg_op = 'DELETE' then
      v_date := old.booking_date;
      v_start := old.start_slot;
    else
      v_date := new.booking_date;
      v_start := new.start_slot;
    end if;
    v_slot := null;
  elsif tg_table_name = 'blocked_slots' then
    if tg_op = 'DELETE' then
      v_date := old.block_date;
      v_slot := old.slot_time;
    else
      v_date := new.block_date;
      v_slot := new.slot_time;
    end if;
    v_start := null;
  else
    return null;
  end if;

  insert into public.slot_updates (event_type, booking_date, start_slot, slot_time)
  values (tg_op, v_date, v_start, v_slot);

  -- Keep the signal table tiny: drop signals older than one day.
  delete from public.slot_updates
  where created_at < now() - interval '1 day';

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_bookings_slot_updates on public.bookings;
create trigger trg_bookings_slot_updates
  after insert or update or delete on public.bookings
  for each row execute function public.notify_slot_update();

drop trigger if exists trg_blocked_slots_slot_updates on public.blocked_slots;
create trigger trg_blocked_slots_slot_updates
  after insert or update or delete on public.blocked_slots
  for each row execute function public.notify_slot_update();

-- 4. Publish the signal table to Supabase Realtime (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'slot_updates'
     )
  then
    alter publication supabase_realtime add table public.slot_updates;
  end if;
end $$;

-- 5. Refresh PostgREST schema cache so the table is visible immediately
notify pgrst, 'reload schema';
