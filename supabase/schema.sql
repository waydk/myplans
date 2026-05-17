-- SQL Editor в Supabase → New query → Run

create table if not exists public.vaults (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.vaults enable row level security;

create policy "vaults_select_own"
  on public.vaults for select
  using (auth.uid() = user_id);

create policy "vaults_insert_own"
  on public.vaults for insert
  with check (auth.uid() = user_id);

create policy "vaults_update_own"
  on public.vaults for update
  using (auth.uid() = user_id);

create policy "vaults_delete_own"
  on public.vaults for delete
  using (auth.uid() = user_id);
