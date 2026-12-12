'use client'
import { supabase } from './supabaseClient.js'

// Deals that must finish before an account can be deleted.
export async function activeDeals(uid) {
  const { data } = await supabase.from('threads').select('id,title,deal').or('owner.eq.' + uid + ',other.eq.' + uid)
  return (data || []).filter((t) => ['accepted', 'active'].includes((t.deal || {}).st))
}

// Close the account (30 days to change your mind), remove ID files, sign out.
export async function deleteAccount(uid, reason) {
  const r = await supabase.rpc('request_account_deletion', { why: reason || null })
  if (r.error) {
    if (/ACTIVE_DEALS/.test(r.error.message)) throw new Error('ACTIVE_DEALS')
    throw new Error(r.error.message)
  }
  try {
    const { data } = await supabase.storage.from('kyc').list(uid)
    if (data && data.length) await supabase.storage.from('kyc').remove(data.map((f) => uid + '/' + f.name))
  } catch (e) { /* files are also cleared by the team if this fails */ }
  await supabase.auth.signOut()
  return r.data
}

export const LEAVE_REASONS = ['I found buyers or sellers elsewhere', 'Too expensive', 'Hard to use', 'Privacy concerns', 'I made a second account', 'Other']
