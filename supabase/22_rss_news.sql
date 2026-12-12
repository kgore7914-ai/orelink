-- =====================================================================
-- OreLink database, part 22: mining news from RSS feeds
--
-- Every hour the database asks a few free mining news feeds for their
-- latest headlines (the same way part 16 asks for metal prices), then
-- saves each story's headline, a short summary, picture, date and link.
-- The full article always opens on the source's own website.
--
--   Local         = Zimbabwe stories (Mining Zimbabwe, plus any story from
--                   the other feeds that mentions Zimbabwe or a Zimbabwe town)
--   International = everything else
--
-- Stories older than 30 days are removed. A feed that stops working does
-- not stop the others: each source keeps its last result in news_sources
-- (last_status, last_count), so you can see which one failed:
--   select id, name, last_status, last_count, last_ok from public.news_sources;
-- To turn a feed off:  update public.news_sources set enabled = false where id = 'mining-com';
--
-- Run this whole file once in the Supabase SQL Editor (after part 16).
-- Running it again is safe.
-- =====================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- The feeds
create table if not exists public.news_sources (
  id text primary key,
  name text not null,
  url text not null,
  scope text not null check (scope in ('local', 'intl')),
  zim_only boolean not null default false,   -- keep only stories that mention Zimbabwe
  enabled boolean not null default true,
  last_ok timestamptz,
  last_status text,
  last_count int
);
alter table public.news_sources enable row level security;
drop policy if exists "everyone reads news sources" on public.news_sources;
create policy "everyone reads news sources" on public.news_sources for select to anon, authenticated using (true);
grant select on public.news_sources to anon, authenticated;

insert into public.news_sources (id, name, url, scope, zim_only) values
  ('mining-zimbabwe',     'Mining Zimbabwe',      'https://miningzimbabwe.com/feed/',                   'local', false),
  ('mining-weekly-africa','Mining Weekly',        'https://www.miningweekly.com/page/africa/feed',      'local', true),
  ('mining-weekly',       'Mining Weekly',        'https://www.miningweekly.com/page/latest-news/feed', 'intl',  false),
  ('mining-com',          'MINING.com',           'https://www.mining.com/feed/',                       'intl',  false),
  ('mining-technology',   'Mining Technology',    'https://www.mining-technology.com/feed/',            'intl',  false),
  ('intl-mining',         'International Mining', 'https://im-mining.com/feed/',                        'intl',  false),
  ('global-mining-review','Global Mining Review', 'https://www.globalminingreview.com/rss/mining.xml',  'intl',  false)
on conflict (id) do update set name = excluded.name, url = excluded.url, scope = excluded.scope, zim_only = excluded.zim_only;

-- The stories
create table if not exists public.news_items (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.news_sources on delete cascade,
  scope text not null check (scope in ('local', 'intl')),
  title text not null,
  summary text,
  link text not null unique,
  img text,
  published_at timestamptz not null default now(),
  fetched_at timestamptz not null default now()
);
create index if not exists news_items_pub on public.news_items (scope, published_at desc);
alter table public.news_items enable row level security;
drop policy if exists "everyone reads news" on public.news_items;
create policy "everyone reads news" on public.news_items for select to anon, authenticated using (true);
grant select on public.news_items to anon, authenticated;

-- Remembers each request so the answer can be read a few minutes later
create table if not exists public.news_jobs (
  id bigint primary key,
  source_id text not null,
  asked_at timestamptz not null default now(),
  applied boolean not null default false
);
alter table public.news_jobs enable row level security;  -- nobody reads this from the app

