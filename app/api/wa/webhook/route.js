// Meta calls this when someone taps Yes / No on an OreLink WhatsApp question,
// or writes to OreLink's number. In Meta's app settings, set the webhook to:
//   https://YOUR-SITE/api/wa/webhook   with the verify token = WHATSAPP_VERIFY_TOKEN
// and subscribe to "messages".
import { admin } from '../../../../lib/server/supa.js'
import { intl, validSignature } from '../../../../lib/server/whatsapp.js'

export const runtime = 'nodejs'

// Meta checks the webhook once when you save it.
export async function GET(request) {
  const u = new URL(request.url)
  const ok = u.searchParams.get('hub.mode') === 'subscribe' && process.env.WHATSAPP_VERIFY_TOKEN &&
    u.searchParams.get('hub.verify_token') === process.env.WHATSAPP_VERIFY_TOKEN
  if (!ok) return new Response('Forbidden', { status: 403 })
  return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 })
}

export async function POST(request) {
  const raw = await request.text()
  if (!validSignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('Bad signature', { status: 401 })
  let body
  try { body = JSON.parse(raw) } catch (e) { return new Response('ok') }

  const db = admin()
  const msgs = []
  ;(body.entry || []).forEach((e) => (e.changes || []).forEach((c) => ((c.value && c.value.messages) || []).forEach((m) => msgs.push(m))))

  for (const m of msgs) {
    const payload = (m.button && m.button.payload) || (m.interactive && m.interactive.button_reply && m.interactive.button_reply.id) || ''
    const hit = /^ans:([0-9a-f-]{36}):(Yes|No)$/i.exec(payload)
    if (!hit) continue // other messages are for the OreLink team to read in WhatsApp
    const [, mid, ansRaw] = hit
    const ans = ansRaw[0].toUpperCase() + ansRaw.slice(1).toLowerCase()

    const { data: q } = await db.from('messages').select('*').eq('id', mid).maybeSingle()
    if (!q || q.kind !== 'question' || (q.data || {}).type !== 'yesno' || (q.data || {}).answer != null) continue
    const to = q.data.to
    const { data: c } = await db.from('contacts').select('phone').eq('user_id', to).maybeSingle()
    if (!c || intl(c.phone) !== intl(m.from)) continue // only the person who was asked can answer

    const now = new Date().toISOString()
    await db.from('messages').update({ data: { ...q.data, answer: ans, answered_at: now, via: 'whatsapp' } }).eq('id', mid).is('data->>answer', null)
    await db.from('threads').update({ last_body: 'Answer: ' + ans, last_sender: to, last_at: now, updated_at: now }).eq('id', q.thread_id)
    if (q.data.from && q.data.from !== 'orelink') {
      await db.from('notices').insert({ user_id: q.data.from, thread_id: q.thread_id, title: 'Your question was answered', body: q.data.text + ' ' + ans })
    }
  }
  return new Response('ok')
}
