'use client'
// Pins for the home screen's Map view (design: "OreLink – Map", board 5).
// Minerals: gold-outlined hexagon with a drawing of the mineral inside.
// Equipment: green rounded square with a line icon.
// Services: purple circle with a line icon.
import { DC, SVC } from './constants.js'
import { titleOf } from './market.js'

// Town and district centres (lat, lng), used for samples and approximate areas.
export const TOWNS = {
  Harare: [-17.83, 31.05], Bulawayo: [-20.15, 28.58], Gweru: [-19.45, 29.82], Kwekwe: [-18.93, 29.81],
  Kadoma: [-18.33, 29.92], Mazowe: [-17.51, 30.97], Mutorashanga: [-17.15, 30.67], Mhangura: [-16.9, 30.15],
  Shurugwi: [-19.67, 30.01], Zvishavane: [-20.33, 30.03], Chivhu: [-19.02, 30.89], Masvingo: [-20.07, 30.83],
  Bikita: [-20.08, 31.65], Goromonzi: [-17.87, 31.37], Bindura: [-17.3, 31.33], Gwanda: [-20.94, 29.0], Mutare: [-18.97, 32.67],
}

export const COLOR = { min: '#f0a92b', eq: '#7fd3a8', svc: '#b9a3ff' }

// ---- Mineral drawings (24 x 24) ----
function sh(d, f, s, w) { return [d, f, s || 'none', w || 0] }
const ART = {
  gold: [sh('M2.5 19.5l1.4-4.3h6.4l1.4 4.3z', '#e8a823', '#6f470a', .7), sh('M12.3 19.5l1.4-4.3h6.4l1.4 4.3z', '#e8a823', '#6f470a', .7), sh('M7.4 14.6l1.4-4.3h6.4l1.4 4.3z', '#f7c84a', '#6f470a', .7), sh('M4.2 15.4h5.6l.3 1H3.9z', '#ffeaa8'), sh('M14 15.4h5.6l.3 1h-6.2z', '#ffeaa8'), sh('M9.1 10.5h5.6l.3 1H8.8z', '#fff2c4')],
  lithium: [sh('M8 20.5L9 8.5l2.5-3 2.5 3 1 12z', '#e6d8f8', '#6e5a99', .8), sh('M11.5 5.5v15', 'none', '#9a88c8', .6), sh('M14.5 20.5l1.2-7 2.3-2.2 2 2.2.5 7z', '#cfe6fa', '#4f7ea6', .8), sh('M3.5 20.5l.8-5.5 1.9-1.8 1.8 1.8.6 5.5z', '#f5f0fc', '#6e5a99', .8)],
  diamond: [sh('M3.5 9.5L7.5 4.5h9l4 5-8.5 10.5z', '#c9f3ff', '#3f93b8', .8), sh('M3.5 9.5h17 M7.5 4.5l4.5 5 4.5-5 M12 9.5v10.5 M7.5 4.5L9 9.5 M16.5 4.5L15 9.5', 'none', '#3f93b8', .6), sh('M9 5.7l1.3 2', 'none', '#ffffff', 1)],
  chrome: [sh('M3.5 16l2-7.5 6-4 7.5 3 2 7.5-5.5 4.5H8z', '#5d6874', '#20262d', .8), sh('M11.5 4.5l-1 8.5 9 2 M10.5 13l-3 6.5', 'none', '#323a43', .7), sh('M7.5 9.5l4-2.5 4.5 1.2', 'none', '#d6dee7', 1)],
  copper: [sh('M4.5 14.5c0-5.5 4.2-9.5 9.3-9.5 3.8 0 6.2 2.7 6.2 6.2 0 5.3-4.1 9.3-9.3 9.3-3.9 0-6.2-2.4-6.2-6z', '#cf7a3f', '#6f3614', .8), sh('M9.5 8.5c1.8-1.2 4.2-1.4 5.6-.4', 'none', '#ffc7a0', 1.1), sh('M8 15c1 1.5 3 2 5 1.5', 'none', '#8f4a1e', .7)],
  coal: [sh('M3 15.5l3-7 6.2-3.2 6.3 2 3 6.2-3 6-8.5 1.2z', '#22272b', '#000000', .8), sh('M8 9.2l3-1.2 M14 9l3 2 M9 15.5l4 1', 'none', '#9aa4b0', .9)],
  iron: [sh('M3.5 16l2.5-7 5.5-3.5 7 2.5 2.5 6.5-5 5H8.5z', '#8c3f2e', '#3b1610', .8), sh('M8 10l3.5-2 4 .8', 'none', '#e0937b', 1), sh('M11 13l-2 5 M11 13l7 2', 'none', '#5a2318', .7)],
  nickel: [sh('M5 15c-1-4 2-9 7-9.5 4.5-.5 7.5 2.5 7 6.5-.5 4.5-4.5 7.5-8.5 7.2C7.5 19 5.6 17.6 5 15z', '#a9c4b4', '#3d5a49', .8), sh('M9 9c1.6-1.2 3.8-1.4 5.2-.6', 'none', '#e6f2ea', 1.1)],
  manganese: [sh('M3.5 15.5l2.8-7 5.8-3.3 6.6 2.3 2.8 6.4-4 5.6H8z', '#4b3f57', '#1f1726', .8), sh('M8 9.5l3.6-1.8 3.8 1', 'none', '#b9a6cc', 1), sh('M11.5 12.5l-2 5.5 M11.5 12.5l6.5 1.8', 'none', '#2e2438', .7)],
  granite: [sh('M4 8l4-3h12v11l-4 3H4z', '#c4b5ab', '#5e524b', .8), sh('M4 8h12v11 M16 8l4-3', 'none', '#5e524b', .7), sh('M7 11h.01 M10 14h.01 M13 10.5h.01 M8 16.5h.01 M12.5 16h.01', 'none', '#4a3f39', 1.6), sh('M9 12h.01 M14 13h.01', 'none', '#e9a9a0', 1.6)],
  tantalite: [sh('M12 3l5 6-5 12-5-12z', '#2a2c36', '#0d0e12', .8), sh('M7 9h10 M12 3v18', 'none', '#5b6a8c', .6), sh('M10 6l1.2 2', 'none', '#9fb3e6', 1)],
  rock: [sh('M3.5 16l2.5-7 5.5-3.5 7 2.5 2.5 6.5-5 5H8.5z', '#6f7782', '#2a2f35', .8), sh('M8 10l3.5-2 4 .8', 'none', '#c3ccd8', 1)],
}
const ART_BG = { gold: '#3a2c10', chrome: '#22282f', lithium: '#2a2238', diamond: '#12303a', copper: '#3a2418', coal: '#1a1d20', iron: '#38170f', nickel: '#1c2e25', manganese: '#2a2233', granite: '#2e2925', tantalite: '#1c1e28', rock: '#22262b' }

