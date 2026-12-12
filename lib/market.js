'use client'
import { supabase } from './supabaseClient.js'
import { mediaUrl } from './feed.js'
import { artUri, MT } from './art.js'
import { DC } from './constants.js'

// Marketplace helpers. Rules and wording copied from the prototype.

export const LICT = ['Select', 'Registered mining claim', 'Special grant', 'Mining lease', 'Gold buyer or dealer licence', 'Export permit', 'Other', 'I do not have one yet']
export const FUELT = ['Diesel', 'Petrol', 'Paraffin', 'LPG', 'Solar equipment', 'Batteries']
export const FUELIC = ['Select', 'Fuel dealer licence', 'Fuel retail licence', 'Solar installer registration', 'Company registration', 'Other', 'I do not have one yet']
export const MKTS = [['all', 'All'], ['min', 'Minerals'], ['mine', 'Mines for sale'], ['eq', 'Equipment'], ['fuel', 'Fuel & Energy'], ['svc', 'Services'], ['req', 'Buyer requests']]
export const PH = { all: 'Search minerals, equipment, services or location', fuel: 'Search fuel, solar or location', mine: 'Search mines or location', min: 'Search minerals, grade or location', eq: 'Search equipment or location', svc: 'Search services or location', req: 'Search buyer requests' }
export const MT_NAMES = MT.map((m) => m[0])

// Which table each marketplace section reads from.
export const COL_OF = { all: 'all', min: 'listings', req: 'listings', fuel: 'listings', eq: 'equipment', mine: 'equipment', svc: 'services' }

const DAY = 864e5
export const LIVE_DAYS = 30

// Listings disappear after 30 days or when marked sold (same as the prototype).
export function isLive(x) {
  return x && !x.sold && Date.now() - new Date(x.created_at).getTime() < LIVE_DAYS * DAY
}

export function priceParts(p) {
  const m = String(p || '').match(/^(.*?)(?:USD|\$)\s?([\d,]+(?:\.\d+)?)\s*(?:\/|per)?\s*([^\d]*)$/i)
  if (!m) return [String(p || ''), '']
  // 42500 -> 42,500 (decimals kept as typed)
  const [w, d] = m[2].replace(/,/g, '').split('.')
  const n = w.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d != null ? '.' + d : '')
  return [(m[1] ? m[1].trim() + ' ' : '') + '$' + n, m[3].trim()]
}

export function hasLicence(x) {
  return !!(x.lic_type && x.lic_type !== 'Select' && x.lic_type !== LICT[7] && x.lic_type !== FUELIC[6])
}

// Picture for a listing: uploaded photo, generated artwork, or a stock photo.
export function imgOf(it, col) {
  if (it.img_path) return mediaUrl(it.img_path)
  if (it.art) return artUri(it.art)
  if (col === 'listings') {
    if (it.fuel) return '/img/ptrk.jpg'
    if (/gold/i.test(it.mineral || '')) return '/img/pgold.jpg'
    const m = MT.find((x) => x[0] === it.mineral)
    return m ? m[2] : MT[1][2]
  }
  if (col === 'equipment') return it.cat === 'Vehicles' ? '/img/ptrk.jpg' : '/img/peq.jpg'
  return /transport/i.test(it.cat || '') ? '/img/ptrk.jpg' : '/img/pwork.jpg'
}

export function titleOf(it, col) {
  if (col !== 'listings') return it.title
  return it.title || it.mineral + (it.kind === 'demand' ? ' wanted' : ' for sale')
}

// Safety checks shown on every listing (prototype flags()).
export function flags(it, col, verified) {
  const f = []
  const t = ((it.notes || '') + ' ' + (it.title || '') + ' ' + (it.grade || '')).toLowerCase()
  if (!verified) f.push('Seller is not verified yet')
  if (/advance (payment|fee)|upfront|up-front|pay first|send money|western union|bitcoin|crypto|gift card|processing fee|guaranteed profit/.test(t)) f.push('Asks for money first or promises easy profit')
  if (col === 'listings' && it.kind !== 'demand') {
    if (!it.lic_no) f.push('No licence or permit number given')
    if (!it.price) f.push('No price per unit given')
  }
  return f
}

