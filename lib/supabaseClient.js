import { createClient } from '@supabase/supabase-js'

// Next.js only exposes settings that start with NEXT_PUBLIC_.
// Works with either key name Supabase gives you.
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim()

// The address must look like https://xxxx.supabase.co (nothing after it).
const urlOk = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)

export const supabaseProblem = !url || !key ? 'missing' : !urlOk ? 'bad-url' : null
export const supabaseReady = !supabaseProblem
export const supabase = supabaseReady ? createClient(url, key) : null