// Which drawing a mineral name gets
export function artOf(name) {
  const n = String(name || '').toLowerCase()
  if (/gold/.test(n)) return 'gold'
  if (/chrom/.test(n)) return 'chrome'
  if (/lith|petalite|spodumene|lepidolite/.test(n)) return 'lithium'
  if (/diamond/.test(n)) return 'diamond'
  if (/copper/.test(n)) return 'copper'
  if (/coal/.test(n)) return 'coal'
  if (/iron/.test(n)) return 'iron'
  if (/nickel/.test(n)) return 'nickel'
  if (/mangan/.test(n)) return 'manganese'
  if (/granite|stone/.test(n)) return 'granite'
  if (/tantal/.test(n)) return 'tantalite'
  return 'rock'
}

function artSvg(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ART[key] || ART.rock).map((p) =>
    '<path d="' + p[0] + '" fill="' + p[1] + '" stroke="' + p[2] + '" stroke-width="' + p[3] + '" stroke-linejoin="round" stroke-linecap="round"/>'
  ).join('') + '</svg>'
}

// ---- Line icons for equipment and services ----
export const ICONS = {
  dig: 'M3 17h10v3H3z M5 17v-4h5l2 4 M10 13l3-6 6 2-2 5 M17 14l3 4',
  mill: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1l2.1-2.1 M17 7l2.1-2.1',
  gen: 'M13 2L4 14h7l-1 8 9-12h-7z',
  pump: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z',
  drill: 'M12 2v6 M9 8h6l-1 8h-4z M12 16v6',
  truck: 'M2 7h11v9H2z M13 10h4l3 3v3h-7 M4 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  lab: 'M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M7 15h10',
  hat: 'M4 18h16 M5 18v-3a7 7 0 0 1 14 0v3 M10 8V5h4v3',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  plant: 'M3 21V10l6 4V10l6 4V6h6v15z',
  wrench: 'M15 4a5 5 0 0 0-4.5 7L3 18.5 5.5 21l7.5-7.5A5 5 0 0 0 20 9l-3 1-2-2 1-3z',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 2v2 M12 20v2 M4 12H2 M22 12h-2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  clip: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 12h6 M9 16h4',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
}
const EQ_ICON = { Drills: 'drill', Pumps: 'pump', 'Crushers and mills': 'mill', Generators: 'gen', 'Safety gear': 'shield', Vehicles: 'truck', Other: 'box' }

