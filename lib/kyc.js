'use client'
import { supabase } from './supabaseClient.js'

// Verification (KYC) helpers. Wording copied from the prototype.

import { FEES } from './constants.js'

export const FEE = 'USD ' + FEES.person
export const FEE_CO = 'USD ' + FEES.company
export const PAYTO = 'payment details are given by the OreLink team'

export const KD = {
  id_front: ['Proof of identity (front)', 'A clear photo or scan of your National ID, passport photo page or driver’s licence.'],
  id_back: ['Proof of identity (back)', 'The back of your National ID or driver’s licence.'],
  addr: ['Proof of address', 'A utility bill, bank statement, council bill or tenancy agreement dated within the last 3 months.'],
  selfie: ['Live selfie', 'A quick live check: blink and turn your head. We compare it with the photo on your ID.'],
  biz1: ['Mining or trading document', 'Mining claim, special grant or lease certificate.'],
  exp: ['Export or import permit', 'Your permit or registration for international trade.'],
  biz2: ['Supporting document (optional)', 'A photo of your site, or other papers that support your application.'],
}

export const WHY = ['Blurry or unreadable', 'Expired document', 'Name does not match', 'Wrong document type', 'Document cut off', 'Selfie does not match']

export const ID_TYPES = [['nid', 'National ID'], ['passport', 'Passport'], ['dl', 'Driver’s licence']]

export function kycLabel(k, p) {
  const b = p && p.role === 'buyer'
  if (k === 'biz1') return b ? ['Buyer or dealer licence', 'Your licence to buy or deal in minerals.'] : KD.biz1
  if (k === 'biz2') return b ? ['Company registration or tax clearance (optional)', 'If you buy for a company, add its registration or tax clearance.'] : KD.biz2
  return KD[k]
}

// Photos are shrunk to max 1600px JPEG before upload (same as the prototype). PDFs up to 8 MB.
export function kycBlob(f) {
  return new Promise((res, rej) => {
    if (f.type === 'application/pdf') {
      if (f.size > 8e6) return rej(new Error('That PDF is larger than 8 MB.'))
      return res(f)
    }
    const im = new Image(), u = URL.createObjectURL(f)
    im.onload = () => {
      const sc = Math.min(1, 1600 / Math.max(im.width, im.height))
      const c = document.createElement('canvas')
      c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc)
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
      URL.revokeObjectURL(u)
      c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo.'))), 'image/jpeg', 0.82)
    }
    im.onerror = () => rej(new Error('Could not read that photo. Try a JPG or PNG.'))
    im.src = u
  })
}

// Save part of the member's KYC record (ID type, details, submission).
export async function saveKyc(uid, patch) {
  return supabase.from('kyc').upsert({ user_id: uid, ...patch, updated_at: new Date().toISOString() })
}

// Upload one document into the private "kyc" bucket and mark it pending review.
export async function uploadKycDoc(uid, key, file) {
  const blob = await kycBlob(file)
  const ct = blob.type || 'image/jpeg'
  const path = uid + '/' + key + (ct === 'application/pdf' ? '.pdf' : '.jpg')
  const up = await supabase.storage.from('kyc').upload(path, blob, { upsert: true, contentType: ct })
  if (up.error) throw new Error(up.error.message)
  const r = await supabase.from('kyc_docs').upsert({
    user_id: uid, doc_key: key, path, content_type: ct, status: 'pending', reason: null,
    uploaded_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null,
  })
  if (r.error) throw new Error(r.error.message)
}

// Short-lived private links to view uploaded documents (owner or admins only).
export async function signedUrls(paths) {
  const list = paths.filter(Boolean)
  if (!list.length) return {}
  const { data } = await supabase.storage.from('kyc').createSignedUrls(list, 3600)
  const out = {}
  ;(data || []).forEach((x) => { if (x.signedUrl) out[x.path] = x.signedUrl })
  return out
}

// "Send WhatsApp" link with the congratulations message (prototype verWa).
export function verWa(profile, contact) {
  const ph = String((contact && contact.phone) || '').replace(/\D/g, '')
  const nm = ((profile && profile.name) || '').split(' ')[0]
  const msg = 'Congratulations' + (nm ? ' ' + nm : '') + '! You have been verified and can now do business on OreLink. Open OreLink here: ' + window.location.origin
  if (ph) return 'https://wa.me/' + ph + '?text=' + encodeURIComponent(msg)
  if (contact && contact.email) return 'mailto:' + contact.email + '?subject=' + encodeURIComponent('You are verified on OreLink') + '&body=' + encodeURIComponent(msg)
  return null
}

// Save the automatic check results (face check, document reader) on a document.
// Needs supabase/11_auto_checks.sql. Fails quietly if that has not been run yet.
export async function saveChecks(uid, key, checks) {
  const r = await supabase.from('kyc_docs').update({ checks }).eq('user_id', uid).eq('doc_key', key)
  return r.error ? r.error.message : null
}
