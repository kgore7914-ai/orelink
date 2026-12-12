-- OreLink: automatic checks on verification documents
-- Stores what the free face check and document reader found, so the
-- member sees it and the OreLink team sees it next to each document.
-- Results are worked out on the member's device: the team still decides.
-- Run once in Supabase -> SQL Editor.

alter table public.kyc_docs add column if not exists checks jsonb;