// Service categories (lib/constants SVC, same order): filter key, short name, icon
export const SVC_KEYS = [
  ['contract', 'Contractors', 'hat'], ['process', 'Processing', 'plant'], ['rental', 'Equipment rental', 'dig'],
  ['parts', 'Spare parts', 'wrench'], ['geo', 'Geologists', 'map'], ['hse', 'Safety and environment', 'shield'],
  ['power', 'Water and power', 'sun'], ['tender', 'Procurement', 'clip'], ['transport', 'Transport and sampling', 'truck'],
]
function svcKey(cat) {
  const i = SVC.findIndex((s) => s.c === cat)
  return SVC_KEYS[i >= 0 ? i : 0]
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }

// The shape and picture of a pin. size: 'pin' on the map, 'lg' on the card.
export function iconHtml(it, size) {
  const lg = size === 'lg'
  if (it.cat === 'min') return '<span class="mp-ic mp-min' + (lg ? ' lg' : '') + '"><span class="mp-hx">' + artSvg(it.art) + '</span></span>'
  return '<span class="mp-ic mp-' + it.cat + (lg ? ' lg' : '') + '"><svg viewBox="0 0 24 24" class="mp-li" aria-hidden="true"><path d="' + (ICONS[it.icon] || ICONS.box) + '"/></svg></span>'
}
export function pinHtml(it) {
  return '<span class="mp-b">' + iconHtml(it) + '<span class="mp-t">' + esc(it.label) + '</span></span><span class="mp-tail"></span>'
}
export function photoBg(it) {
  const c = it.cat === 'min' ? (ART_BG[it.art] || ART_BG.rock) : it.cat === 'eq' ? '#12291f' : '#221d38'
  return 'linear-gradient(135deg, ' + c + ', #0c1218)'
}

// ---- Turning real rows into pins ----
// Minerals and equipment never show an exact spot: a fixed point near the
// district centre, the same every time for the same item, inside the
// ~15 km area the card mentions.
function nearCentre(district, id) {
  const c = TOWNS[district] || DC[district] || DC.Other
  let h = 0
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const a = (h % 360) * Math.PI / 180, r = 0.02 + ((h >> 9) % 60) / 1000
  return [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r]
}
function stars(own, uid) {
  const r = own.RT[uid] || []
  return r.length ? (r.reduce((s, x) => s + (+x.stars || 0), 0) / r.length).toFixed(1) : ''
}
const UNIT = { tonnes: 't', tonne: 't', tons: 't', ton: 't', t: 't', kilograms: 'kg', kg: 'kg', grams: 'g', g: 'g', carats: 'ct', ct: 'ct', ounces: 'oz', oz: 'oz' }
function qtyText(x) {
  if (x.qty == null) return ''
  const u = UNIT[String(x.unit || '').toLowerCase()] || x.unit || ''
  return (+x.qty).toLocaleString('en-US') + (u ? ' ' + u : '')
}
function shortPrice(p) {
  const s = String(p || '').trim()
  if (!s) return ''
  if (s.length <= 10) return s
  const m = s.match(/\$?\s?[\d,.]+\s?(k|m)?/i)
  return m ? m[0].replace(/\s/g, '') : s.slice(0, 9) + '…'
}

