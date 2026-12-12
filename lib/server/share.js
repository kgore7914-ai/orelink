// Finds the post behind a short share link (database part 23). SERVER ONLY.
// Uses the public key: share_lookup returns only what a public post shows.
import { createClient } from '@supabase/supabase-js'

export async function shareLookup(code) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim()
  if (!url || !key || !/^[0-9a-f]{6,32}$/i.test(String(code || ''))) return null
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('share_lookup', { code })
  return error ? null : data
}

// Public address of an uploaded photo, for the share picture.
export function publicMedia(path) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  return url && path ? url + '/storage/v1/object/public/media/' + String(path).split('/').map(encodeURIComponent).join('/') : ''
}
