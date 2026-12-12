// Supabase with the SERVICE ROLE key. SERVER ONLY: it bypasses the security rules,
// so it must never reach the browser. The key goes in .env.local WITHOUT "NEXT_PUBLIC_".
import { createClient } from '@supabase/supabase-js'

export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Add SUPABASE_SERVICE_ROLE_KEY to .env.local (Supabase > Project Settings > API keys > secret / service_role)')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

// Who is calling? The browser sends its Supabase login token.
export async function userFrom(request) {
  const h = request.headers.get('authorization') || ''
  const token = h.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin().auth.getUser(token)
  if (error || !data || !data.user) return null
  return data.user
}

export function siteUrl(request) {
  const env = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL
  if (env) return env.replace(/\/$/, '')
  const u = new URL(request.url)
  return u.origin
}

// Record a payment result. When paid, also put the Paynow reference on the member's KYC.
export async function applyStatus(db, pay, status, paynowRef) {
  const { isPaid } = await import('./paynow.js')
  const paid = isPaid(status)
  const patch = { status: status || pay.status, updated_at: new Date().toISOString() }
  if (paynowRef) patch.paynow_ref = paynowRef
  if (paid && !pay.paid) { patch.paid = true; patch.paid_at = new Date().toISOString() }
  await db.from('payments').update(patch).eq('id', pay.id)
  if (paid && (pay.purpose === 'registration' || pay.purpose === 'registration-company')) {
    const ref = 'Paynow ' + (paynowRef || pay.paynow_ref || pay.reference)
    await db.from('kyc').upsert({ user_id: pay.user_id, pay_ref: ref, updated_at: new Date().toISOString() })
  }
  return { ...pay, ...patch }
}
