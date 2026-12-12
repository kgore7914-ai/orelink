// Send this deal's new notifications out of the app: phone/browser push and WhatsApp.
// Called by the app right after a deal step (lib/deal.js flushWhatsApp).
// The text always comes from the database, never from the person calling.
import { admin, userFrom } from '../../../../lib/server/supa.js'
import { deliver, pending } from '../../../../lib/server/deliver.js'
import { waEnabled } from '../../../../lib/server/whatsapp.js'
import { pushEnabled } from '../../../../lib/server/push.js'

export const runtime = 'nodejs'

export async function POST(request) {
  const user = await userFrom(request)
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const tid = String(body.thread_id || '')
  if (!/^[0-9a-f-]{36}$/i.test(tid)) return Response.json({ error: 'Bad deal.' }, { status: 400 })

  const db = admin()
  const [th, ad] = await Promise.all([
    db.from('threads').select('id,owner,other').eq('id', tid).maybeSingle(),
    db.from('admins').select('user_id').eq('user_id', user.id).maybeSingle(),
  ])
  const t = th.data
  if (!t) return Response.json({ error: 'Deal not found.' }, { status: 404 })
  if (t.owner !== user.id && t.other !== user.id && !ad.data) return Response.json({ error: 'Not your deal.' }, { status: 403 })
  if (!waEnabled() && !pushEnabled()) return Response.json({ enabled: false, sent: 0 })

  const { data: ns } = await pending(db).eq('thread_id', tid)
  const r = await deliver(db, ns)
  return Response.json({ enabled: true, sent: r.push + r.whatsapp, ...r })
}
