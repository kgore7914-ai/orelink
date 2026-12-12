// =====================================================================
// OreLink demo data + backend test
//
// Run AFTER supabase/90_demo_accounts.sql, from the orelink folder:
//   node --env-file=.env.local scripts/demo/seed-demo.mjs
//
// What it does, signed in as each demo member (so every Supabase security
// rule is checked exactly as the app would hit it):
//   1. Downloads free-to-use mineral and equipment photos from Wikimedia
//      Commons (public domain / Creative Commons only) into
//      scripts/demo/photos, with CREDITS.md listing author and licence.
//   2. Posts listings, equipment, a mine for sale, fuel, services and
//      buyer requests with those photos.
//   3. Runs deals through every stage: questions, offers, counter-offers,
//      signing, assay, OreLink desk steps, ratings.
//   4. Checks the rules that must say NO (unverified members posting,
//      a buyer running the OreLink desk, reading someone's phone, ...).
//   5. Prints PASS / FAIL for every step.
// Running it again is safe: things already there are reused, not doubled.
// =====================================================================
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.\nRun from the orelink folder:  node --env-file=.env.local scripts/demo/seed-demo.mjs')
  process.exit(1)
}

const PW = 'OreLinkDemo!26'
const U = {
  admin: ['admin@orelink-demo.test', '4c6077ed-6139-4a83-9ac4-ecd4762ddf52'],
  goldSeller: ['gold.seller@orelink-demo.test', '2c6a739f-7d62-4a33-b0a1-90c6ce702124'],
  chromeSeller: ['chrome.seller@orelink-demo.test', '2d4c1328-4c50-4919-a844-ed182ef7890a'],
  equipSeller: ['equip.seller@orelink-demo.test', 'aeb6c4c4-ec3f-431c-8863-f4e696eab524'],
  fuelSeller: ['fuel.seller@orelink-demo.test', '48115218-ea9b-40fc-9f3f-3f114082b5aa'],
  services: ['services@orelink-demo.test', '7f2cdaee-e270-4d9d-afc6-cdd2b0a6ca3d'],
  goldBuyer: ['gold.buyer@orelink-demo.test', '15ae5ddf-ff12-464f-aaaf-5386e2259043'],
  intlBuyer: ['intl.buyer@orelink-demo.test', '35eb098a-f70d-49d0-b840-44419feffae5'],
  equipBuyer: ['equip.buyer@orelink-demo.test', '48ff4293-68b2-4951-bc1d-439562ace064'],
  pending: ['pending@orelink-demo.test', '19d3a841-41e8-4a14-be34-0973e084e6b0'],
  newbie: ['new.member@orelink-demo.test', '78403678-a2d4-475e-b249-da544d5958a9'],
  suspended: ['suspended@orelink-demo.test', 'f782d4f9-f192-40ee-9a2e-99e1e491ee48'],
}
const DC = { Kadoma: [-18.33, 29.92], Kwekwe: [-18.93, 29.81], Shurugwi: [-19.67, 30.01], Mazowe: [-17.51, 30.97], Bindura: [-17.3, 31.33], Gwanda: [-20.94, 29], Zvishavane: [-20.33, 30.03], Mutare: [-18.97, 32.67], Bikita: [-20.08, 31.65], Other: [-17.83, 31.05] }
const near = (d, i) => ({ district: d, lat: +(DC[d][0] + 0.02 * Math.sin(i * 2.1)).toFixed(5), lng: +(DC[d][1] + 0.02 * Math.cos(i * 1.7)).toFixed(5) })

// ---------------------------------------------------------------- report
const results = []
async function step(name, fn) {
  try {
    const r = await fn()
    results.push(['PASS', name]); console.log('  PASS  ' + name + (typeof r === 'string' ? '  (' + r + ')' : ''))
    return r
  } catch (e) {
    results.push(['FAIL', name, e.message]); console.log('  FAIL  ' + name + '\n        -> ' + e.message)
    return null
  }
}
// A rule that must refuse. PASS when Supabase says no.
async function mustFail(name, fn) {
  let err = null
  try { const r = await fn(); if (r && r.error) err = r.error; else if (Array.isArray(r && r.data) && r.data.length === 0 && r.emptyIsNo) err = { message: 'no rows' } } catch (e) { err = e }
  if (err) { results.push(['PASS', name]); console.log('  PASS  ' + name + '  (refused: ' + String(err.message || err).slice(0, 70) + ')') }
  else { results.push(['FAIL', name, 'was allowed but should be refused']); console.log('  FAIL  ' + name + '\n        -> was allowed but should be refused') }
}
const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data }

// ---------------------------------------------------------------- sign in
const C = {}
async function as(k) {
  if (C[k]) return C[k]
  const c = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await c.auth.signInWithPassword({ email: U[k][0], password: PW })
  if (error) throw new Error('Sign-in failed for ' + U[k][0] + ': ' + error.message + ' (did you run 90_demo_accounts.sql?)')
  return (C[k] = c)
}

// ---------------------------------------------------------------- photos
const PHOTO_DIR = join(HERE, 'photos')
const credits = existsSync(join(PHOTO_DIR, 'credits.json')) ? JSON.parse(readFileSync(join(PHOTO_DIR, 'credits.json'), 'utf8')) : {}
const OKLIC = /public domain|^pd|cc0|cc[ -]by/i
const BAD = /map|diagram|logo|stamp|coin|chart|drawing|illustration|svg|label|scheme|plan\b|graph|banknote|poster/i

