-- =====================================================================
-- OreLink database, part 4: allow videos in news posts
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Raises the public "media" folder limit from 5 MB to 50 MB per file.
-- Listing photos are still shrunk to about 200 KB before upload.
-- =====================================================================
update storage.buckets set file_size_limit = 52428800 where id = 'media';
