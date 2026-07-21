-- Relax row-level security so the app works with the anon key only.
-- Login is now static/client-side (no Supabase Auth session), so all reads and
-- writes go with the anon role. This grants anon (and authenticated) full
-- read/write on every table the app touches.
--
-- ⚠️ Security note: with these policies, anyone holding the (public) anon key can
-- read and write these tables. That is the trade-off of client-only static auth
-- on a personal site. The admin UI is the only thing that issues writes, but the
-- database itself is no longer the gatekeeper.

do $$
declare
  t text;
  tables text[] := array[
    'site_profile',
    'social_links',
    'projects',
    'certificates',
    'tasks',
    'skills',
    'education',
    'experience',
    'contact_info',
    'feedback',
    'publications',
    'achievements',
    'extracurriculars',
    'interests',
    'job_applications'
  ];
begin
  foreach t in array tables
  loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('alter table public.%I enable row level security', t);
      -- remove the old admin-only policy on job_applications (and any prior anon policy)
      execute format('drop policy if exists "admin_all_%s" on public.%I', t, t);
      execute format('drop policy if exists "anon_all_%s" on public.%I', t, t);
      execute format(
        'create policy "anon_all_%s" on public.%I for all to anon, authenticated using (true) with check (true)',
        t, t
      );
    end if;
  end loop;
end $$;

-- Allow anon uploads/reads on the image storage bucket (admin ImageUpload).
-- (The bucket itself must also be marked "Public" in Storage settings for
--  getPublicUrl links to load.)
drop policy if exists "anon_portfolio_images_all" on storage.objects;
create policy "anon_portfolio_images_all"
  on storage.objects
  for all
  to anon, authenticated
  using (bucket_id = 'portfolio-images')
  with check (bucket_id = 'portfolio-images');