async function commons(term) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: term + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '30',
    prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280', origin: '*',
  })
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers: { 'User-Agent': 'OreLinkDemoSeed/1.0 (test data script)' } })
  if (!r.ok) throw new Error('Wikimedia search failed: HTTP ' + r.status)
  const j = await r.json()
  return Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index).map((p) => {
    const ii = p.imageinfo[0], m = ii.extmetadata || {}
    const strip = (s) => String((s && s.value) || '').replace(/<[^>]+>/g, '').trim()
    return { title: p.title, mime: ii.mime, w: ii.width, h: ii.height, thumb: ii.thumburl, page: ii.descriptionurl, lic: strip(m.LicenseShortName), author: strip(m.Artist).slice(0, 120) }
  }).filter((x) => x.mime === 'image/jpeg' && x.w >= 900 && x.w >= x.h * 0.9 && OKLIC.test(x.lic) && !BAD.test(x.title))
}

// key -> local file path. Searches each term until a usable free photo is found.
// Falls back to OreLink's own pictures in /public if Wikimedia can't be reached.
async function photo(key, terms, fallback) {
  mkdirSync(PHOTO_DIR, { recursive: true })
  const file = join(PHOTO_DIR, key + '.jpg')
  if (existsSync(file)) return file
  for (const t of terms) {
    try {
      const hits = await commons(t)
      for (const h of hits.slice(0, 3)) {
        const r = await fetch(h.thumb, { headers: { 'User-Agent': 'OreLinkDemoSeed/1.0 (test data script)' } })
        if (!r.ok) continue
        writeFileSync(file, Buffer.from(await r.arrayBuffer()))
        credits[key] = { title: h.title.replace(/^File:/, ''), author: h.author, licence: h.lic, source: h.page }
        writeCredits()
        return file
      }
    } catch (e) { /* try the next term */ }
  }
  if (fallback && existsSync(join(ROOT, 'public', fallback))) { credits[key] = { title: fallback, author: 'OreLink', licence: 'OreLink own picture', source: '/public/' + fallback }; writeCredits(); return join(ROOT, 'public', fallback) }
  return null
}
function writeCredits() {
  writeFileSync(join(PHOTO_DIR, 'credits.json'), JSON.stringify(credits, null, 2))
  const md = ['# Demo photo credits', '', 'Downloaded from Wikimedia Commons by seed-demo.mjs. Only public-domain and Creative Commons photos are used.', '', '| Photo | Title | Author | Licence | Source |', '|---|---|---|---|---|']
  for (const [k, c] of Object.entries(credits)) md.push(`| ${k} | ${c.title} | ${c.author || 'unknown'} | ${c.licence} | ${c.source} |`)
  writeFileSync(join(PHOTO_DIR, 'CREDITS.md'), md.join('\n') + '\n')
}

async function upload(who, key, file) {
  if (!file) return null
  const c = await as(who)
  const ext = (file.match(/\.(jpe?g|png|webp)$/i) || [0, 'jpg'])[1].toLowerCase().replace('jpeg', 'jpg')
  const path = U[who][1] + '/demo-' + key + '.' + ext
  const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext]
  const { error } = await c.storage.from('media').upload(path, readFileSync(file), { contentType: type, upsert: true })
  if (error) throw new Error('Photo upload failed (' + key + '): ' + error.message)
  return path
}

