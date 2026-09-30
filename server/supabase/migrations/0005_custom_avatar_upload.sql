-- Run manually in the Supabase SQL editor, after 0004_is_online_computed_field.sql.
-- Adds support for a custom, uploaded avatar (photo captured on the light
-- client's camera; the heavy client will later add its own upload path to
-- the same column/bucket). See docs/supabase-architecture.md.

-- Nullable: null means "use the predefined avatar in profiles.avatar",
-- matching the existing 12-image picker. Non-null replaces it.
alter table public.profiles
    add column if not exists custom_avatar_path text;

-- Column-level grants don't merge — re-issue the whole set (see 0002's
-- comment on why this exists at all: RLS governs rows, not columns).
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path) on public.profiles to authenticated;

-- Public bucket: avatars are shown to every player in the waiting room the
-- same way profiles.avatar already is (profiles SELECT is `using (true)` for
-- all authenticated users), so there's no reason to gate reads behind a
-- signed URL. Only object management (upload/replace/delete) is restricted
-- by RLS below. Object path convention: '{auth.uid()}/avatar.<ext>'.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Storage management calls (upload/list/remove via the client SDK) go
-- through RLS on storage.objects regardless of the bucket's public flag —
-- public only exempts the plain-URL read path. `(select auth.uid())` per
-- the RLS performance note in docs/supabase-architecture.md's known gaps:
-- write it this way from the start instead of adding another instance of
-- the per-row auth.uid() re-evaluation flagged there.
create policy "Avatar images are readable by authenticated users"
    on storage.objects for select
    to authenticated
    using (bucket_id = 'avatars');

create policy "Users can upload their own avatar"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'avatars'
        and (select auth.uid())::text = (storage.foldername(name))[1]
    );

create policy "Users can replace their own avatar"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'avatars'
        and (select auth.uid())::text = (storage.foldername(name))[1]
    )
    with check (
        bucket_id = 'avatars'
        and (select auth.uid())::text = (storage.foldername(name))[1]
    );

create policy "Users can delete their own avatar"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'avatars'
        and (select auth.uid())::text = (storage.foldername(name))[1]
    );
