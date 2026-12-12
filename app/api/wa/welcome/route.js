// Send the new member's welcome (with the OreLink WhatsApp channel link) to
// their WhatsApp, from OreLink's number. The text comes from the database
// (part 20 writes it when the profile is created), never from the caller.
import { admin, userFrom } from '../../../../lib/server/supa.js'
import { waEnabled, intl, sendUpdate } from '../../../../lib/server/whatsapp.js'

export const runtime = 'nodejs'

export async function POST(request) {
  const user = await userFrom(request)
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  if (!waEnabled()) return Response.json({ enabled: false, sent: 0 })

  const db = admin()
  const { data: ns } = await db.from('notices').select('*').eq('user_id', user.id).is('wa_sent_at', null)
    .contains('data', { type: 'welcome' }).limit(1)
  const n = ns && ns[0]
  if (!n) return Response.json({ enabled: true, sent: 0 })

  // Mark first, so the welcome is never sent twice.
  const { data: claimed } = await db.from('notices').update({ wa_sent_at: new Date().toISOString() }).eq('id', n.id).is('wa_sent_at', null).select('id')
  if (!claimed || !claimed.length) return Response.json({ enabled: true, sent: 0 })

  const { data: c } = await db.from('contacts').select('phone').eq('user_id', user.id).maybeSingle()
  const to = intl(c && c.phone)
  if (!to) return Response.json({ enabled: true, sent: 0 })
  try {
    await sendUpdate(to, n.title, n.body)
    return Response.json({ enabled: true, sent: 1 })
  } catch (e) {
    return Response.json({ enabled: true, sent: 0, error: e.message })
  }
}
