-- Job applications drafted/sent from the admin dashboard.
create table if not exists public.job_applications (
  id             text primary key,
  recruiter_email text,
  recruiter_name  text,
  company         text,
  position        text,
  subject         text,
  body            text,
  context_raw     text,
  status          text default 'draft',   -- 'draft' | 'sent'
  created_at      timestamptz default now(),
  sent_at         timestamptz
);

alter table public.job_applications enable row level security;

-- Access policies are set in 20260718_relax_rls_all_tables.sql (anon read/write,
-- since login is static/client-side and all traffic uses the anon key).
