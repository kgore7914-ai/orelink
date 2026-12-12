// Send notices out of the app: phone/browser push and WhatsApp. SERVER ONLY.
// The text always comes from the database (written by OreLink's own functions),
// never from whoever triggers the send, so members cannot message each other through it.
// Each channel is claimed before sending (push_sent_at, wa_sent_at) so nothing goes twice.
import { pushEnabled, pushToUser, urlFor } from './push.js'
import { waEnabled, intl, sendUpdate, sendYesNo } from './whatsapp.js'

async function claim(db, id, col) {
  const { data } = await db.from('notices').update({ [col]: new Date().toISOString() }).eq('id', id).is(col, null).select('id')
  return !!(data && data.length)
}

export async function deliver(db, notices) {
  const out = { push: 0, whatsapp: 0, errors: [] }
  if (!notices || !notices.length) return out
  const wa = waEnabled(), pu = pushEnabled()

  const PH = {}, TT = {}
  if (wa) {
    const ids = Array.from(new Set(notices.map((n) => n.user_id)))
    const { data: cs } = await db.from('contacts').select('user_id,phone').in('user_id', ids)
    ;(cs || []).forEach((c) => { PH[c.user_id] = intl(c.phone) })
    const tids = Array.from(new Set(notices.map((n) => n.thread_id).filter(Boolean)))
    if (tids.length) {
      const { data: ts } = await db.from('threads').select('id,title').in('id', tids)
      ;(ts || []).forEach((t) => { TT[t.id] = t.title })
    }
  }

  for (const n of notices) {
    if (pu && !n.push_sent_at && await claim(db, n.id, 'push_sent_at')) {
      try { out.push += await pushToUser(db, n.user_id, { title: n.title, body: n.body, url: urlFor(n), tag: n.thread_id || n.id }) }
      catch (e) { out.errors.push('push: ' + e.message) }
    }
    if (wa && !n.wa_sent_at && PH[n.user_id] && await claim(db, n.id, 'wa_sent_at')) {
      try {
        const d = n.data || {}
        if (d.type === 'yesno' && d.m) {
          const q = String(n.body).split(': ').slice(1).join(': ') || n.body
          await sendYesNo(PH[n.user_id], TT[n.thread_id] || 'your deal', q, d.m)
        } else {
          await sendUpdate(PH[n.user_id], n.title, n.body)
        }
        out.whatsapp++
      } catch (e) { out.errors.push('whatsapp: ' + e.message) }
    }
  }
  return out
}

// Notices from the last 30 minutes that still need a channel.
export function pending(db) {
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString()
  return db.from('notices').select('*').gte('created_at', since).or('push_sent_at.is.null,wa_sent_at.is.null').order('created_at')
}