// ---------------------------------------------------------------- items
// [table, owner, photo key, search terms, fallback picture, row]
const ITEMS = [
  ['listings', 'goldSeller', 'gold-nuggets', ['gold nuggets', 'alluvial gold nugget'], 'prices/gold.jpg',
    { kind: 'supply', mineral: 'Gold', title: 'Alluvial gold, 250 g, Kadoma', qty: 250, unit: 'g', grade: '22 carat (about 91.6%)', assay: 'yes', lic_type: 'Registered mining claim', lic_no: 'KDM-RC-10442', price: 'USD 84/g', notes: 'Washed alluvial gold from our registered claim on the Muzvezve river. Fidelity-format paperwork available. Viewing by appointment through OreLink.', ...near('Kadoma', 1) }],
  ['listings', 'goldSeller', 'gold-ore', ['gold ore quartz', 'gold bearing quartz'], 'home/gold.jpg',
    { kind: 'supply', mineral: 'Gold', title: 'Gold ore, 30 t at 6 g/t', qty: 30, unit: 'tonnes', grade: '6 g/t (lab tested Oct 2026)', assay: 'yes', lic_type: 'Registered mining claim', lic_no: 'KDM-RC-10442', price: 'USD 120/t', notes: '[Gold ore] Stockpiled ore at the shaft head, ready for milling. Truck access on gravel road.', ...near('Kadoma', 2) }],
  ['listings', 'goldSeller', 'gold-sponge', ['gold sponge', 'gold grains'], 'prices/gold.jpg',
    { kind: 'supply', mineral: 'Gold', title: 'Gold sponge, 100 g (SOLD)', qty: 100, unit: 'g', grade: '85%', assay: 'yes', lic_type: 'Registered mining claim', lic_no: 'KDM-RC-10442', price: 'USD 78/g', notes: 'Sold through OreLink last month.', sold: true, ...near('Kadoma', 3) }],
  ['listings', 'chromeSeller', 'chrome-ore', ['chromite ore', 'chromite'], 'prices/chrome.jpg',
    { kind: 'supply', mineral: 'Chrome', title: 'Chrome ore lumps, 500 t, 42% Cr2O3', qty: 500, unit: 'tonnes', grade: '42% Cr2O3', assay: 'yes', lic_type: 'Special grant', lic_no: 'SG-SHU-2291', price: 'USD 165/t', notes: 'Great Dyke chromite, lumpy ore 10 to 150 mm. Stockpiled at Shurugwi, loading with our own front loader.', ...near('Shurugwi', 1) }],
  ['listings', 'chromeSeller', 'lithium-ore', ['petalite', 'spodumene', 'lepidolite'], 'prices/lithium.jpg',
    { kind: 'supply', mineral: 'Lithium', title: 'Petalite ore, 200 t, 4.2% Li2O', qty: 200, unit: 'tonnes', grade: '4.2% Li2O', assay: 'no', lic_type: 'Mining lease', lic_no: 'ML-ZVI-0087', price: 'USD 410/t', notes: 'For sale to licensed local processors only (raw lithium export is banned).', ...near('Zvishavane', 4) }],
  ['listings', 'chromeSeller', 'tantalite', ['tantalite', 'coltan ore'], null,
    { kind: 'supply', mineral: 'Tantalite', title: 'Tantalite concentrate, 2 t, 30% Ta2O5', qty: 2, unit: 'tonnes', grade: '30% Ta2O5', assay: 'yes', lic_type: 'Registered mining claim', lic_no: 'BKT-RC-3310', price: 'USD 95/kg', notes: 'Hand-sorted concentrate, bagged in 50 kg bags.', ...near('Bikita', 1) }],
  ['listings', 'chromeSeller', 'copper-ore', ['malachite copper ore', 'chalcopyrite'], 'prices/copper.jpg',
    { kind: 'supply', mineral: 'Copper', title: 'Copper oxide ore, 80 t (expired)', qty: 80, unit: 'tonnes', grade: '3.5% Cu', assay: 'no', lic_type: 'Registered mining claim', lic_no: 'SHU-RC-5520', price: 'USD 140/t', notes: 'Older listing for testing: it should no longer show in the market (over 30 days).', ...near('Shurugwi', 2), _age: 40 }],
  ['listings', 'fuelSeller', 'diesel-tanker', ['fuel tanker truck', 'diesel tanker'], 'img/ptrk.jpg',
    { kind: 'supply', fuel: true, mineral: 'Diesel', title: 'Diesel 50 ppm, delivered to site', qty: 20000, unit: 'litres', grade: '50 ppm', lic_type: 'Fuel dealer licence', lic_no: 'ZERA-FD-7731', price: 'USD 1.45/litre', notes: 'Bulk diesel delivered by our 20,000 litre tanker anywhere in Manicaland and the Midlands.', ...near('Mutare', 1) }],
  ['listings', 'fuelSeller', 'solar-panels', ['solar panels installation', 'solar panel array'], null,
    { kind: 'supply', fuel: true, mineral: 'Solar equipment', title: '20 kW solar kit for mine camps', qty: 3, unit: 'units', grade: 'Tier 1 panels, 2 x 10 kWh batteries', lic_type: 'Solar installer registration', lic_no: 'ZERA-SI-0412', price: 'USD 14,500/unit', notes: 'Supply and installation. Runs a small camp, lighting and a borehole pump.', ...near('Mutare', 2) }],
  ['listings', 'goldBuyer', 'gold-bar', ['gold bars', 'gold bullion'], 'prices/gold.jpg',
    { kind: 'demand', mineral: 'Gold', title: 'Buying gold: up to 2 kg a month', qty: 2, unit: 'kg', grade: 'Any, tested on site', assay: 'no', lic_type: 'Gold buyer or dealer licence', lic_no: 'FGR-AG-1188', price: 'USD 82/g', notes: 'Licensed Fidelity agent in Bindura. Paying through the OreLink holding account only.', ...near('Bindura', 1) }],
  ['listings', 'intlBuyer', 'lithium-concentrate', ['spodumene', 'lithium ore'], 'prices/lithium.jpg',
    { kind: 'demand', mineral: 'Lithium', title: 'Wanted: lithium concentrate, 1,000 t', qty: 1000, unit: 'tonnes', grade: 'Min 5.5% Li2O', assay: 'yes', price: 'USD 900/t', notes: 'For our licensed processing partner. Long-term offtake possible.', ...near('Other', 1) }],
  ['listings', 'intlBuyer', 'chrome-wanted', ['chromite', 'chrome ore'], 'prices/chrome.jpg',
    { kind: 'demand', mineral: 'Chrome', title: 'Wanted: chrome ore 5,000 t monthly', qty: 5000, unit: 'tonnes', grade: '40% Cr2O3 or better', assay: 'yes', price: 'USD 170/t', notes: 'Delivered to Gweru siding. MMCZ paperwork handled by us.', ...near('Other', 2) }],
  ['listings', 'equipBuyer', 'coal', ['coal lumps', 'bituminous coal'], null,
    { kind: 'demand', mineral: 'Coal', title: 'Wanted: thermal coal, 300 t', qty: 300, unit: 'tonnes', grade: 'CV above 6,000 kcal/kg', assay: 'no', price: 'USD 95/t', notes: 'For boilers at our processing plant.', ...near('Zvishavane', 2) }],
  ['equipment', 'equipSeller', 'excavator', ['excavator mining', 'hydraulic excavator'], 'home/exc.jpg',
    { title: 'CAT 320D excavator, 2016', cat: 'Other', cond: 'Used', mine: false, price: 'USD 85,000', notes: '9,800 hours, new bucket teeth, full service history. Can be seen working in Kwekwe.', ...near('Kwekwe', 1) }],
  ['equipment', 'equipSeller', 'drill-rig', ['drilling rig exploration', 'drill rig'], 'home/drill.jpg',
    { title: 'Reverse circulation drill rig', cat: 'Drills', cond: 'Used', mine: false, price: 'USD 120,000', notes: 'Truck-mounted RC rig with compressor, drill rods to 150 m.', ...near('Kwekwe', 2) }],
  ['equipment', 'equipSeller', 'jaw-crusher', ['jaw crusher', 'rock crusher'], 'home/crush.jpg',
    { title: 'Jaw crusher 400 x 600, with motor', cat: 'Crushers and mills', cond: 'Refurbished', mine: false, price: 'USD 18,500', notes: '30 kW motor, 15 to 60 t per hour. Rebuilt in 2026.', ...near('Kwekwe', 3) }],
  ['equipment', 'equipSeller', 'generator', ['diesel generator', 'generator set'], null,
    { title: '100 kVA diesel generator', cat: 'Generators', cond: 'Used', mine: false, price: 'USD 11,000', notes: 'Silent canopy, 4,100 hours, auto-start panel.', ...near('Kwekwe', 4) }],
  ['equipment', 'equipSeller', 'pump', ['centrifugal pump', 'water pump'], null,
    { title: 'Submersible dewatering pump, 15 kW', cat: 'Pumps', cond: 'New', mine: false, price: 'USD 3,200', notes: 'For shafts up to 80 m. Includes 50 m cable and float switch.', ...near('Kwekwe', 5) }],
  ['equipment', 'equipSeller', 'tipper', ['dump truck mining', 'tipper truck'], 'home/dump.jpg',
    { title: '30 t tipper truck, Howo', cat: 'Vehicles', cond: 'Used', mine: false, price: 'USD 38,000', notes: 'Good tyres, registered and roadworthy.', ...near('Kwekwe', 6) }],
  ['equipment', 'goldSeller', 'gold-mine', ['gold mine headframe', 'small mine shaft headgear'], 'landing/mk-mines.webp',
    { title: 'Gold mine for sale, 10 blocks, Kadoma', cat: 'Mines for sale', cond: 'For sale', mine: true, price: 'USD 450,000', notes: 'Mineral: Gold. Registration: Registered claim. Size: 10 blocks. Shaft to 60 m, 3-phase power on site, mill house and compound.', ...near('Kadoma', 4) }],
  ['services', 'services', 'core-drilling', ['core drilling', 'diamond drilling core'], 'home/drill.jpg',
    { cat: 'Mining contractors', sub: 'Drilling and blasting contractors', title: 'Diamond core drilling, per metre', price: 'USD 65/m', notes: 'Exploration and resource drilling. Logging and core boxes included.', ...near('Gwanda', 1) }],
  ['services', 'services', 'assay-lab', ['assay laboratory', 'fire assay laboratory'], 'home/qa-doc.png',
    { cat: 'Mineral processors', sub: 'Assay laboratories and metallurgical testwork', title: 'Gold and base metal assays, 4-day turnaround', price: 'USD 40/sample', notes: 'Fire assay and AAS. Certificates emailed and posted to the OreLink deal room.', ...near('Gwanda', 2) }],
  ['services', 'services', 'lowbed', ['lowbed truck', 'heavy haulage truck'], 'img/truck.jpg',
    { cat: 'Mineral transport, weighing and sampling', title: 'Ore haulage and lowbed hire', price: 'USD 2.10/km', notes: '30 t side tippers and a 50 t lowbed. Weighbridge tickets on every load.', ...near('Gwanda', 3) }],
  ['services', 'services', 'geologist', ['geologist field work', 'geological mapping'], 'home/prof.jpg',
    { cat: 'Geologists, surveyors and exploration consultants', title: 'Registered geologist: site visits and reports', price: 'USD 350/day', notes: 'Claim pegging checks, sampling plans and resource reports for buyers and banks.', ...near('Gwanda', 4) }],
]

