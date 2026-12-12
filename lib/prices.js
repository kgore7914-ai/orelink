'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient.js'
import { useFeed } from './feed.js'

// Data for the Prices page (approved design "OreLink – Prices").
// Sample values show until the OreLink team posts real ones, and are
// always labelled SAMPLE.

const COLORS = { XAU: '#f0a92b', XAG: '#c9cfd6', XPT: '#a9b2bf', XPD: '#8b95a1', CU: '#d9824a', NI: '#7fd3a8', LI: '#9cc8ff', CR: '#7d8794', COAL: '#5c6672', TA: '#b89cff', CO: '#5b8def', ALI: '#b7c3cf', ZN: '#8fa3b8', PB: '#6f7b8c', SN: '#d0d6dc', JBP: '#9aa4ae' }
const BY_NAME = [[/gold/, 'XAU'], [/silver/, 'XAG'], [/platinum/, 'XPT'], [/palladium/, 'XPD'], [/copper/, 'CU'], [/nickel/, 'NI'], [/lith/, 'LI'], [/chrom/, 'CR'], [/coal/, 'COAL'], [/tantal/, 'TA'], [/cobalt/, 'CO'], [/alumin/, 'ALI'], [/zinc/, 'ZN'], [/^lead/, 'PB'], [/^tin/, 'SN'], [/steel/, 'JBP']]
const ABBR = { XAU: 'Au', XAG: 'Ag', XPT: 'Pt', XPD: 'Pd', CU: 'Cu', NI: 'Ni', LI: 'Li', CR: 'Cr', COAL: 'C', TA: 'Ta', CO: 'Co', ALI: 'Al', ZN: 'Zn', PB: 'Pb', SN: 'Sn', JBP: 'St' }

export const SAMPLE_INTL = [
  ['XAU', 'Gold', 'USD / troy ounce', 2395.8, 1.24], ['XAG', 'Silver', 'USD / troy ounce', 28.41, 0.62],
  ['XPT', 'Platinum', 'USD / troy ounce', 972.1, -0.35], ['XPD', 'Palladium', 'USD / troy ounce', 1010.5, -0.2],
  ['CU', 'Copper', 'USD / tonne', 9480, 0.8], ['NI', 'Nickel', 'USD / tonne', 16820, -0.42],
  ['LI', 'Lithium', 'USD / tonne', 11250, 0.9], ['CR', 'Chrome ore', 'USD / tonne', 285, 0.3], ['COAL', 'Coal', 'USD / tonne', 112.5, -0.8],
].map((a, i) => ({ sym: a[0], name: a[1], unit: a[2], price: a[3], pct: a[4], kind: 'intl', sample: true, sort: i }))

export const SAMPLE_DEALS = [
  ['Gold', 'Kwekwe', 'g', '85–92% pure', 6, 68.4, 66, 71, 67],
  ['Gold ore', 'Kadoma', 't', '4–6 g/t', 3, 215, 180, 240, 222.6],
  ['Chrome concentrate', 'Mutorashanga', 't', '40–42%', 5, 172, 160, 185, 170],
  ['Chrome ore', 'Shurugwi', 't', '36–38%', 2, 118, 110, 125, 118],
  ['Lithium ore', 'Bikita', 't', '1.2–1.5% Li₂O', 2, 410, 390, 430, 392.3],
].map((a) => ({ mineral: a[0], district: a[1], unit: a[2], grades: a[3], deals: a[4], avg_price: a[5], low: a[6], high: a[7], prev_avg: a[8], sample: true }))

function symKey(sym, name) {
  const s = String(sym || '').toUpperCase()
  if (COLORS[s]) return s
  const n = String(name || '').toLowerCase()
  const hit = BY_NAME.find((x) => x[0].test(n))
  return hit ? hit[1] : s
}

// One price row, whatever shape it was saved in.
export const metalColor = (sym, name) => COLORS[symKey(sym, name)] || '#8b95a1'

export function norm(q) {
  const parts = String(q.name || q.sym).split(',')
  // Older prices packed the unit into the name ("Gold, USD per troy ounce").
  const name = (q.unit ? String(q.name || q.sym) : parts[0]).trim()
  const unit = (q.unit || (parts[1] || '').trim().replace(/^USD per/i, 'USD /')).trim()
  const k = symKey(q.sym, name)
  return {
    sym: q.sym, name, unit, price: +q.price, pct: +q.pct || 0, chg: +q.chg || 0, kind: q.kind || 'intl',
    hi: q.hi || null, lo: q.lo || null, sample: !!q.sample, sort: q.sort == null ? 100 : q.sort,
    ts: q.updated_at ? new Date(q.updated_at).getTime() : null, live: q.source === 'metalcharts', fx: q.source === 'fx',
    grade: q.grade || '', src: q.src || '', img: q.img || '',
    color: COLORS[k] || '#8b95a1', abbr: ABBR[k] || String(q.sym).slice(0, 2),
  }
}

