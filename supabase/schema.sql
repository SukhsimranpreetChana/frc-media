create extension if not exists "pgcrypto";

create table if not exists public.media_clips (
  id uuid primary key default gen_random_uuid(),
  team_number text not null,
  year integer not null,
  video_url text not null,
  thumbnail_url text not null,
  approved boolean not null default false,
  title text,
  uploaded_by text,
  upload_group_id text,
  drive_folder_url text,
  credit_required boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  link text not null,
  cost_range text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.commission_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  link text not null,
  cost_range text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.footer_handles (
  id uuid primary key default gen_random_uuid(),
  handle text not null,
  link text not null,
  profile_image_url text,
  created_at timestamptz not null default now()
);

alter table public.commissions
  add column if not exists title text,
  add column if not exists link text,
  add column if not exists cost_range text,
  add column if not exists created_at timestamptz not null default now();

alter table public.commissions
  alter column created_at set default now();

alter table public.commission_requests
  add column if not exists title text,
  add column if not exists link text,
  add column if not exists cost_range text,
  add column if not exists created_at timestamptz not null default now();

alter table public.commission_requests
  alter column created_at set default now();

alter table public.footer_handles
  add column if not exists handle text,
  add column if not exists link text,
  add column if not exists profile_image_url text,
  add column if not exists created_at timestamptz not null default now();

alter table public.footer_handles
  alter column created_at set default now();

alter table public.media_clips
  add column if not exists approved boolean not null default false;

alter table public.media_clips
  add column if not exists uploaded_by text;

alter table public.media_clips
  add column if not exists upload_group_id text;

alter table public.media_clips
  add column if not exists drive_folder_url text;

alter table public.media_clips
  add column if not exists credit_required boolean not null default false;

alter table public.media_clips
  alter column approved set default false;

alter table public.media_clips
  alter column credit_required set default false;

alter table public.media_clips
  drop column if exists event,
  drop column if exists tags,
  drop column if exists media_type,
  drop column if exists icedrive_folder_url;

create index if not exists media_clips_team_number_idx
  on public.media_clips (team_number);

create index if not exists media_clips_year_idx
  on public.media_clips (year);

create index if not exists media_clips_approved_idx
  on public.media_clips (approved);

create index if not exists media_clips_upload_group_id_idx
  on public.media_clips (upload_group_id);

create index if not exists commissions_created_at_idx
  on public.commissions (created_at desc);

create index if not exists commission_requests_created_at_idx
  on public.commission_requests (created_at desc);

create index if not exists footer_handles_created_at_idx
  on public.footer_handles (created_at desc);

alter table public.media_clips enable row level security;
alter table public.commissions enable row level security;
alter table public.commission_requests enable row level security;
alter table public.footer_handles enable row level security;

drop policy if exists "Public can read media clips" on public.media_clips;
create policy "Public can read media clips"
  on public.media_clips
  for select
  using (approved = true);

drop policy if exists "Prototype admin can read pending media clips" on public.media_clips;
drop policy if exists "Public can submit pending media clips" on public.media_clips;
drop policy if exists "Prototype admin can update media clips" on public.media_clips;
drop policy if exists "Prototype admin can delete media clips" on public.media_clips;

drop policy if exists "Public can read commissions" on public.commissions;
create policy "Public can read commissions"
  on public.commissions
  for select
  using (true);

drop policy if exists "Public can submit commission requests" on public.commission_requests;
create policy "Public can submit commission requests"
  on public.commission_requests
  for insert
  with check (true);

drop policy if exists "Public cannot read commission requests" on public.commission_requests;

drop policy if exists "Public can read footer handles" on public.footer_handles;
create policy "Public can read footer handles"
  on public.footer_handles
  for select
  using (true);

-- Media uploads and admin moderation are performed by server-only routes using
-- SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS. Do not expose the service-role
-- key to client-side code or NEXT_PUBLIC_ variables.

-- Team brand kits: logos, colors, fonts, and guidelines submitted from the
-- Upload page. Files live in Google Drive under "Brand Kits/Team <number>".
create table if not exists public.team_brand_kits (
  id uuid primary key default gen_random_uuid(),
  team_number text not null,
  approved boolean not null default false,
  submitted_by text not null,
  submitter_role text,
  colors jsonb not null default '[]'::jsonb,
  fonts jsonb not null default '[]'::jsonb,
  files jsonb not null default '[]'::jsonb,
  guidelines_url text,
  notes text,
  drive_folder_url text,
  created_at timestamptz not null default now()
);

create index if not exists team_brand_kits_team_number_idx
  on public.team_brand_kits (team_number);

create index if not exists team_brand_kits_approved_idx
  on public.team_brand_kits (approved);

alter table public.team_brand_kits enable row level security;

drop policy if exists "Public can read approved brand kits" on public.team_brand_kits;
create policy "Public can read approved brand kits"
  on public.team_brand_kits
  for select
  using (approved = true);

-- Brand kit submissions and moderation also go through server-only routes
-- using the service-role key.

-- Competition entries. The 2026 edit contest may already have made this table,
-- so this also adds the newer columns and keeps any rows that are there.
create table if not exists public.competition_submissions (
  id uuid primary key default gen_random_uuid(),
  competition_number integer not null,
  handle text not null,
  submission_link text,
  file_url text not null,
  thumbnail_url text not null,
  drive_folder_url text,
  creativity_score integer check (creativity_score between 1 and 10),
  effort_score integer check (effort_score between 1 and 10),
  execution_score integer check (execution_score between 1 and 10),
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.competition_submissions
  add column if not exists team_number text,
  add column if not exists contact text,
  add column if not exists files jsonb not null default '[]'::jsonb;

-- Shirt designs don't need a public link.
alter table public.competition_submissions
  alter column submission_link drop not null;

-- Teams can submit again before the deadline, and the newest entry counts.
drop index if exists public.competition_submissions_one_per_handle_idx;

create index if not exists competition_submissions_competition_number_idx
  on public.competition_submissions (competition_number);

-- Entries include contact info, so only the site's server can touch this table.
alter table public.competition_submissions enable row level security;
revoke all on public.competition_submissions from anon, authenticated;
grant select, insert, update, delete on public.competition_submissions to service_role;
