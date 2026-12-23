create table if not exists public.essay_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null check (jsonb_typeof(data) = 'object' and data->>'kind' in ('report','annotation')),
  legacy_id text,
  unique (user_id, legacy_id)
);

create index if not exists essay_reviews_user_created_idx
  on public.essay_reviews (user_id, created_at desc);

alter table public.essay_reviews enable row level security;
revoke all on public.essay_reviews from anon, authenticated;
grant select, insert on public.essay_reviews to authenticated;

create policy "Read own essay reviews" on public.essay_reviews
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own essay reviews" on public.essay_reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
