-- Queue of LinkedIn posts captured by the browser extension, scored + drafted by
-- the `screen-posts` Edge Function, and reviewed in the admin "Review Queue".
create table if not exists public.application_queue (
  id              text primary key,
  post_text       text not null,     -- raw LinkedIn post text captured from the feed
  relevant        boolean default false,
  fit_score       int default 0,     -- 0-100, how well it matches the candidate
  reason          text,              -- one line: why it is / isn't a fit
  recruiter_email text,
  recruiter_name  text,
  company         text,
  position        text,
  subject         text,
  body            text,
  source          text default 'linkedin',
  status          text default 'pending',  -- 'pending' | 'sent' | 'rejected'
  created_at      timestamptz default now(),
  sent_at         timestamptz
);

alter table public.application_queue enable row level security;

-- Static/client-side login → the admin app uses the anon key, so grant anon
-- read/write (same model as 20260718_relax_rls_all_tables.sql). The Edge Function
-- inserts with the service-role key and bypasses RLS regardless.
drop policy if exists "anon_select_application_queue" on public.application_queue;
drop policy if exists "anon_insert_application_queue" on public.application_queue;
drop policy if exists "anon_update_application_queue" on public.application_queue;
drop policy if exists "anon_delete_application_queue" on public.application_queue;

create policy "anon_select_application_queue" on public.application_queue for select using (true);
create policy "anon_insert_application_queue" on public.application_queue for insert with check (true);
create policy "anon_update_application_queue" on public.application_queue for update using (true) with check (true);
create policy "anon_delete_application_queue" on public.application_queue for delete using (true);