-- Turn feed text into plain text: decode &amp; &#8217; etc., remove HTML tags, tidy spaces
create or replace function public.news_clean(t text)
returns text language plpgsql immutable as $$
declare m text[];
begin
  if t is null then return null; end if;
  for i in 1..2 loop   -- feeds often escape twice (HTML inside XML)
    t := replace(replace(replace(replace(replace(t, '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&apos;', '''');
    t := replace(t, '&nbsp;', ' ');
    loop
      m := regexp_match(t, '&#(x?)([0-9a-fA-F]+);');
      exit when m is null;
      t := replace(t, '&#' || m[1] || m[2] || ';',
        chr(case when m[1] = 'x' then ('x' || lpad(m[2], 8, '0'))::bit(32)::int else least(m[2]::int, 1114111) end));
    end loop;
    t := replace(t, '&amp;', '&');
  end loop;
  t := regexp_replace(t, '<!\[CDATA\[|\]\]>', '', 'g');
  t := regexp_replace(t, '<[^>]*>', ' ', 'g');
  t := regexp_replace(t, '\s+', ' ', 'g');
  return nullif(btrim(t), '');
end $$;

-- Does this story concern Zimbabwe?
create or replace function public.news_is_zim(t text)
returns boolean language sql immutable as $$
  select coalesce(t, '') ~* '(zimbabwe|harare|bulawayo|mutare|gweru|kwekwe|kadoma|masvingo|bindura|chinhoyi|marondera|zvishavane|shurugwi|hwange|beitbridge|mashonaland|matabeleland|manicaland|midlands province|great dyke|marange|zimplats|mimosa|kuvimba|caledonia mining|fidelity gold refinery|bikita|arcadia lithium|sandawana)'
$$;

-- 1. Ask every feed for its latest stories (answers arrive in the background)
create or replace function public.news_fetch()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare s record; rid bigint;
begin
  for s in select * from public.news_sources where enabled loop
    begin
      select net.http_get(
        url := s.url,
        headers := jsonb_build_object('User-Agent', 'OreLink news reader (+https://orelink.co.zw)', 'Accept', 'application/rss+xml, application/xml, text/xml'),
        timeout_milliseconds := 20000
      ) into rid;
      insert into public.news_jobs (id, source_id) values (rid, s.id) on conflict do nothing;
    exception when others then
      update public.news_sources set last_status = 'Could not ask: ' || left(sqlerrm, 120) where id = s.id;
    end;
  end loop;
  delete from public.news_jobs where asked_at < now() - interval '2 days';
  delete from public.news_items where published_at < now() - interval '30 days';
end $$;

-- 2. Read one feed's answer and save its stories. Returns how many were read.
create or replace function public.news_save(src public.news_sources, body text)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare
  doc xml; n int; i int; p text; ttl text; lnk text; dsc text; enc text; img text; pub timestamptz; sc text; got int := 0;
  ns text[] := array[array['media', 'http://search.yahoo.com/mrss/'], array['content', 'http://purl.org/rss/1.0/modules/content/']];
begin
  body := regexp_replace(body, '^[^<]*', '');                    -- stray bytes before the XML
  body := regexp_replace(body, '<!DOCTYPE[^>]*>', '', 'i');
  doc := xmlparse(document body);
  n := coalesce(array_length(xpath('//item', doc), 1), 0);
  for i in 1..least(n, 40) loop
    p := '(//item)[' || i || ']';
    ttl := public.news_clean((xpath('string(' || p || '/title)', doc))[1]::text);
    lnk := btrim((xpath('string(' || p || '/link)', doc))[1]::text);
    if ttl is null or lnk is null or lnk !~ '^https?://' then continue; end if;
    lnk := replace(lnk, '&amp;', '&');
    dsc := (xpath('string(' || p || '/description)', doc))[1]::text;
    enc := (xpath('string(' || p || '/content:encoded)', doc, ns))[1]::text;
    -- picture: media tags, an image enclosure, Mining Weekly's image_url, or the first <img> in the text
    img := nullif(btrim(coalesce(
      nullif((xpath('string(' || p || '/media:content/@url)', doc, ns))[1]::text, ''),
      nullif((xpath('string(' || p || '/media:thumbnail/@url)', doc, ns))[1]::text, ''),
      nullif((xpath('string(' || p || '/enclosure[starts-with(@type,"image")]/@url)', doc))[1]::text, ''),
      nullif((xpath('string(' || p || '/image_url)', doc))[1]::text, ''),
      (regexp_match(replace(replace(coalesce(enc, '') || ' ' || coalesce(dsc, ''), '&lt;', '<'), '&quot;', '"'), '<img[^>]+src="(https?://[^"]+)"', 'i'))[1]
    )), '');
    if img is not null then img := replace(img, '&amp;', '&'); end if;
    if img is not null and img !~ '^https://' then img := null; end if;   -- only secure pictures
    dsc := public.news_clean(coalesce(nullif(dsc, ''), enc));
    dsc := nullif(btrim(regexp_replace(coalesce(dsc, ''), '(The post.{0,250}appeared first on.*|Continue reading.*|Read more.*)$', '', 'i')), '');
    if dsc is not null and length(dsc) > 260 then
      dsc := regexp_replace(left(dsc, 260), '\s+\S*$', '') || '…';
    end if;
    begin
      pub := btrim((xpath('string(' || p || '/pubDate)', doc))[1]::text)::timestamptz;
    exception when others then pub := now();
    end;
    if pub is null or pub > now() + interval '1 day' then pub := now(); end if;
    if pub < now() - interval '30 days' then continue; end if;
    if src.zim_only and not public.news_is_zim(ttl || ' ' || coalesce(dsc, '')) then continue; end if;
    sc := case when src.scope = 'local' or public.news_is_zim(ttl || ' ' || coalesce(dsc, '')) then 'local' else 'intl' end;
    insert into public.news_items (source_id, scope, title, summary, link, img, published_at)
      values (src.id, sc, left(ttl, 300), dsc, left(lnk, 1000), left(img, 1000), pub)
      on conflict (link) do update set img = coalesce(public.news_items.img, excluded.img);
    got := got + 1;
  end loop;
  return got;
end $$;

-- 3. Read all answers that have arrived
create or replace function public.news_apply()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare j record; r record; s public.news_sources; got int;
begin
  for j in select * from public.news_jobs where not applied order by asked_at loop
    select * into r from net._http_response where id = j.id;
    if r is null then continue; end if;          -- not back yet
    update public.news_jobs set applied = true where id = j.id;
    select * into s from public.news_sources where id = j.source_id;
    if s.id is null then continue; end if;
    if r.status_code is distinct from 200 or r.content is null then
      update public.news_sources set last_status = 'Feed answered ' || coalesce(r.status_code::text, 'nothing') || coalesce(' ' || left(r.error_msg, 100), '') where id = s.id;
      continue;
    end if;
    begin
      got := public.news_save(s, r.content);
      update public.news_sources set last_ok = now(), last_status = 'OK', last_count = got where id = s.id;
    exception when others then
      update public.news_sources set last_status = 'Could not read feed: ' || left(sqlerrm, 120) where id = s.id;
    end;
  end loop;
end $$;

revoke all on function public.news_fetch(), public.news_apply(), public.news_save(public.news_sources, text) from public, anon, authenticated;

-- Every hour: ask at :07, read the answers at :12 and again at :20 (for slow feeds)
select cron.unschedule(jobid) from cron.job where jobname in ('orelink-news-fetch', 'orelink-news-apply', 'orelink-news-apply2');
select cron.schedule('orelink-news-fetch',  '7 * * * *',  'select public.news_fetch()');
select cron.schedule('orelink-news-apply',  '12 * * * *', 'select public.news_apply()');
select cron.schedule('orelink-news-apply2', '20 * * * *', 'select public.news_apply()');

-- First fetch now, so news appears within a few minutes instead of the next hour.
-- (Run "select public.news_apply();" yourself after a minute if you can't wait for :12.)
select public.news_fetch();