export function caution(it, col, verified) {
  const f = flags(it, col, verified)
  return f.length >= 2 || f.some((x) => x.indexOf('money first') > -1)
}

export function ratingText(rs) {
  return rs && rs.length ? '★ ' + (rs.reduce((t, x) => t + (+x.stars || 0), 0) / rs.length).toFixed(1) : '★ New'
}

// Location: exact if the seller shared it, otherwise the district centre.
export function locOf(it) {
  if (it.lat != null && it.lng != null) return { lat: +it.lat, lng: +it.lng, exact: true }
  const c = DC[it.district] || DC.Other
  return { lat: c[0], lng: c[1], exact: false }
}

function hav(a, b) {
  const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

export function distTxt(it, myDistrict) {
  const a = DC[myDistrict], l = locOf(it)
  if (!a || !l) return ''
  const km = Math.round(hav(a, [l.lat, l.lng]))
  return km < 5 ? ' · In your district' : ' · About ' + km + ' km from ' + myDistrict
}

export function ago(ts) {
  const m = Math.max(0, (Date.now() - new Date(ts).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return Math.floor(m) + 'm ago'
  if (m < 1440) return Math.floor(m / 60) + 'h ago'
  return Math.floor(m / 1440) + 'd ago'
}

// Load the people behind a set of listings: names, verified badge, ratings.
export async function loadOwners(ids) {
  const list = Array.from(new Set(ids.filter(Boolean)))
  if (!list.length) return { P: {}, V: new Set(), RT: {} }
  const [p, v, r] = await Promise.all([
    supabase.from('profiles').select('id,name,role,district,scope,created_at').in('id', list),
    supabase.from('verifications').select('user_id').in('user_id', list),
    supabase.from('ratings').select('to_user,stars,body').in('to_user', list),
  ])
  const P = {}, RT = {}
  ;(p.data || []).forEach((x) => { P[x.id] = x })
  ;(r.data || []).forEach((x) => { (RT[x.to_user] = RT[x.to_user] || []).push(x) })
  return { P, V: new Set((v.data || []).map((x) => x.user_id)), RT }
}

// Photos for listings: shrunk to max 1200px JPEG, stored in the public "media" bucket.
export function shrink(f, max = 1200) {
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(f)
    im.onload = () => {
      const s = Math.min(1, max / Math.max(im.width, im.height))
      const c = document.createElement('canvas')
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s)
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
      URL.revokeObjectURL(u)
      c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo.'))), 'image/jpeg', 0.8)
    }
    im.onerror = () => rej(new Error('Could not read that photo. Try a JPG or PNG.'))
    im.src = u
  })
}

export async function uploadPhoto(uid, file) {
  if (!file) return null
  const blob = await shrink(file)
  const path = uid + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
  const { error } = await supabase.storage.from('media').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return path
}

// Saved listings live on this device (same as the prototype).
export function savedList(uid) {
  try { return JSON.parse(localStorage.getItem('sv_' + uid) || '[]') } catch (e) { return [] }
}
export function toggleSaved(uid, ref) {
  const a = savedList(uid), i = a.indexOf(ref)
  if (i > -1) a.splice(i, 1); else a.push(ref)
  try { localStorage.setItem('sv_' + uid, JSON.stringify(a)) } catch (e) {}
  return a
}

export const ZW = [[25.26, -17.79], [26.2, -17.95], [27, -17.96], [27.9, -16.9], [28.8, -16.4], [29.7, -15.7], [30.4, -15.65], [31.3, -16], [32, -16.4], [32.7, -16.7], [33, -17.3], [32.8, -18.3], [32.7, -19.1], [32.9, -19.7], [32.5, -20.5], [32.4, -21.3], [31.4, -22.3], [30.3, -22.3], [29.4, -22.1], [28.5, -21.6], [27.7, -21.1], [26.8, -20.5], [25.7, -19.9], [25.2, -18.9]]