const ID = {} // photo key -> { table, id, owner, row }

async function seedItems() {
  console.log('\n2. Listings with photos')
  for (const [table, who, key, terms, fb, row0] of ITEMS) {
    await step(`${who} posts ${table}: ${row0.title}`, async () => {
      const c = await as(who)
      const uid = U[who][1]
      const ex = await c.from(table).select('id').eq('user_id', uid).eq('title', row0.title).maybeSingle()
      const { _age, ...row } = row0
      if (ex.data) { ID[key] = { table, id: ex.data.id, owner: who, row }; return 'already there' }
      const file = await photo(key, terms, fb)
      row.img_path = await upload(who, key, file)
      if (!row.img_path) row.art = table === 'listings' ? 'm|' + row.mineral + '|heap|2' : table === 'equipment' ? 'e|' + row.cat + '|x|2' : 's|' + row.cat + '|x|2'
      const d = ok(await c.from(table).insert(row).select('id').single())
      if (_age) ok(await c.from(table).update({ created_at: new Date(Date.now() - _age * 864e5).toISOString() }).eq('id', d.id))
      ID[key] = { table, id: d.id, owner: who, row }
      return credits[key] ? 'photo: ' + credits[key].licence : 'no photo found, artwork used'
    })
  }
}

// ---------------------------------------------------------------- deals
const SIG = 'data:image/png;base64,' + readFileSync(join(HERE, 'signature.png')).toString('base64')
const AGREEMENT_VERSION = 'v1-2026-11'

