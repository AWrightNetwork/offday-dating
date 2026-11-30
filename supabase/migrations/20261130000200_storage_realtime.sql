-- Off Day Dating — photo storage and realtime (Supabase-specific objects).

-- Private bucket: photos are never public URLs. Files live at "<user id>/<photo id>.jpg".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Members upload, replace and delete only inside their own folder.
create policy photos_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- A photo can be read by its owner and by members allowed to see the owner's profile.
create policy photos_viewer_read on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_view_photo_owner(((storage.foldername(name))[1])::uuid)
    )
  );

-- Realtime: messages and notifications stream to participants (RLS applies to realtime).
alter publication supabase_realtime add table public.messages, public.notifications;
