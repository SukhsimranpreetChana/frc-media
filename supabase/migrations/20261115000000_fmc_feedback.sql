-- FMC feedback form (/fmc/feedback): bug reports, feature requests and
-- questions about the FMC plugins. Safe to run more than once.
--
-- The website saves feedback through /api/fmc-feedback with
-- SUPABASE_SERVICE_ROLE_KEY (server only), and the admin dashboard reads it
-- the same way. The anon key can insert a row (the same as commission
-- requests) but can never read, change or delete one.

create extension if not exists "pgcrypto";

create table if not exists public.fmc_feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null
    check (kind in ('bug', 'feature', 'question')),
  app text not null
    check (app in (
      'after-effects', 'premiere-pro', 'photoshop', 'illustrator', 'blender',
      'resolve', 'obs', 'figma', 'affinity', 'canva', 'camera-raw',
      'installer', 'other'
    )),
  fmc_version text not null
    check (char_length(fmc_version) between 1 and 20),
  os text not null
    check (os in ('windows', 'mac')),
  title text not null
    check (char_length(title) between 1 and 140),
  description text not null
    check (char_length(description) between 1 and 5000),
  contact text
    check (contact is null or char_length(contact) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists fmc_feedback_created_at_idx
  on public.fmc_feedback (created_at desc);

alter table public.fmc_feedback enable row level security;

drop policy if exists "Public can submit FMC feedback" on public.fmc_feedback;
create policy "Public can submit FMC feedback"
  on public.fmc_feedback
  for insert
  to anon, authenticated
  with check (true);

-- No select, update or delete policies: with RLS on, only the service role
-- (the admin dashboard's server routes) can read feedback. The grants are
-- removed as well, so a missing policy is never the only guard.
revoke select, update, delete, truncate on public.fmc_feedback from anon, authenticated;
