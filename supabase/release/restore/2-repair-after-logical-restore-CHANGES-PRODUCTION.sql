-- ONLY after restoring the do-it-yourself export (roles, schema, data) into a new or emptied Supabase project, and only
-- when 1-verify-after-restore-READ-ONLY.sql shows a false. Not needed after a Supabase backup restore.
-- Supabase's export leaves out changes we made to its auth and storage areas; this puts them back exactly as our
-- migrations wrote them (20261130000200 storage_realtime, 20261210000300 private_access_gate, 20261210000400
-- security_alerts). It touches no member rows. Safe to run twice. All or nothing.
begin;

-- Photos bucket stays private, with its limits (20261130000200)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Members write only in their own folder; photos are read by their owner and members allowed to see the owner
drop policy if exists photos_owner_insert on storage.objects;
create policy photos_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists photos_owner_update on storage.objects;
create policy photos_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists photos_owner_delete on storage.objects;
create policy photos_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists photos_viewer_read on storage.objects;
create policy photos_viewer_read on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_view_photo_owner(((storage.foldername(name))[1])::uuid)
    )
  );

-- Only members with access see or add photos (20261210000300)
drop policy if exists private_access_gate_photos on storage.objects;
create policy private_access_gate_photos on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'photos' or public.has_app_access())
  with check (bucket_id <> 'photos' or public.has_app_access());

-- Admins are alerted to every new account (20261210000400)
drop trigger if exists security_new_account on auth.users;
create trigger security_new_account after insert on auth.users for each row execute function public.on_new_account();

-- Live updates for chats and notifications (20261130000200)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                 and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                 and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

commit;
