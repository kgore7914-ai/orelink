-- =====================================================================
-- OreLink database, part 90: DEMO ACCOUNTS FOR TESTING
--
-- Creates 12 demo members you can sign in as (email + password), with
-- profiles, contact numbers, verification, an admin, a suspended member,
-- a member waiting for review and a brand-new member. Also adds 3 demo
-- partner labs so assays can be tested.
--
-- Every demo email ends in @orelink-demo.test. No email is ever sent.
-- Password for all of them:  OreLinkDemo!26
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Running it again is safe (it resets the demo accounts' passwords and
-- details, and leaves their listings and deals alone).
-- Then run:  node --env-file=.env.local scripts/demo/seed-demo.mjs
-- To remove everything demo later, run 91_demo_remove.sql.
-- =====================================================================

do $$
declare
  pw text := 'OreLinkDemo!26';
  adm uuid := '4c6077ed-6139-4a83-9ac4-ecd4762ddf52';
  r record;
begin
  for r in select * from (values
    -- id, email, first, last, role, plan, district, reason, scope, phone, kind
    ('4c6077ed-6139-4a83-9ac4-ecd4762ddf52'::uuid, 'admin@orelink-demo.test',         'Tendai',   'Moyo',      'buyer', 'Member',           'Other',      'look',  'both',  '+263771000001', 'admin'),
    ('2c6a739f-7d62-4a33-b0a1-90c6ce702124'::uuid, 'gold.seller@orelink-demo.test',   'Farai',    'Chikwanha', 'miner', 'Seller',           'Kadoma',     'sell',  'local', '+263771000002', 'verified'),
    ('2d4c1328-4c50-4919-a844-ed182ef7890a'::uuid, 'chrome.seller@orelink-demo.test', 'Rutendo',  'Ncube',     'miner', 'Seller',           'Shurugwi',   'sell',  'both',  '+263771000003', 'verified'),
    ('aeb6c4c4-ec3f-431c-8863-f4e696eab524'::uuid, 'equip.seller@orelink-demo.test',  'Blessing', 'Dube',      'miner', 'Seller',           'Kwekwe',     'equip', 'local', '+263771000004', 'verified'),
    ('48115218-ea9b-40fc-9f3f-3f114082b5aa'::uuid, 'fuel.seller@orelink-demo.test',   'Tatenda',  'Mutasa',    'miner', 'Seller',           'Mutare',     'sell',  'local', '+263771000005', 'verified'),
    ('7f2cdaee-e270-4d9d-afc6-cdd2b0a6ca3d'::uuid, 'services@orelink-demo.test',      'Nyasha',   'Sibanda',   'miner', 'Service provider', 'Gwanda',     'svc',   'local', '+263771000006', 'verified'),
    ('15ae5ddf-ff12-464f-aaaf-5386e2259043'::uuid, 'gold.buyer@orelink-demo.test',    'Kudzai',   'Mlambo',    'buyer', 'Buyer',            'Bindura',    'buy',   'local', '+263771000007', 'verified'),
    ('35eb098a-f70d-49d0-b840-44419feffae5'::uuid, 'intl.buyer@orelink-demo.test',    'Thabo',    'Nkosi',     'buyer', 'Buyer',            'Other',      'buy',   'intl',  '+27821000008',  'verified'),
    ('48ff4293-68b2-4951-bc1d-439562ace064'::uuid, 'equip.buyer@orelink-demo.test',   'Chipo',    'Marufu',    'buyer', 'Buyer',            'Zvishavane', 'equip', 'local', '+263771000009', 'verified'),
    ('19d3a841-41e8-4a14-be34-0973e084e6b0'::uuid, 'pending@orelink-demo.test',       'Tafadzwa', 'Gumbo',     'miner', 'Seller',           'Mazowe',     'sell',  'local', '+263771000010', 'pending'),
    ('78403678-a2d4-475e-b249-da544d5958a9'::uuid, 'new.member@orelink-demo.test',    'Rumbi',    'Chari',     'buyer', 'Buyer',            'Bikita',     'look',  'local', '+263771000011', 'new'),
    ('f782d4f9-f192-40ee-9a2e-99e1e491ee48'::uuid, 'suspended@orelink-demo.test',     'Simba',    'Banda',     'miner', 'Seller',           'Gwanda',     'sell',  'local', '+263771000012', 'suspended')
  ) as v(id, email, first, last, role, plan, district, reason, scope, phone, kind)
  loop
    -- 1. Login account (email already confirmed, so no email is sent)
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ('00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated', r.email,
            extensions.crypt(pw, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('demo', true),
            now() - interval '45 days', now(), '', '', '', '', '', '', '', '')
    on conflict (id) do update set encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()), updated_at = now();

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
    values (gen_random_uuid(), r.id, r.id::text, 'email',
            jsonb_build_object('sub', r.id::text, 'email', r.email, 'email_verified', true), now(), now(), now())
    on conflict (provider_id, provider) do nothing;
  end loop;

  -- The demo admin first, so the rest can be written "as an admin"
  -- (members are not allowed to mark their own phone as verified).
  insert into public.profiles (id, name, first_name, last_name, role, plan, district, reason, scope, via)
  values (adm, 'Tendai Moyo', 'Tendai', 'Moyo', 'buyer', 'Member', 'Other', 'look', 'both', 'gmail')
  on conflict (id) do nothing;
  insert into public.admins (user_id) values (adm) on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  for r in select * from (values
    ('2c6a739f-7d62-4a33-b0a1-90c6ce702124'::uuid, 'Farai',    'Chikwanha', 'miner', 'Seller',           'Kadoma',     'sell',  'local', '+263771000002', 'verified', 'nid'),
    ('2d4c1328-4c50-4919-a844-ed182ef7890a'::uuid, 'Rutendo',  'Ncube',     'miner', 'Seller',           'Shurugwi',   'sell',  'both',  '+263771000003', 'verified', 'nid'),
    ('aeb6c4c4-ec3f-431c-8863-f4e696eab524'::uuid, 'Blessing', 'Dube',      'miner', 'Seller',           'Kwekwe',     'equip', 'local', '+263771000004', 'verified', 'dl'),
    ('48115218-ea9b-40fc-9f3f-3f114082b5aa'::uuid, 'Tatenda',  'Mutasa',    'miner', 'Seller',           'Mutare',     'sell',  'local', '+263771000005', 'verified', 'nid'),
    ('7f2cdaee-e270-4d9d-afc6-cdd2b0a6ca3d'::uuid, 'Nyasha',   'Sibanda',   'miner', 'Service provider', 'Gwanda',     'svc',   'local', '+263771000006', 'verified', 'nid'),
    ('15ae5ddf-ff12-464f-aaaf-5386e2259043'::uuid, 'Kudzai',   'Mlambo',    'buyer', 'Buyer',            'Bindura',    'buy',   'local', '+263771000007', 'verified', 'nid'),
    ('35eb098a-f70d-49d0-b840-44419feffae5'::uuid, 'Thabo',    'Nkosi',     'buyer', 'Buyer',            'Other',      'buy',   'intl',  '+27821000008',  'verified', 'passport'),
    ('48ff4293-68b2-4951-bc1d-439562ace064'::uuid, 'Chipo',    'Marufu',    'buyer', 'Buyer',            'Zvishavane', 'equip', 'local', '+263771000009', 'verified', 'nid'),
    ('19d3a841-41e8-4a14-be34-0973e084e6b0'::uuid, 'Tafadzwa', 'Gumbo',     'miner', 'Seller',           'Mazowe',     'sell',  'local', '+263771000010', 'pending',  'nid'),
    ('78403678-a2d4-475e-b249-da544d5958a9'::uuid, 'Rumbi',    'Chari',     'buyer', 'Buyer',            'Bikita',     'look',  'local', '+263771000011', 'new',      'nid'),
    ('f782d4f9-f192-40ee-9a2e-99e1e491ee48'::uuid, 'Simba',    'Banda',     'miner', 'Seller',           'Gwanda',     'sell',  'local', '+263771000012', 'suspended','nid'),
    ('4c6077ed-6139-4a83-9ac4-ecd4762ddf52'::uuid, 'Tendai',   'Moyo',      'buyer', 'Member',           'Other',      'look',  'both',  '+263771000001', 'admin',    'nid')
  ) as v(id, first, last, role, plan, district, reason, scope, phone, kind, idt)
  loop
    -- 2. Profile (what other members see)
    insert into public.profiles (id, name, first_name, last_name, role, plan, district, reason, scope, via)
    values (r.id, r.first || ' ' || r.last, r.first, r.last, r.role, r.plan, r.district, r.reason, r.scope, 'gmail')
    on conflict (id) do update set name = excluded.name, first_name = excluded.first_name, last_name = excluded.last_name,
      role = excluded.role, plan = excluded.plan, district = excluded.district, reason = excluded.reason,
      scope = excluded.scope, closed_at = null;

    -- 3. Private contacts (WhatsApp number marked verified)
    insert into public.contacts (user_id, phone, phone_verified) values (r.id, r.phone, r.kind <> 'new')
    on conflict (user_id) do update set phone = excluded.phone, phone_verified = excluded.phone_verified;

    -- 4. Verification record (KYC details, paid fee)
    if r.kind <> 'new' then
      insert into public.kyc (user_id, id_type, details, pay_ref, submitted, submitted_at)
      values (r.id, r.idt,
              jsonb_build_object('dob', '1986-04-12', 'cit', case when r.scope = 'intl' then 'South Africa' else 'Zimbabwe' end,
                                 'idc', case when r.scope = 'intl' then 'South Africa' else 'Zimbabwe' end,
                                 'idno', 'DEMO-' || upper(left(replace(r.id::text, '-', ''), 6)),
                                 'adr', '12 Demo Street', 'town', r.district, 'prov', 'Midlands'),
              'DEMO-PAY-' || upper(left(replace(r.id::text, '-', ''), 6)), true, now() - interval '30 days')
      on conflict (user_id) do update set submitted = true, details = excluded.details, pay_ref = excluded.pay_ref;
    end if;

    if r.kind in ('verified', 'suspended', 'admin') then
      insert into public.verifications (user_id, docs, method, verified_by, verified_at)
      values (r.id, array['id_front','id_back','addr','selfie','biz1'], 'documents', adm, now() - interval '28 days')
      on conflict (user_id) do nothing;
    else
      delete from public.verifications where user_id = r.id;
    end if;

    if r.kind = 'suspended' then
      insert into public.suspensions (user_id, reason, suspended_by)
      values (r.id, 'Demo: suspended after reports of asking buyers to pay upfront', adm)
      on conflict (user_id) do nothing;
    else
      delete from public.suspensions where user_id = r.id;
    end if;
  end loop;

  -- 5. Demo partner labs (assays need at least one active lab)
  insert into public.labs (name, city, tests, fee, days)
  select v.* from (values
    ('Demo Assay Lab Harare',  'Harare',  'Gold fire assay, base metals, chrome (Cr2O3)', 'USD 45 per sample', '3 to 5 days'),
    ('Demo Minerals Lab Kwekwe', 'Kwekwe', 'Gold, chrome, lithium (Li2O)',              'USD 40 per sample', '4 to 6 days'),
    ('Demo Metallurgy Lab Bulawayo', 'Bulawayo', 'Lithium, tantalite, copper, coal quality', 'USD 60 per sample', '5 to 7 days')
  ) as v(name, city, tests, fee, days)
  where not exists (select 1 from public.labs l where l.name = v.name);
  -- 6. A suspicious listing from the suspended member (tests the safety
  --    warnings and the admin tools). Written here because a suspended
  --    member can no longer post from the app.
  insert into public.listings (user_id, kind, mineral, title, qty, unit, grade, assay, lic_type, lic_no, district, price, notes, art)
  select 'f782d4f9-f192-40ee-9a2e-99e1e491ee48', 'supply', 'Gold', 'Cheap gold bars, 5 kg, urgent sale', 5, 'kg', '99.9%', 'no',
         'Other', 'N/A', 'Gwanda', 'USD 40/g',
         'Urgent. Pay a small processing fee upfront by EcoCash and I deliver tomorrow. Guaranteed profit. (Demo scam listing for testing)',
         'm|Gold|bar|2'
  where not exists (select 1 from public.listings where user_id = 'f782d4f9-f192-40ee-9a2e-99e1e491ee48');
end $$;

-- Check: should list 12 demo members
select p.name, u.email, p.role, p.plan, p.district,
       exists (select 1 from public.admins a where a.user_id = p.id) as admin,
       exists (select 1 from public.verifications v where v.user_id = p.id) as verified,
       exists (select 1 from public.suspensions s where s.user_id = p.id) as suspended
from public.profiles p join auth.users u on u.id = p.id
where u.email like '%@orelink-demo.test' order by u.email;
