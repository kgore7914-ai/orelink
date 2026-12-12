'use client'
// Phone and browser push notifications, plus the live unread count for the bell.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient.js'

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}
export const pushConfigured = !!KEY

// iPhone/iPad in Safari: push only works once OreLink is added to the home screen.
export function needsInstall() {
  if (typeof window === 'undefined') return false
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  return ios && !standalone
}

function keyBytes(b64) {
  const p = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(p)
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function registerSW() {
  if (!pushSupported()) return null
  try { return await navigator.serviceWorker.register('/sw.js', { scope: '/' }) } catch (e) { return null }
}

async function token() {
  const { data } = await supabase.auth.getSession()
  return data && data.session && data.session.access_token
}

// Save this device's subscription for the signed-in member.
async function save(uid, sub) {
  const j = sub.toJSON()
  const { error } = await supabase.from('push_subs').upsert({
    endpoint: j.endpoint, user_id: uid, p256dh: j.keys.p256dh, auth: j.keys.auth,
    agent: navigator.userAgent.slice(0, 200), last_seen: new Date().toISOString(),
  }, { onConflict: 'endpoint' })
  if (error) throw new Error(error.message)
}

// Is push on for this device? 'on' | 'off' | 'blocked' | 'unsupported' | 'install' | 'unset'
export function usePush(uid) {
  const [state, setState] = useState('off')
  const check = useCallback(async () => {
    if (!pushConfigured) return setState('unset')
    if (needsInstall()) return setState('install')
    if (!pushSupported()) return setState('unsupported')
    if (Notification.permission === 'denied') return setState('blocked')
    const reg = await registerSW()
    const sub = reg && await reg.pushManager.getSubscription()
    if (sub && uid && Notification.permission === 'granted') {
      // Keep the saved copy fresh (and linked to whoever is signed in on this device now).
      save(uid, sub).catch(() => {})
      return setState('on')
    }
    setState('off')
  }, [uid])
  useEffect(() => { check() }, [check])

  const enable = useCallback(async () => {
    if (!uid) throw new Error('Sign in first.')
    if (!pushConfigured) throw new Error('Push is not set up on the server yet (VAPID keys missing).')
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') { await check(); throw new Error(perm === 'denied' ? 'Notifications are blocked for OreLink in your browser settings.' : 'You did not allow notifications.') }
    const reg = await registerSW()
    if (!reg) throw new Error('This browser could not start notifications.')
    await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) })
    await save(uid, sub)
    setState('on')
  }, [uid, check])

  const disable = useCallback(async () => {
    const reg = pushSupported() && await navigator.serviceWorker.getRegistration('/')
    const sub = reg && await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.from('push_subs').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe().catch(() => {})
    }
    setState('off')
  }, [])

  return { state, enable, disable, recheck: check }
}

// Ask the server to push a test notification to all of my devices.
export async function sendTestPush() {
  const tok = await token()
  if (!tok) throw new Error('Sign in first.')
  const r = await fetch('/api/push/send', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ test: true }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Could not send (' + r.status + ')')
  return j
}

// After an admin writes a notice for a member, send it out (push + WhatsApp) right away.
export async function deliverFor(userId) {
  try {
    const tok = await token()
    if (!tok || !userId) return
    await fetch('/api/push/send', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ user_id: userId }) })
  } catch (e) { /* it still shows in the app */ }
}

// Unread notices, kept live. Feeds the bell badge.
export function useNoticeCount(uid) {
  const [n, setN] = useState(0)
  const load = useCallback(async () => {
    if (!uid) { setN(0); return }
    const { count } = await supabase.from('notices').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('read', false)
    setN(count || 0)
  }, [uid])
  useEffect(() => {
    if (!uid) { setN(0); return }
    load()
    const ch = supabase.channel('notice-count-' + uid + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices', filter: 'user_id=eq.' + uid }, () => load())
      .subscribe()
    const r = () => load()
    window.addEventListener('ol:notices', r)
    window.addEventListener('focus', r)
    return () => { window.removeEventListener('ol:notices', r); window.removeEventListener('focus', r); supabase.removeChannel(ch) }
  }, [uid, load])
  return n
}