export function fromListing(x, own) {
  const want = x.kind === 'demand', art = artOf(x.mineral), ver = own.V.has(x.user_id)
  const p = nearCentre(x.district, x.id), q = qtyText(x)
  const st = want ? ['Buyer request', 2] : x.assay === 'yes' ? ['Lab-verified grade', 1] : x.grade ? ['Grade stated by seller', 2] : ['', 2]
  return {
    id: 'listings:' + x.id, col: 'listings', cat: 'min', sample: false, lat: p[0], lng: p[1], area: true, art,
    label: want ? 'Wanted' : (q || x.mineral), title: titleOf(x, 'listings'),
    badge: 'MINERAL · ' + (want ? 'WANTED' : 'FOR SALE'), line1: [q, x.grade].filter(Boolean).join(' · ') || x.mineral,
    line2: ver ? (want ? 'Verified buyer' : 'Verified seller') : (want ? 'Buyer' : 'Seller'), rate: stars(own, x.user_id),
    status: st[0], ok: st[1], place: (x.district || 'Zimbabwe') + ' area · within about 15 km',
    tags: [want ? 'want' : 'sale', art], btn1: want ? 'View request' : 'View listing', btn2: want ? 'Offer to supply' : 'Start a deal',
    href: '/listing?ref=listings:' + x.id,
  }
}
export function fromEquipment(x, own) {
  const hire = /hire|rent|per day|\/day|a day|daily|week/i.test((x.price || '') + ' ' + (x.title || '')), p = nearCentre(x.district, x.id)
  return {
    id: 'equipment:' + x.id, col: 'equipment', cat: 'eq', sample: false, lat: p[0], lng: p[1], area: true, icon: EQ_ICON[x.cat] || 'box',
    label: shortPrice(x.price) || (hire ? 'For hire' : 'For sale'), title: titleOf(x, 'equipment'),
    badge: 'EQUIPMENT · ' + (hire ? 'FOR HIRE' : 'FOR SALE'), line1: [hire ? 'For hire' : 'For sale', x.price].filter(Boolean).join(' · '),
    line2: own.V.has(x.user_id) ? 'Verified seller' : (x.cond || 'Seller'), rate: stars(own, x.user_id), status: x.cond && own.V.has(x.user_id) ? x.cond : '', ok: 2,
    place: (x.district || 'Zimbabwe') + ' area', tags: [hire ? 'hire' : 'buy'], btn1: 'View', btn2: hire ? 'Request hire' : 'Make an offer',
    href: '/listing?ref=equipment:' + x.id,
  }
}
export function fromService(x, own) {
  const k = svcKey(x.cat), exact = x.lat != null && x.lng != null
  const p = exact ? [+x.lat, +x.lng] : nearCentre(x.district, x.id), rate = stars(own, x.user_id)
  return {
    id: 'services:' + x.id, col: 'services', cat: 'svc', sample: false, lat: p[0], lng: p[1], area: !exact, icon: k[2],
    label: rate ? '★ ' + rate : 'New', title: titleOf(x, 'services'), badge: 'SERVICE · ' + k[1].toUpperCase(),
    line1: x.sub || x.cat, line2: own.V.has(x.user_id) ? 'Verified business' : 'Business', rate, status: x.price || '', ok: 2,
    place: (x.district || 'Zimbabwe') + (exact ? ' · location shared by the business' : ' area'), tags: [k[0]],
    btn1: 'Directions', btn2: 'Request a quote', href: '/listing?ref=services:' + x.id,
    dir: 'https://www.google.com/maps/search/?api=1&query=' + p[0] + ',' + p[1],
  }
}

