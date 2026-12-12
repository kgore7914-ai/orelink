'use client'
import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { supabaseReady, supabaseProblem } from '../lib/supabaseClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import Shell from './Shell.jsx'
import Landing, { PublicPage } from './screens/Landing.jsx'
import { AppLoader } from './Loader.jsx'

const OPEN = ['/welcome', '/signin', '/join']
// Pages anyone can read, signed in or not.
const PUBLIC = ['/about', '/help', '/terms', '/privacy', '/disclaimer']

function Loading() {
  return <AppLoader />
}

function SetupNeeded() {
  return (
    <main>
      <div className="card">
        <div className="big">Almost there</div>
        {supabaseProblem === 'bad-url'
          ? <div className="sub">The Supabase address in <b>.env.local</b> is not right. Line 1 must look exactly like
            <b> NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co</b> with nothing after <b>.supabase.co</b> and
            each setting on its own line. Save, then stop and restart <b>pnpm dev</b>.</div>
          : <div className="sub">OreLink is not connected to its database yet. Check that <b>.env.local</b> has
            NEXT_PUBLIC_SUPABASE_URL and your Supabase key, then stop and restart <b>pnpm dev</b>.</div>}
      </div>
    </main>
  )
}

// Decides what each visitor may see:
// signed out -> landing page at "/", plus welcome / sign in / sign up and About, Help, Terms
// signed in without a profile -> finish sign-up
// signed in with a profile -> the app (header, bottom bar, menu)
export default function Gate({ children }) {
  const { ready, busy, session, profile } = useAuth()
  const pathname = usePathname() || '/'
  const router = useRouter()
  const onOpen = OPEN.includes(pathname)
  const onPublic = PUBLIC.includes(pathname)
  // Short share links (orelink.co.zw/r/CODE, /n/CODE) just forward to the listing or story.
  const onShare = /^\/(r|n)\/[^/]+$/.test(pathname)

  let target = null
  if (supabaseReady && ready && !onShare) {
    if (!session && !onOpen && !onPublic && pathname !== '/') target = '/'
    else if (session && !busy && !profile && pathname !== '/join') target = '/join'
    else if (session && !busy && profile && onOpen) target = '/'
  }

  useEffect(() => { if (target) router.replace(target) }, [target, router])

  if (onShare) return children
  if (!supabaseReady) return <SetupNeeded />
  if (!ready || target) return <Loading />
  if (!session) {
    if (pathname === '/') return <Landing />
    if (onPublic) return <PublicPage>{children}</PublicPage>
    return children
  }
  if (busy || !profile) {
    if (busy && !onOpen) return <Loading />
    return children
  }
  return <Shell>{children}</Shell>
}
