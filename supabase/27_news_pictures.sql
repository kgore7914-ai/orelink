-- =====================================================================
-- OreLink database, part 27: each news story's own picture
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Needs part 22 (RSS news) first. Running it again is safe.
--
-- Some feeds (Mining Zimbabwe) send stories without a picture. For each
-- of those, OreLink opens the article page once and takes the picture the
-- publisher set for link previews (og:image, the one WhatsApp and Facebook
-- show). If the page has none, the story stays without a picture and the
-- app says "No picture from <source>". OreLink's own photos are never used
-- in News.
--
-- Check:  select title, img, img_tried_at from public.news_items order by published_at desc limit 20;
-- =====================================================================

alter table public.news_items add column if not exists img_tried_at timestamptz;
alter table public.news_items add column if not exists img_job bigint;
grant select on public.news_items to anon, authenticated;

-- Finds the preview picture in an article page.
create or replace function public.news_og_image(html text)
returns text language plpgsql immutable as $$
declare h text := left(coalesce(html, ''), 400000); m text[]; u text;
begin
  -- <meta property="og:image" content="..."> (either order, single or double quotes)
  m := regexp_match(h, '<meta[^>]+(?:property|name)\s*=\s*["''](?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["''][^>]*content\s*=\s*["'']([^"'']+)["'']', 'i');
  if m is null then
    m := regexp_match(h, '<meta[^>]+content\s*=\s*["'']([^"'']+)["''][^>]*(?:property|name)\s*=\s*["''](?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["'']', 'i');
  end if;
  u := btrim(replace(m[1], '&amp;', '&'));
  if u is null or u !~* '^https://' then return null; end if;   -- only secure pictures
  return left(u, 1000);
end $$;

-- 1. Open the pages of up to 25 stories that have no picture yet
create or replace function public.news_img_ask()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare it record; rid bigint;
begin
  for it in
    select id, link from public.news_items
    where img is null and img_tried_at is null and link ~* '^https://'
    order by published_at desc limit 25
  loop
    begin
      select net.http_get(
        url := it.link,
        headers := jsonb_build_object('User-Agent', 'OreLink news reader (+https://orelink.co.zw)', 'Accept', 'text/html'),
        timeout_milliseconds := 15000
      ) into rid;
      update public.news_items set img_job = rid, img_tried_at = now() where id = it.id;
    exception when others then
      update public.news_items set img_tried_at = now() where id = it.id;
    end;
  end loop;
end $$;

-- 2. Read the pages that have come back
create or replace function public.news_img_apply()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare it record; r record;
begin
  for it in select id, img_job, img_tried_at from public.news_items where img is null and img_job is not null loop
    select status_code, content into r from net._http_response where id = it.img_job;
    if not found then
      if it.img_tried_at < now() - interval '1 hour' then update public.news_items set img_job = null where id = it.id; end if;
      continue;   -- not back yet
    end if;
    update public.news_items
      set img = case when r.status_code = 200 then public.news_og_image(r.content) end, img_job = null
      where id = it.id;
  end loop;
end $$;

revoke all on function public.news_img_ask(), public.news_img_apply() from public, anon, authenticated;

-- After each news fetch: ask at :14 and :34, read at :18, :24, :38 and :44
select cron.unschedule(jobid) from cron.job where jobname in ('orelink-news-img-ask', 'orelink-news-img-ask2', 'orelink-news-img-apply', 'orelink-news-img-apply2', 'orelink-news-img-apply3', 'orelink-news-img-apply4');
select cron.schedule('orelink-news-img-ask',    '14 * * * *', 'select public.news_img_ask()');
select cron.schedule('orelink-news-img-ask2',   '34 * * * *', 'select public.news_img_ask()');
select cron.schedule('orelink-news-img-apply',  '18 * * * *', 'select public.news_img_apply()');
select cron.schedule('orelink-news-img-apply2', '24 * * * *', 'select public.news_img_apply()');
select cron.schedule('orelink-news-img-apply3', '38 * * * *', 'select public.news_img_apply()');
select cron.schedule('orelink-news-img-apply4', '44 * * * *', 'select public.news_img_apply()');

-- Start now (run "select public.news_img_apply();" after a minute to see pictures straight away)
select public.news_img_ask();
