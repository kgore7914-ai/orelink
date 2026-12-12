'use client'
import { supabase } from './supabaseClient.js'

// Browser side of payments: talks to OreLink's own server (/api/pay/...),
// which talks to Paynow. The Paynow key never reaches the browser.
async function call(path, body) {
  const { data } = await supabase.auth.getSession()
  const token = data && data.session && data.session.access_token
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') },
    body: JSON.stringify(body || {}),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong (' + r.status + ')')
  return j
}

export const startPayment = (method, phone, kind) => call('/api/pay/start', { method, phone, kind })
export const checkPayment = (reference) => call('/api/pay/check', { reference })