async function thread(buyerOrAsker, key) {
  const it = ID[key]
  if (!it) throw new Error('Listing ' + key + ' was not created')
  const c = await as(buyerOrAsker), me = U[buyerOrAsker][1]
  const ex = await c.from('threads').select('*').eq('item_type', it.table).eq('item_id', it.id).eq('other', me).maybeSingle()
  if (ex.data) return { t: ex.data, fresh: false }
  const t = ok(await c.from('threads').insert({ item_type: it.table, item_id: it.id, title: it.row.title, owner: U[it.owner][1], other: me }).select('*').single())
  return { t, fresh: true }
}
const rpc = async (who, fn, args) => ok(await (await as(who)).rpc(fn, args))
async function ask(who, t, q) { await rpc(who, 'ask_question', { t: t.id, q }) }
async function answer(who, t, q, ans) {
  const c = await as(who)
  const m = ok(await c.from('messages').select('id,data').eq('thread_id', t.id).eq('kind', 'question').order('created_at', { ascending: false }))
  const mm = m.find((x) => x.data && x.data.q === q && x.data.answer == null)
  if (!mm) throw new Error('Question ' + q + ' not found')
  await rpc(who, 'answer_question', { m: mm.id, ans })
}
const offer = (who, t, pn, qn, unit) => rpc(who, 'deal_action', { t: t.id, act: 'offer', pn, qn, unit })
const act = (who, t, a) => rpc(who, 'deal_action', { t: t.id, act: a })
const sign = (who, t, name) => rpc(who, 'sign_deal', { t: t.id, nm: name, sig: SIG, ver: AGREEMENT_VERSION })
async function lab() {
  const l = ok(await (await as('admin')).from('labs').select('id').eq('active', true).limit(1))
  if (!l.length) throw new Error('No active lab. Run 90_demo_accounts.sql (it adds demo labs).')
  return l[0].id
}
async function assayOf(who, t) {
  const a = ok(await (await as(who)).from('assays').select('*').eq('thread_id', t.id).order('created_at', { ascending: false }).limit(1))
  return a[0]
}
const desk = (t, k, note) => rpc('admin', 'desk_update', { t: t.id, k, note: note || null, extra: {} })

async function scenario(name, buyer, key, fn) {
  console.log('\n   Deal: ' + name)
  const r = await step(name + ': open deal room', () => thread(buyer, key))
  if (!r) return
  if (!r.fresh) { results.push(['PASS', name + ': already seeded']); console.log('  PASS  already seeded, skipped'); return }
  await fn(r.t)
}