// ---- Examples, shown in a tab until real ones exist ----
function ex(cat, town, dLat, dLng, o) {
  const c = TOWNS[town]
  return Object.assign({ id: 'sample:' + cat + ':' + town + ':' + o.title, col: '', cat, sample: true, lat: c[0] + dLat, lng: c[1] + dLng, area: cat !== 'svc', place: cat === 'svc' ? town : town + ' area · within about 15 km', ok: 2, rate: '' }, o)
}
export const SAMPLES = [
  ex('min', 'Kwekwe', 0, -0.25, { art: 'gold', label: '2 t', title: 'Gold ore, 2 tonnes', badge: 'MINERAL · FOR SALE', line1: '2 t · 4–6 g/t gold', line2: 'Verified seller', rate: '4.9', status: 'Lab-verified grade', ok: 1, tags: ['sale', 'gold'] }),
  ex('min', 'Mutorashanga', 0, -0.2, { art: 'chrome', label: '30 t', title: 'Chrome concentrate, 30 tonnes', badge: 'MINERAL · FOR SALE', line1: '30 t · 40–42% Cr₂O₃', line2: 'Verified seller', rate: '4.7', status: 'Grade stated by seller', tags: ['sale', 'chrome'] }),
  ex('min', 'Bikita', 0, 0, { art: 'lithium', label: '50 t', title: 'Lithium ore, 50 tonnes', badge: 'MINERAL · FOR SALE', line1: '50 t · petalite, 1.4% Li₂O', line2: 'Verified seller', rate: '4.8', status: 'Sealed sample on file', ok: 1, tags: ['sale', 'lithium'] }),
  ex('min', 'Shurugwi', 0, 0.28, { art: 'chrome', label: 'Wanted', title: 'Wanted: chrome ore, 200 t a month', badge: 'MINERAL · WANTED', line1: '200 t a month · 42% and above', line2: 'Verified buyer', rate: '4.7', status: 'Ongoing supply', tags: ['want', 'chrome'] }),
  ex('min', 'Kadoma', 0.05, -0.3, { art: 'gold', label: 'Wanted', title: 'Wanted: gold ore, 5 tonnes', badge: 'MINERAL · WANTED', line1: '5 t · 3 g/t and above', line2: 'Licensed buyer', rate: '4.8', status: 'Pays through licensed channels', tags: ['want', 'gold'] }),
  ex('min', 'Mazowe', 0, -0.3, { art: 'gold', label: '800 kg', title: 'Gold ore, 800 kg', badge: 'MINERAL · FOR SALE', line1: '800 kg · 5 g/t gold', line2: 'Verified seller', rate: '4.5', status: 'Sealed sample on file', ok: 1, tags: ['sale', 'gold'] }),
  ex('min', 'Zvishavane', 0.12, -0.35, { art: 'diamond', label: '120 ct', title: 'Rough diamonds, 120 carats', badge: 'MINERAL · FOR SALE', line1: '120 carats · rough, mixed sizes', line2: 'Licensed seller', rate: '4.9', status: 'Kimberley Process papers on file', ok: 1, tags: ['sale', 'diamond'] }),
  ex('min', 'Mhangura', 0, 0, { art: 'copper', label: '10 t', title: 'Copper concentrate, 10 tonnes', badge: 'MINERAL · FOR SALE', line1: '10 t · 24% copper', line2: 'Verified seller', rate: '4.6', status: 'Grade stated by seller', tags: ['sale', 'copper'] }),
  ex('min', 'Kwekwe', 0.2, 0.25, { art: 'coal', label: 'Wanted', title: 'Wanted: coal, 300 t a month', badge: 'MINERAL · WANTED', line1: '300 t a month · for a smelter', line2: 'Verified buyer', rate: '4.6', status: 'Ongoing supply', tags: ['want', 'coal'] }),
  ex('min', 'Chivhu', 0, 0, { art: 'iron', label: '1,000 t', title: 'Iron ore, 1,000 tonnes', badge: 'MINERAL · FOR SALE', line1: '1,000 t · 60% Fe', line2: 'Verified seller', rate: '4.5', status: 'Grade stated by seller', tags: ['sale', 'iron'] }),
  ex('eq', 'Kwekwe', -0.18, 0.3, { icon: 'dig', label: '$450/day', title: 'Excavator for hire (20 t class)', badge: 'EQUIPMENT · FOR HIRE', line1: 'For hire · $450 a day', line2: 'Operator included', rate: '4.7', status: 'Available from Monday', ok: 1, tags: ['hire'], place: 'Kwekwe area' }),
  ex('eq', 'Gweru', 0.05, -0.32, { icon: 'mill', label: '$38k', title: 'Ball mill, 2 t an hour', badge: 'EQUIPMENT · FOR SALE', line1: 'For sale · $38,000', line2: 'Used · good condition', rate: '4.6', status: 'Can be inspected', ok: 1, tags: ['buy'], place: 'Gweru area' }),
  ex('eq', 'Bulawayo', 0.05, 0.25, { icon: 'gen', label: '$120/day', title: 'Diesel generator, 100 kVA', badge: 'EQUIPMENT · FOR HIRE', line1: 'For hire · $120 a day', line2: 'Delivered to site', rate: '4.4', status: 'Available now', ok: 1, tags: ['hire'], place: 'Bulawayo area' }),
  ex('eq', 'Shurugwi', -0.12, -0.3, { icon: 'pump', label: '$60/day', title: 'Dewatering pump', badge: 'EQUIPMENT · FOR HIRE', line1: 'For hire · $60 a day', line2: 'Diesel, 4 inch', rate: '4.5', status: 'Booked until 2 Dec', ok: 0, tags: ['hire'], place: 'Shurugwi area' }),
  ex('eq', 'Kadoma', -0.2, 0.3, { icon: 'drill', label: '$300/day', title: 'Drill rig for hire', badge: 'EQUIPMENT · FOR HIRE', line1: 'For hire · $300 a day', line2: 'Crew available', rate: '4.8', status: 'Available this week', ok: 1, tags: ['hire'], place: 'Kadoma area' }),
  ex('eq', 'Harare', -0.18, -0.35, { icon: 'truck', label: '$250/day', title: 'Tipper truck, 30 tonnes', badge: 'EQUIPMENT · FOR HIRE', line1: 'For hire · $250 a day', line2: 'Driver included', rate: '4.6', status: 'Available now', ok: 1, tags: ['hire'], place: 'Harare area' }),
  ex('svc', 'Harare', 0.12, 0.25, { icon: 'lab', label: '★ 5.0', title: 'Assay laboratory', badge: 'SERVICE · LABORATORY', line1: 'Gold, chrome and lithium assays', line2: 'Results in 3 days', rate: '5.0', status: 'Open · Closes 17:00', ok: 1, tags: ['transport'] }),
  ex('svc', 'Zvishavane', -0.08, 0.1, { icon: 'truck', label: '★ 4.5', title: 'Transport and weighing', badge: 'SERVICE · TRANSPORT', line1: 'Ore haulage and weighbridge', line2: 'Insured loads', rate: '4.5', status: 'Closed · Opens Monday', ok: 0, tags: ['transport'] }),
  ex('svc', 'Mazowe', -0.12, 0.3, { icon: 'hat', label: '★ 4.7', title: 'Mining contractor', badge: 'SERVICE · CONTRACTOR', line1: 'Shaft sinking and development', line2: '12 jobs done on OreLink', rate: '4.7', status: 'Open · Closes 16:30', ok: 1, tags: ['contract'] }),
  ex('svc', 'Gweru', -0.22, 0.28, { icon: 'map', label: '★ 4.9', title: 'Geologist and surveyor', badge: 'SERVICE · GEOLOGY', line1: 'Claim pegging, mapping and sampling', line2: 'Registered surveyor', rate: '4.9', status: 'Open · Closes 17:00', ok: 1, tags: ['geo'] }),
  ex('svc', 'Kwekwe', -0.35, -0.05, { icon: 'plant', label: '★ 4.3', title: 'Custom milling (gold)', badge: 'SERVICE · PROCESSING', line1: 'Ore milling and processing', line2: 'Licensed plant', rate: '4.3', status: 'Open · Closes 18:00', ok: 1, tags: ['process'] }),
  ex('svc', 'Bulawayo', -0.25, 0.05, { icon: 'wrench', label: '★ 4.6', title: 'Spare parts and repairs', badge: 'SERVICE · PARTS', line1: 'Pumps, mills and engines', line2: 'Call-out service', rate: '4.6', status: 'Open 24 hours', ok: 1, tags: ['parts'] }),
  ex('svc', 'Masvingo', 0.06, 0.1, { icon: 'sun', label: '★ 4.5', title: 'Solar power for mines', badge: 'SERVICE · POWER', line1: 'Solar and water systems', line2: 'Installs and maintenance', rate: '4.5', status: 'Open · Closes 17:00', ok: 1, tags: ['power'] }),
]

// Filters under each tab
export const MIN_SUBS = [['gold', 'Gold'], ['chrome', 'Chrome'], ['lithium', 'Lithium'], ['diamond', 'Diamonds'], ['copper', 'Copper'], ['coal', 'Coal'], ['iron', 'Iron ore'], ['nickel', 'Nickel'], ['manganese', 'Manganese'], ['granite', 'Granite'], ['tantalite', 'Tantalite']]
export const SUBS = {
  all: [],
  min: [['all', 'All minerals'], ['sale', 'For sale'], ['want', 'Wanted']].concat(MIN_SUBS),
  eq: [['all', 'All equipment'], ['hire', 'For hire'], ['buy', 'For sale']],
  svc: [['all', 'All services']].concat(SVC_KEYS.map((k) => [k[0], k[1]])),
}
