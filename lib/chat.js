'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient.js'

// Open the chat about a listing (create it the first time), like the prototype's startChat.
export async function startChat(user, col, it, title) {
  if (!user || !it || it.user_id === user.id) return null
  const ex = await supabase.from('threads').select('id').eq('item_type', col).eq('item_id', it.id).eq('other', user.id).maybeSingle()
  if (ex.data) return ex.data.id
  const { data, error } = await supabase.from('threads')
    .insert({ item_type: col, item_id: it.id, title: title, owner: it.user_id, other: user.id })
    .select('id').single()
  if (error) throw new Error(error.message)
  return data.id
}

// When did I last read each chat? Kept on this device.
function readMap(uid) {
  try { return JSON.parse(localStorage.getItem('rd_' + uid) || '{}') } catch (e) { return {} }
}
export function markRead(uid, tid) {
  if (!uid || !tid) return
  const m = readMap(uid)
  m[tid] = Date.now()
  try { localStorage.setItem('rd_' + uid, JSON.stringify(m)) } catch (e) {}
  window.dispatchEvent(new Event('ol:read'))
}
export function lastRead(uid, tid) {
  return readMap(uid)[tid] || 0
}

// Unread messages per chat, kept live. Used for the badges on Chats.
export function useUnread(uid) {
  const [counts, setCounts] = useState({})

  const load = useCallback(async () => {
    if (!uid) return
    const th = await supabase.from('threads').select('id').or('owner.eq.' + uid + ',other.eq.' + uid)
    const ids = (th.data || []).map((x) => x.id)
    if (!ids.length) { setCounts({}); return }
    const since = new Date(Date.now() - 30 * 864e5).toISOString()
    const ms = await supabase.from('messages').select('thread_id,sender,created_at').in('thread_id', ids).neq('sender', uid).gte('created_at', since)
    const rm = readMap(uid), c = {}
    ;(ms.data || []).forEach((m) => {
      if (new Date(m.created_at).getTime() > (rm[m.thread_id] || 0)) c[m.thread_id] = (c[m.thread_id] || 0) + 1
    })
    setCounts(c)
  }, [uid])

  useEffect(() => {
    if (!uid) return
    load()
    const ch = supabase.channel('unread-' + uid + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'threads' }, () => load())
      .subscribe()
    const r = () => load()
    window.addEventListener('ol:read', r)
    return () => { window.removeEventListener('ol:read', r); supabase.removeChannel(ch) }
  }, [uid, load])

  const total = Object.values(counts).reduce((t, x) => t + x, 0)
  return { counts, total, reload: load }
}