async function seedDeals() {
  console.log('\n3. Deals at every stage')
  const s = (n, f) => step(n, f)

  // A. Gold: complete, rated both ways
  await scenario('A gold 250 g, completed and rated', 'goldBuyer', 'gold-nuggets', async (t) => {
    await s('buyer asks "still available?"', () => ask('goldBuyer', t, 'available'))
    await s('seller answers Yes', () => answer('goldSeller', t, 'available', 'Yes'))
    await s('buyer asks grade', () => ask('goldBuyer', t, 'grade'))
    await s('seller answers 91.6 %', () => answer('goldSeller', t, 'grade', '91.6 %'))
    await s('buyer offers USD 80/g x 250 g', () => offer('goldBuyer', t, 80, 250, 'g'))
    await s('seller counter-offers USD 84/g', () => offer('goldSeller', t, 84, 250, 'g'))
    await s('buyer accepts', () => act('goldBuyer', t, 'accept'))
    await s('buyer signs agreement', () => sign('goldBuyer', t, 'Kudzai Mlambo'))
    await s('seller signs agreement', () => sign('goldSeller', t, 'Farai Chikwanha'))
    await s('buyer requests assay', async () => rpc('goldBuyer', 'request_assay', { t: t.id, lab: await lab(), how: 'sampler', pays: 'buyer' }))
    await s('seller accepts assay', async () => rpc('goldSeller', 'assay_respond', { a: (await assayOf('goldSeller', t)).id, yes: true }))
    const a = await assayOf('admin', t)
    await s('admin: sample sealed', () => rpc('admin', 'admin_assay', { a: a.id, st: 'sampled', info: { seal_no: 'OL-DEMO-0001', place: 'Muzvezve claim, Kadoma' } }))
    await s('admin: at lab', () => rpc('admin', 'admin_assay', { a: a.id, st: 'at_lab', info: {} }))
    await s('admin: results 91.2 % Au', () => rpc('admin', 'admin_assay', { a: a.id, st: 'results', info: { result: '91.2', unit: '%', element: 'Au', method: 'Fire assay' } }))
    await s('buyer accepts result', () => rpc('goldBuyer', 'assay_decide', { a: a.id, choice: 'accept' }))
    await s('seller accepts result', () => rpc('goldSeller', 'assay_decide', { a: a.id, choice: 'accept' }))
    await s('admin: buyer paid', () => desk(t, 'paid', 'USD 21,000 received in the holding account'))
    await s('admin: loaded', () => desk(t, 'loaded', 'Weighed 250.4 g at site'))
    await s('admin: in transit', () => desk(t, 'transit', 'Escorted to Bindura'))
    await s('admin: delivered', () => desk(t, 'delivered', 'Weighed 250.3 g on arrival'))
    await s('admin: seller paid, closed', () => desk(t, 'closed', 'USD 21,025 paid to seller'))
    await s('buyer rates seller 5 stars', async () => ok(await (await as('goldBuyer')).from('ratings').insert({ thread_id: t.id, from_user: U.goldBuyer[1], to_user: U.goldSeller[1], stars: 5, tags: ['As described', 'On time'], service: 'Smooth' })))
    await s('seller rates buyer 4 stars', async () => ok(await (await as('goldSeller')).from('ratings').insert({ thread_id: t.id, from_user: U.goldSeller[1], to_user: U.goldBuyer[1], stars: 4, tags: ['Paid on time'], service: 'Some delays' })))
  })

  // B. Chrome: signed, assay results out, buyer accepted, seller still to answer
  await scenario('B chrome 500 t, waiting on seller to accept lab result', 'intlBuyer', 'chrome-ore', async (t) => {
    await s('buyer asks form', () => ask('intlBuyer', t, 'form'))
    await s('seller answers Lumps', () => answer('chromeSeller', t, 'form', 'Lumps'))
    await s('buyer asks truck access', () => ask('intlBuyer', t, 'access'))
    await s('seller answers', () => answer('chromeSeller', t, 'access', 'Yes, any truck'))
    await s('seller asks buyer licence', () => ask('chromeSeller', t, 'buy_licence'))
    await s('buyer answers Yes', () => answer('intlBuyer', t, 'buy_licence', 'Yes'))
    await s('buyer offers USD 160/t x 500 t', () => offer('intlBuyer', t, 160, 500, 't'))
    await s('seller accepts', () => act('chromeSeller', t, 'accept'))
    await s('seller signs', () => sign('chromeSeller', t, 'Rutendo Ncube'))
    await s('buyer signs', () => sign('intlBuyer', t, 'Thabo Nkosi'))
    await s('seller requests assay, split cost', async () => rpc('chromeSeller', 'request_assay', { t: t.id, lab: await lab(), how: 'sampler', pays: 'split' }))
    await s('buyer accepts assay', async () => rpc('intlBuyer', 'assay_respond', { a: (await assayOf('intlBuyer', t)).id, yes: true }))
    const a = await assayOf('admin', t)
    await s('admin: sampled', () => rpc('admin', 'admin_assay', { a: a.id, st: 'sampled', info: { seal_no: 'OL-DEMO-0002', place: 'Stockpile 3, Shurugwi' } }))
    await s('admin: results 40.6 % Cr2O3', () => rpc('admin', 'admin_assay', { a: a.id, st: 'results', info: { result: '40.6', unit: '%', element: 'Cr2O3', method: 'XRF' } }))
    await s('buyer accepts result', () => rpc('intlBuyer', 'assay_decide', { a: a.id, choice: 'accept' }))
  })

  // C. Gold ore: running, load in transit; OreLink asks the buyer a question
  await scenario('C gold ore 30 t, load in transit', 'goldBuyer', 'gold-ore', async (t) => {
    await s('buyer offers USD 115/t x 30 t', () => offer('goldBuyer', t, 115, 30, 't'))
    await s('seller accepts', () => act('goldSeller', t, 'accept'))
    await s('seller signs', () => sign('goldSeller', t, 'Farai Chikwanha'))
    await s('buyer signs', () => sign('goldBuyer', t, 'Kudzai Mlambo'))
    await s('buyer requests assay', async () => rpc('goldBuyer', 'request_assay', { t: t.id, lab: await lab(), how: 'seller', pays: 'seller' }))
    await s('seller accepts assay', async () => rpc('goldSeller', 'assay_respond', { a: (await assayOf('goldSeller', t)).id, yes: true }))
    const a = await assayOf('admin', t)
    await s('admin: results 6.3 g/t', () => rpc('admin', 'admin_assay', { a: a.id, st: 'results', info: { result: '6.3', unit: 'g/t', element: 'Au', method: 'Fire assay' } }))
    await s('both accept result', async () => { await rpc('goldSeller', 'assay_decide', { a: a.id, choice: 'accept' }); await rpc('goldBuyer', 'assay_decide', { a: a.id, choice: 'accept' }) })
    await s('admin: paid', () => desk(t, 'paid', 'USD 3,450 received'))
    await s('admin: loaded', () => desk(t, 'loaded', '30.2 t on the weighbridge'))
    await s('admin asks buyer "someone to receive?"', () => rpc('admin', 'ask_question', { t: t.id, q: 'receive', to_user: U.goldBuyer[1] }))
  })

  // D. Excavator: buyer offer waiting for the seller
  await scenario('D excavator, offer waiting for seller', 'equipBuyer', 'excavator', async (t) => {
    await s('buyer asks "still available?"', () => ask('equipBuyer', t, 'available'))
    await s('buyer offers USD 78,000 x 1', () => offer('equipBuyer', t, 78000, 1, 'unit'))
  })

  // E. Lithium buyer request: seller offers, buyer declines
  await scenario('E lithium request, offer declined', 'chromeSeller', 'lithium-concentrate', async (t) => {
    await s('seller asks "how much do you need?"', () => ask('chromeSeller', t, 'need'))
    await s('buyer answers 1000 t', () => answer('intlBuyer', t, 'need', '1000 t'))
    await s('seller offers USD 950/t x 200 t', () => offer('chromeSeller', t, 950, 200, 't'))
    await s('buyer declines', () => act('intlBuyer', t, 'decline'))
  })

  // F. Diesel: accepted, buyer signed, seller still to sign
  await scenario('F diesel 10,000 litres, waiting for seller to sign', 'equipBuyer', 'diesel-tanker', async (t) => {
    await s('buyer offers USD 1.40/litre x 10,000', () => offer('equipBuyer', t, 1.4, 10000, 'litre'))
    await s('seller accepts', () => act('fuelSeller', t, 'accept'))
    await s('buyer signs', () => sign('equipBuyer', t, 'Chipo Marufu'))
  })

  // G. Drilling service: questions only
  await scenario('G core drilling, enquiry only', 'goldSeller', 'core-drilling', async (t) => {
    await s('client asks "when can it start?" (date question)', () => ask('goldSeller', t, 'ready'))
    await s('provider answers a date', () => answer('services', t, 'ready', new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10)))
  })

  // H. Mine for sale: OreLink cancels the deal after signing (test cancellation)
  await scenario('H gold mine, cancelled by OreLink', 'intlBuyer', 'gold-mine', async (t) => {
    await s('buyer offers USD 400,000', () => offer('intlBuyer', t, 400000, 1, 'unit'))
    await s('seller accepts', () => act('goldSeller', t, 'accept'))
    await s('both sign', async () => { await sign('goldSeller', t, 'Farai Chikwanha'); await sign('intlBuyer', t, 'Thabo Nkosi') })
    await s('admin cancels', () => desk(t, 'cancelled', 'Claim papers did not match the Mining Commissioner records (demo)'))
  })
}