export function usePrices() {
  const { feed, quotes } = useFeed()
  const all = quotes.map(norm)
  const real = all.filter((q) => q.kind === 'intl')
  const intl = (real.length ? real : SAMPLE_INTL.map(norm)).sort((a, b) => a.sort - b.sort || (a.name < b.name ? -1 : 1))
  const local = all.filter((q) => q.kind === 'local').sort((a, b) => a.sort - b.sort || (a.name < b.name ? -1 : 1))
  const notes = feed.filter((x) => x.type === 'price')
  const ts = all.reduce((m, q) => Math.max(m, q.ts || 0), 0)
  const live = real.some((q) => q.live)
  const liveTs = real.filter((q) => q.live).reduce((m, q) => Math.max(m, q.ts || 0), 0)
  return { intl, local, notes, sample: !real.length, live, liveTs: liveTs || null, updated: ts || null, loaded: quotes.length > 0 || feed.length > 0 }
}

// A made-up but steady line for sample prices (same every visit).
export function sampleSeries(sym, days, last) {
  let s = 0
  for (const c of String(sym)) s = (s * 31 + c.charCodeAt(0)) % 233280
  s = (s + days * 97) % 233280
  const raw = []; let v = 0
  for (let i = 0; i < days; i++) { s = (s * 9301 + 49297) % 233280; v += (s / 233280 - 0.48) * 1.2; raw.push(v) }
  const end = raw[raw.length - 1], scale = 0.004 + days / 60000
  return raw.map((x, i) => ({ day: i, price: last * (1 + (x - end) * scale) }))
}

// Daily prices for some symbols over the last `days` days.
export function useHistory(syms, days) {
  const key = syms.slice().sort().join(',')
  const [h, setH] = useState({})
  useEffect(() => {
    let off = false
    if (!key) { setH({}); return }
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10)
    supabase.from('quote_history').select('sym,day,price').in('sym', key.split(',')).gte('day', since).order('day')
      .then(({ data }) => {
        if (off) return
        const m = {}
        ;(data || []).forEach((r) => { (m[r.sym] = m[r.sym] || []).push({ day: r.day, price: +r.price }) })
        setH(m)
      })
    return () => { off = true }
  }, [key, days])
  return h
}

// SVG path for a line (and the filled area under it).
export function linePaths(vals, W, H, pad) {
  const p = pad == null ? 3 : pad
  if (!vals || vals.length < 2) return null
  const mn = Math.min(...vals), mx = Math.max(...vals), r = (mx - mn) || 1
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - p - ((v - mn) / r) * (H - 2 * p)])
  const line = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ')
  return { line, area: line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z', lo: mn, hi: mx }
}

export function useWatchlist(user) {
  const [w, setW] = useState(null)
  const uid = user && user.id
  useEffect(() => {
    if (!uid) { setW([]); return }
    supabase.from('watchlist').select('sym').then(({ data }) => setW((data || []).map((r) => r.sym)))
  }, [uid])
  const toggle = useCallback(async (sym) => {
    if (!uid || !w) return
    const on = w.includes(sym)
    setW(on ? w.filter((s) => s !== sym) : w.concat(sym))
    const r = on ? await supabase.from('watchlist').delete().eq('sym', sym).eq('user_id', uid)
      : await supabase.from('watchlist').insert({ user_id: uid, sym })
    if (r.error) setW(w)
  }, [uid, w])
  return { list: w || [], ready: w !== null, toggle }
}

export function useAlerts(user) {
  const [a, setA] = useState(null)
  const [err, setErr] = useState('')
  const uid = user && user.id
  const load = useCallback(async () => {
    if (!uid) { setA([]); return }
    const { data } = await supabase.from('price_alerts').select('*').order('created_at')
    setA(data || [])
  }, [uid])
  useEffect(() => { load() }, [load])
  async function run(p) {
    setErr('')
    const { error } = await p
    if (error) setErr(error.message.replace(/^.*?: /, ''))
    load()
  }
  return {
    list: a || [], ready: a !== null, err,
    add: (sym, name, dir, price) => run(supabase.from('price_alerts').insert({ user_id: uid, sym, name, dir, price })),
    toggle: (x) => run(supabase.from('price_alerts').update({ active: !x.active, fired_at: null }).eq('id', x.id)),
    remove: (x) => run(supabase.from('price_alerts').delete().eq('id', x.id)),
  }
}

export function useDealPrices(days) {
  const [d, setD] = useState(null)
  useEffect(() => {
    let off = false
    supabase.rpc('deal_prices', { days: days || 30 }).then(({ data, error }) => {
      if (!off) setD(!error && data && data.length ? data.map((r) => ({ ...r, sample: false })) : [])
    })
    return () => { off = true }
  }, [days])
  return d === null ? { rows: [], ready: false, sample: false } : d.length ? { rows: d, ready: true, sample: false } : { rows: SAMPLE_DEALS, ready: true, sample: true }
}

export const UNIT_WORD = { t: 'tonne', kg: 'kg', g: 'gram', unit: 'unit', litre: 'litre' }

export function money(n, dp) {
  if (n == null || isNaN(+n)) return '-'
  const d = dp == null ? (Math.abs(+n) < 1000 ? 2 : 0) : dp
  return (+n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
}
