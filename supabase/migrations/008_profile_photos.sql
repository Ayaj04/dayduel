-- Private, account-owned photos. Active partners may read each other's photo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 2097152, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png'];

create policy profile_photos_read on storage.objects for select to authenticated
using (
  bucket_id = 'profile-photos' and (
    name like (select auth.uid())::text || '/%'
    or exists (
      select 1 from public.partnerships p
      where p.status = 'active' and (
        (p.requester_id = (select auth.uid()) and name like p.partner_id::text || '/%')
        or (p.partner_id = (select auth.uid()) and name like p.requester_id::text || '/%')
      )
    )
  )
);
create policy profile_photos_insert on storage.objects for insert to authenticated
with check (bucket_id = 'profile-photos' and name like (select auth.uid())::text || '/%');
create policy profile_photos_delete on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos' and name like (select auth.uid())::text || '/%');