// ---------------------------------------------------------------- rest
async function seedOther() {
  console.log('\n4. Views, reports, blocks, news, notices, verification queue')
  await step('buyers view listings (Analytics)', async () => {
    const pairs = [['goldBuyer', 'gold-nuggets'], ['intlBuyer', 'gold-nuggets'], ['equipBuyer', 'gold-nuggets'], ['goldBuyer', 'gold-ore'], ['intlBuyer', 'chrome-ore'], ['equipBuyer', 'chrome-ore'], ['equipBuyer', 'excavator'], ['goldBuyer', 'excavator'], ['equipBuyer', 'jaw-crusher'], ['goldSeller', 'core-drilling'], ['intlBuyer', 'lithium-ore']]
    for (const [w, k] of pairs) if (ID[k]) ok(await (await as(w)).rpc('record_view', { t: ID[k].table, i: ID[k].id }))
    return pairs.length + ' views'
  })
  await step('gold buyer reports the suspended member', async () => {
    const c = await as('goldBuyer')
    const ex = ok(await c.from('reports').select('id').eq('against', U.suspended[1]))
    if (ex.length) return 'already there'
    ok(await c.from('reports').insert({ against: U.suspended[1], reason: 'Asked for money first', details: 'Demo report: asked me to pay a "processing fee" by EcoCash before viewing.' }))
  })
  await step('international buyer blocks the suspended member', async () => ok(await (await as('intlBuyer')).from('blocks').upsert({ blocker: U.intlBuyer[1], blocked: U.suspended[1] })))
  await step('admin posts a news story with a photo', async () => {
    const c = await as('admin')
    const title = 'OreLink testing: verified gold trades now run end to end'
    const ex = ok(await c.from('feed').select('id').eq('title', title))
    if (ex.length) return 'already there'
    const img = await upload('admin', 'news-gold', await photo('news-gold', ['gold refinery', 'gold pouring'], 'prices/gold.jpg'))
    ok(await c.from('feed').insert({ type: 'news', title, label: 'GOLD', kicker: 'ORELINK', summary: 'Demo story: a test deal ran from offer to delivery with a sealed sample, held payment and escorted transport.', body: 'This is a demo news story created for testing. Delete it from the admin page or run 91_demo_remove.sql.', source: 'OreLink team', img_path: img }))
  })
  await step('admin posts an event', async () => {
    const c = await as('admin')
    const title = 'OreLink demo day: safe trading workshop, Kwekwe'
    const ex = ok(await c.from('feed').select('id').eq('title', title))
    if (ex.length) return 'already there'
    const d = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10)
    ok(await c.from('feed').insert({ type: 'event', title, label: 'WORKSHOP', summary: 'Demo event for testing the Events page.', body: 'How OreLink verification, assays and held payments work. Demo event, not real.', event_date: d, event_time: '09:00 to 13:00', place: 'Kwekwe Hotel (demo)' }))
  })
  await step('admin sends a notice to the new member', () => rpc('admin', 'admin_notice', { u: U.newbie[1], ttl: 'Welcome to OreLink testing', b: 'Finish your verification to start trading. (Demo notice)' }))
  await step('pending member uploads ID documents for review', async () => {
    const c = await as('pending'), uid = U.pending[1]
    for (const k of ['id_front', 'id_back', 'addr', 'selfie', 'biz1']) {
      const path = uid + '/' + k + '-demo.jpg'
      const up = await c.storage.from('kyc').upload(path, readFileSync(join(HERE, 'kyc', k + '.jpg')), { contentType: 'image/jpeg', upsert: true })
      if (up.error) throw new Error(k + ': ' + up.error.message)
      ok(await c.from('kyc_docs').upsert({ user_id: uid, doc_key: k, path, content_type: 'image/jpeg', status: 'pending' }))
    }
    return '5 documents'
  })
}

