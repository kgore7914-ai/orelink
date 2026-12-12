'use client'
import { supabase } from './supabaseClient.js'
import { loadOwners } from './market.js'

// Everything the Analytics page shows (design "OreLink – Analytics").
const DAY = 864e5
const dayKey = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') }
const sum = (a) => a.reduce((s, x) => s + x, 0)
const UNIT = { g: 1, gram: 1, grams: 1, kg: 1000, t: 1e6, tonne: 1e6, tonnes: 1e6, ton: 1e6, tons: 1e6 }

function unitOf(s) {
  const m = /(?:\/|per)\s*(grams?|kg|tonnes?|tons?|t|g)\b/i.exec(String(s || ''))
  return m ? m[1].toLowerCase() : null
}

// Your price against the OreLink market price for the same product.
function vsMarket(it, quotes) {
  if (!it.mineral || it.kind !== 'supply') return null
  const num = parseFloat(String(it.price || '').replace(/,/g, '').match(/[\d.]+/) || '')
  if (!num) return null
  const text = (it.mineral + ' ' + (it.title || '')).toLowerCase()
  const lu = unitOf(it.price) || (it.unit || '').toLowerCase()
  if (!UNIT[lu]) return null
  const q = quotes.find((x) => {
    const n = String(x.name || '').toLowerCase(), first = n.split(/[\s,]+/)[0]
    if (!first || !text.includes(first)) return false
    for (const w of ['ore', 'concentrate']) if (n.includes(w) !== text.includes(w)) return false
    return UNIT[unitOf(x.unit)] && /usd/i.test(x.unit || '')
  })
  if (!q) return null
  const diff = (num / UNIT[lu]) / (+q.price / UNIT[unitOf(q.unit)]) - 1
  if (Math.abs(diff) > 0.6) return null // a different product: don't compare
  const p = Math.round(Math.abs(diff) * 100)
  return { diff, text: p < 2 ? 'In line with market' : p + '% ' + (diff < 0 ? 'below' : 'above') + ' market', tone: p < 2 ? 'mu' : diff < 0 ? 'ok' : 'ac' }
}

export async function loadAnalytics(me, days) {
  const now = Date.now(), from = now - 2 * days * DAY
  const [L, E, S, TH, V, Q] = await Promise.all([
    supabase.from('listings').select('id,kind,mineral,title,qty,unit,assay,price,img_path,created_at,sample').eq('user_id', me),
    supabase.from('equipment').select('id,title,price,img_path,created_at,sample').eq('user_id', me),
    supabase.from('services').select('id,title,price,img_path,created_at,sample').eq('user_id', me),
    supabase.from('threads').select('id,item_type,item_id,title,other,deal,created_at').eq('owner', me),
    supabase.rpc('my_listing_views', { n: 2 * days }),
    supabase.from('quotes').select('sym,name,unit,price,kind'),
  ])
  const items = [].concat(
    (L.data || []).map((x) => ({ ...x, col: 'listings', name: x.title || [x.mineral, x.qty && x.qty + ' ' + (x.unit || '')].filter(Boolean).join(', ') })),
    (E.data || []).map((x) => ({ ...x, col: 'equipment', name: x.title })),
    (S.data || []).map((x) => ({ ...x, col: 'services', name: x.title })),
  ).filter((x) => !x.sample)
  if (!items.length) return sampleData(days)

  const views = V.error ? [] : (V.data || [])
  const threads = (TH.data || []).filter((t) => new Date(t.created_at).getTime() >= from)
  const allThreads = TH.data || []

  // per-day series for this period, plus totals for the one before
  const keys = [], idx = {}
  for (let i = days - 1; i >= 0; i--) { const k = dayKey(now - i * DAY); idx[k] = keys.length; keys.push(k) }
  const vDaily = keys.map(() => 0), eDaily = keys.map(() => 0)
  let vPrev = 0, ePrev = 0
  const cut = now - days * DAY
  views.forEach((r) => { const k = String(r.day).slice(0, 10); if (k in idx) vDaily[idx[k]] += +r.views; else if (new Date(k).getTime() >= from) vPrev += +r.views })
  threads.forEach((t) => { const k = dayKey(t.created_at); if (k in idx) eDaily[idx[k]]++; else ePrev++ })
  const inPeriod = (ts) => ts && new Date(ts).getTime() >= cut
  const V1 = sum(vDaily), E1 = sum(eDaily)
  const periodThreads = allThreads.filter((t) => inPeriod(t.created_at))
  const offers = periodThreads.filter((t) => t.deal && t.deal.pn).length
  const signed = periodThreads.filter((t) => t.deal && ['active', 'done'].includes(t.deal.st)).length
  const done = allThreads.filter((t) => t.deal && t.deal.st === 'done' && inPeriod(t.deal.done_at || t.created_at))
  const donePrev = allThreads.filter((t) => t.deal && t.deal.st === 'done' && !inPeriod(t.deal.done_at || t.created_at) && new Date(t.deal.done_at || t.created_at).getTime() >= from).length
  const value = sum(done.map((t) => (+t.deal.pn || 0) * (+t.deal.qn || 0)))

  // reply time: buyer's first message -> your first answer
  let reply = null
  const ids = allThreads.map((t) => t.id).slice(0, 200)
  if (ids.length) {
    const M = await supabase.from('messages').select('thread_id,sender,created_at').in('thread_id', ids).order('created_at').limit(3000)
    const first = {}, gaps = []
    ;(M.data || []).forEach((m) => {
      const f = first[m.thread_id]
      if (!f && m.sender !== me) first[m.thread_id] = { at: new Date(m.created_at).getTime() }
      else if (f && !f.done && m.sender === me) { f.done = true; gaps.push(new Date(m.created_at).getTime() - f.at) }
    })
    if (gaps.length) reply = sum(gaps) / gaps.length
  }

  // where enquiries come from
  const people = await loadOwners(periodThreads.map((t) => t.other))
  const W = {}
  periodThreads.forEach((t) => {
    const p = people.P[t.other] || {}
    const k = p.scope === 'intl' ? 'Outside Zimbabwe' : p.district || 'Other districts'
    W[k] = (W[k] || 0) + 1
  })
  const where = Object.entries(W).sort((a, b) => b[1] - a[1])
  const wTop = where.slice(0, 5), wRest = sum(where.slice(5).map((x) => x[1]))
  if (wRest) wTop.push(['Other districts', wRest])
  const wMax = Math.max(1, ...wTop.map((x) => x[1]))

  // per listing
  const quotes = Q.data || []
  const vBy = {}, eBy = {}
  views.forEach((r) => { if (String(r.day).slice(0, 10) in idx) { const k = r.item_type + ':' + r.item_id; vBy[k] = (vBy[k] || 0) + +r.views } })
  periodThreads.forEach((t) => { const k = t.item_type + ':' + t.item_id; eBy[k] = (eBy[k] || 0) + 1 })
  const rows = items.map((it) => {
    const k = it.col + ':' + it.id, v = vBy[k] || 0, e = eBy[k] || 0
    const live = Math.max(1, Math.min(days, Math.ceil((now - new Date(it.created_at).getTime()) / DAY)))
    return { key: k, name: it.name || 'Listing', views: v, enq: e, rate: v ? pct(e, v) : '–', live, price: it.price || '–', vs: vsMarket(it, quotes), it }
  }).sort((a, b) => b.views - a.views || b.enq - a.enq)

  return build({ days, vDaily, eDaily, V1, E1, vPrev, ePrev, offers, signed, done: done.length, donePrev, value, reply, where: wTop.map((w) => ({ name: w[0], n: w[1], w: Math.round(w[1] / wMax * 100) })), rows, tracked: !V.error })
}

