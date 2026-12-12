'use client'
import { supabase } from './supabaseClient.js'

// Managed deals: helpers shared by the deal room, the dashboard and the admin deal desk.

// Members only ever see each other as a code, e.g. "Seller S-3F2A".
export function code(uid) {
  return String(uid || '').replace(/-/g, '').slice(0, 4).toUpperCase() || '0000'
}
export function alias(uid, role) {
  return (role === 'seller' ? 'Seller S-' : 'Buyer B-') + code(uid)
}

// Who is the buyer in this deal? On a buyer request the owner is buying; otherwise the person who enquired.
export function buyerOf(t, item) {
  if (t.item_type === 'listings' && item && item.kind === 'demand') return t.owner
  return t.other
}

// The unit offers are made in.
export function unitOf(t, item) {
  if (t.item_type === 'equipment') return 'unit'
  if (t.item_type === 'services') return 'job'
  const u = String((item && item.unit) || 't').toLowerCase()
  if (u.startsWith('litre')) return 'litre'
  if (u.startsWith('tonne') || u === 't') return 't'
  if (u.startsWith('unit')) return 'unit'
  if (u === 'kg' || u === 'g') return u
  return 't'
}

export function num(s) {
  const m = String(s == null ? '' : s).replace(/,/g, '').match(/\d+(\.\d+)?/)
  return m ? +m[0] : 0
}

// Sensible + / - steps for a value.
export function stepFor(v) {
  const a = Math.abs(+v || 0)
  if (a >= 10000) return 100
  if (a >= 1000) return 50
  if (a >= 100) return 5
  if (a >= 10) return 1
  if (a >= 1) return 0.5
  return 0.1
}

export function fmt(n) {
  const v = +n || 0
  return v.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

// The deal's journey, shown at the top of every deal room.
export const JOURNEY = ['Offer', 'Sign', 'Assay', 'Payment', 'Transport', 'Delivery', 'Done']
export function journeyIndex(t) {
  const st = (t.deal && t.deal.st) || ''
  const step = (t.desk && t.desk.step) || ''
  if (st === 'done') return 7
  if (st === 'active') return { assay: 2, paid: 3, loaded: 4, transit: 4, delivered: 5, closed: 6 }[step] || 2
  if (st === 'accepted') return 1
  return 0
}

// The steps OreLink runs once both have signed (same keys as the database).
export const DESK = [
  ['signed', 'Agreement signed', 'Both parties signed the OreLink agreement', 'Signing the agreement'],
  ['assay', 'Grade confirmed', 'Sealed sample tested by a partner lab', 'Confirming the grade'],
  ['paid', 'Buyer paid into the OreLink holding account', 'The money is held until delivery is confirmed', 'Waiting for the buyer to pay into the OreLink holding account'],
  ['loaded', 'Load prepared and weighed at the site', 'An OreLink agent checks seals and weight', 'Preparing and weighing the load at the site'],
  ['transit', 'Load in transit', 'Tracked by OreLink', 'The load is on its way'],
  ['delivered', 'Delivered and weighed', 'Weighed again on arrival', 'Delivering and weighing the load'],
  ['closed', 'Seller paid. Deal closed', 'Then both of you rate the deal', 'Paying the seller'],
]

export const DEAL_STATE = { offer: 'Offer made', accepted: 'Signing', active: 'OreLink running', done: 'Completed', declined: 'Open' }

// The agreement both sides sign. Change AGREEMENT_VERSION whenever the wording changes.
export const AGREEMENT_VERSION = 'v1-2026-11'
export const AGREEMENT = [
  ['OreLink runs this deal', 'The buyer and seller agree that OreLink manages this deal from signing to delivery. They will not contact each other or trade this lot outside OreLink.'],
  ['Grade', 'An OreLink sampler takes and seals a sample, and a partner lab tests it. If the result is lower than stated, the price is adjusted in proportion, or the buyer may cancel without penalty.'],
  ['Payment', 'The buyer pays the full amount into the OreLink holding account once the grade is confirmed. OreLink pays the seller after delivery is weighed and confirmed.'],
  ['Weight', 'The load is weighed at the site and on arrival. Payment follows the arrival weight, unless OreLink finds a fault with the weighbridge.'],
  ['Transport and risk', 'OreLink books transport. The seller is responsible for the load until it is collected; after that, as set out in the transport booking.'],
  ['Fees', 'OreLink charges its published facilitation fee, shown before payment.'],
  ['The law', 'Both parties confirm they are legally allowed to trade this mineral. Gold and other controlled minerals are traded only through licensed channels.'],
  ['Disputes', 'Disputes go first to OreLink. If they cannot be settled, they go to mediation, then to the courts of Zimbabwe.'],
]

// Ask OreLink's server to send any new WhatsApp updates for this deal (does nothing until WhatsApp is set up).
export async function flushWhatsApp(threadId) {
  try {
    const { data } = await supabase.auth.getSession()
    const tok = data && data.session && data.session.access_token
    if (!tok || !threadId) return
    await fetch('/api/wa/flush', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ thread_id: threadId }) })
  } catch (e) { /* updates still show in the app */ }
}

// Run a deal function, then send WhatsApp updates. Returns an error message or ''.
export async function dealRpc(fn, args, threadId) {
  const { error } = await supabase.rpc(fn, args)
  if (error) return error.message
  flushWhatsApp(threadId)
  return ''
}