// ---------------------------------------------------------------- rules that must say NO
async function checkRules() {
  console.log('\n5. Security rules (each of these must be refused)')
  const L = { kind: 'supply', mineral: 'Chrome', title: 'Rule test', qty: 1, unit: 'tonnes', price: 'USD 1/t', lic_type: 'Other', lic_no: 'X', district: 'Gwanda' }
  await mustFail('unverified (pending) member posts a listing', async () => (await as('pending')).from('listings').insert(L))
  await mustFail('brand-new member posts a listing', async () => (await as('newbie')).from('listings').insert(L))
  await mustFail('suspended member posts a listing', async () => (await as('suspended')).from('listings').insert(L))
  await mustFail('gold sale without a licence number', async () => (await as('goldSeller')).from('listings').insert({ ...L, mineral: 'Gold', lic_type: 'I do not have one yet', lic_no: '' }))
  await mustFail('unverified member opens a deal room', async () => (await as('newbie')).from('threads').insert({ item_type: 'listings', item_id: ID['chrome-ore'] && ID['chrome-ore'].id, title: 'x', owner: U.chromeSeller[1], other: U.newbie[1] }))
  await mustFail('buyer runs an OreLink desk step', async () => {
    const t = ok(await (await as('goldBuyer')).from('threads').select('id').eq('other', U.goldBuyer[1]).limit(1))
    return (await as('goldBuyer')).rpc('desk_update', { t: t[0].id, k: 'paid', note: null, extra: {} })
  })
  await mustFail('member types a free-text chat message', async () => {
    const t = ok(await (await as('goldBuyer')).from('threads').select('id').eq('other', U.goldBuyer[1]).limit(1))
    return (await as('goldBuyer')).from('messages').insert({ thread_id: t[0].id, sender: U.goldBuyer[1], body: 'call me on 0771234567' })
  })
  await mustFail('member reads another member\'s phone number', async () => {
    const r = await (await as('goldBuyer')).from('contacts').select('phone').eq('user_id', U.goldSeller[1])
    return r.error ? r : (r.data.length ? { data: r.data } : { error: { message: 'no rows' } })
  })
  await mustFail('get_contact for someone else', async () => {
    const r = await (await as('goldBuyer')).rpc('get_contact', { u: U.goldSeller[1] })
    return r.error ? r : (r.data && r.data.length ? { data: r.data } : { error: { message: 'no rows' } })
  })
  await mustFail('member reads another member\'s ID documents', async () => {
    const r = await (await as('goldBuyer')).from('kyc_docs').select('*').eq('user_id', U.pending[1])
    return r.error ? r : (r.data.length ? { data: r.data } : { error: { message: 'no rows' } })
  })
  await mustFail('member verifies themselves', async () => (await as('newbie')).from('verifications').insert({ user_id: U.newbie[1], docs: [], method: 'documents' }))
  await mustFail('member makes themselves admin', async () => (await as('newbie')).from('admins').insert({ user_id: U.newbie[1] }))
  await mustFail('member edits someone else\'s listing', async () => {
    const r = await (await as('goldBuyer')).from('listings').update({ price: 'USD 1/t' }).eq('id', ID['chrome-ore'] && ID['chrome-ore'].id).select('id')
    return r.error ? r : (r.data.length ? { data: r.data } : { error: { message: 'no rows changed' } })
  })
  await mustFail('signed-out visitor reads listings', async () => {
    const anon = createClient(URL_, KEY, { auth: { persistSession: false } })
    const r = await anon.from('listings').select('id').limit(1)
    return r.error ? r : (r.data.length ? { data: r.data } : { error: { message: 'no rows' } })
  })
}

// ---------------------------------------------------------------- main
console.log('OreLink demo seed\n\n1. Sign in as every demo member')
for (const k of Object.keys(U)) await step('sign in ' + U[k][0], () => as(k))
if (results.some((r) => r[0] === 'FAIL')) { console.log('\nSign-in failed. Run supabase/90_demo_accounts.sql in the Supabase SQL Editor first.'); process.exit(1) }
await seedItems()
await seedDeals()
await seedOther()
await checkRules()

const fails = results.filter((r) => r[0] === 'FAIL')
console.log('\n' + (results.length - fails.length) + ' passed, ' + fails.length + ' failed')
for (const f of fails) console.log('  FAIL  ' + f[1] + ': ' + f[2])
writeFileSync(join(HERE, 'last-run.txt'), results.map((r) => r.join('  |  ')).join('\n') + '\n')
console.log('\nPhoto credits: scripts/demo/photos/CREDITS.md\nFull results: scripts/demo/last-run.txt')
process.exit(fails.length ? 1 : 0)