const pct = (a, b) => (b ? ((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0) + '%' : '–')

function delta(now, before) {
  if (!before) return now ? { t: 'New', tone: 'ok' } : { t: '', tone: 'mu' }
  const d = Math.round((now / before - 1) * 100)
  return { t: (d > 0 ? '+' : '') + d + '%', tone: d > 0 ? 'ok' : d < 0 ? 'bad' : 'mu' }
}

function fmtDur(ms) {
  if (ms == null) return null
  const m = Math.round(ms / 60000)
  if (m < 1) return 'Under 1 min'
  if (m < 60) return m + ' min'
  const h = Math.floor(m / 60)
  return h < 48 ? h + ' h ' + (m % 60) + ' m' : Math.round(h / 24) + ' days'
}

function tipsFor(d) {
  const t = []
  const rows = d.rows
  const noAssay = rows.filter((r) => r.it && r.it.col === 'listings' && r.it.kind === 'supply' && r.it.assay !== 'yes')
  if (noAssay.length) t.push(['Lab-verified listings get more serious buyers.', 'Request an assay for ' + noAssay[0].name + '.'])
  const quiet = rows.find((r) => r.views >= 30 && r.enq === 0)
  if (quiet) t.push([quiet.name + ' had ' + quiet.views + ' views but no enquiries.', 'Check the price, photos and description.'])
  const high = rows.find((r) => r.vs && r.vs.diff > 0.05)
  if (high) t.push([high.name + ' is ' + high.vs.text + '.', 'A small price cut could bring more enquiries.'])
  const intl = d.where.find((w) => w.name === 'Outside Zimbabwe')
  const tot = d.where.reduce((s, w) => s + w.n, 0)
  if (intl && tot && intl.n / tot > 0.15) t.push([Math.round(intl.n / tot * 100) + '% of enquiries come from outside Zimbabwe.', 'Add prices in USD and say if you can export.'])
  if (d.reply != null && d.reply > 6 * 3600e3) t.push(['You take ' + fmtDur(d.reply) + ' to reply.', 'Quick replies win more deals. Turn on alerts so you see enquiries sooner.'])
  const noPhoto = rows.find((r) => r.it && !r.it.img_path)
  if (noPhoto) t.push([noPhoto.name + ' has no photo.', 'Listings with photos get far more views.'])
  if (!t.length) t.push(['Keep your listings fresh.', 'Update prices when the market moves, so buyers trust them.'])
  return t.slice(0, 3)
}

function build(d) {
  const spark = (vals) => {
    const m = Math.max(1, ...vals), n = vals.length
    return n < 2 ? '' : vals.map((v, i) => (i ? 'L' : 'M') + ((i / (n - 1)) * 100).toFixed(1) + ' ' + (26 - (v / m) * 24).toFixed(1)).join(' ')
  }
  const dv = delta(d.V1, d.vPrev), de = delta(d.E1, d.ePrev), dd = delta(d.done, d.donePrev)
  const steps = [['Listing views', d.V1], ['Enquiries', d.E1], ['Offers made', d.offers], ['Agreements signed', d.signed], ['Deals completed', d.done]]
  const top = Math.max(1, d.V1, d.E1)
  return {
    sample: !!d.sample, tracked: d.tracked !== false, days: d.days, vDaily: d.vDaily, eDaily: d.eDaily,
    kpis: [
      { label: 'Listing views', value: d.V1.toLocaleString('en-US'), delta: dv, note: 'vs previous ' + d.days + ' days', spark: spark(d.vDaily), c: 'v' },
      { label: 'Enquiries', value: d.E1.toLocaleString('en-US'), delta: de, note: d.V1 ? pct(d.E1, d.V1) + ' of views' : 'vs previous ' + d.days + ' days', spark: spark(d.eDaily), c: 'e' },
      { label: 'Deals completed', value: String(d.done), delta: dd, note: d.value ? 'USD ' + Math.round(d.value).toLocaleString('en-US') + ' in value' : 'in the last ' + d.days + ' days' },
      { label: 'Your reply time', value: fmtDur(d.reply) || '–', delta: d.reply == null ? { t: '', tone: 'mu' } : d.reply < 4 * 3600e3 ? { t: 'Fast', tone: 'ok' } : { t: 'Slow', tone: 'ac' }, note: d.reply == null ? 'No replies yet' : 'Average first reply' },
    ],
    funnel: steps.map((s, i) => ({ label: s[0], value: s[1].toLocaleString('en-US'), w: s[1] ? Math.max(3, Math.round(Math.sqrt(s[1] / top) * 100)) : 0, rate: i && steps[i - 1][1] ? pct(s[1], steps[i - 1][1]) + ' of ' + steps[i - 1][0].toLowerCase() : '' })),
    where: d.where, rows: d.rows, tips: d.tips || tipsFor(d),
  }
}

// Example numbers until the member has listings (same as the design).
function sampleData(days) {
  const series = (seed, base, amp) => {
    const out = []; let s = seed
    for (let i = 0; i < days; i++) {
      s = (s * 9301 + 49297) % 233280
      const trend = 1 + (i / days) * 0.6, wk = i % 7 === 5 || i % 7 === 6 ? 0.7 : 1
      out.push(Math.max(0, Math.round((base + (s / 233280 - 0.5) * amp) * trend * wk)))
    }
    return out
  }
  const vDaily = series(11, 44, 40), eDaily = series(7, 1.6, 3), V1 = sum(vDaily), E1 = sum(eDaily)
  const O = Math.max(1, Math.round(E1 * 0.27)), Sg = Math.max(1, Math.round(O * 0.4)), C = Math.max(1, Math.round(Sg * 0.75))
  const L = [['Gold ore, 800 kg', 0.42, 0.45, 12, 'USD 64 / kg', ['4% below market', 'ok']], ['Chrome concentrate, 30 t', 0.27, 0.1, 21, 'USD 182 / t', ['4% above market', 'ac']], ['Lithium ore, 50 t', 0.19, 0.33, 9, 'USD 405 / t', ['In line with market', 'mu']], ['Excavator 20 t for hire', 0.12, 0.12, 30, 'USD 450 / day', null]]
  const rows = L.map((r) => { const v = Math.round(V1 * r[1]), e = Math.round(E1 * r[2]); return { key: r[0], name: r[0], views: v, enq: e, rate: pct(e, v), live: Math.min(r[3], days), price: r[4], vs: r[5] && { text: r[5][0], tone: r[5][1] } } })
  const W = [['Harare', 0.34], ['Bulawayo', 0.17], ['Kwekwe', 0.12], ['Mutare', 0.08], ['Outside Zimbabwe', 0.21], ['Other districts', 0.08]]
  return build({
    sample: true, days, vDaily, eDaily, V1, E1, vPrev: Math.round(V1 / 1.18), ePrev: Math.round(E1 / 1.09), offers: O, signed: Sg, done: C, donePrev: C - 1, value: 17066 * C, reply: 7.8e6,
    where: W.map((w) => ({ name: w[0], n: Math.round(E1 * w[1]), w: Math.round((w[1] / 0.34) * 100) })), rows,
    tips: [['Lab-verified listings get about 3× more enquiries.', 'Request an assay for your chrome concentrate.'], ['Chrome concentrate is 4% above market.', 'It had views but few enquiries. A small price cut could help.'], ['21% of enquiries come from outside Zimbabwe.', 'Add prices in USD and say if you can export.']],
  })
}
