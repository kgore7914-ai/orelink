// Send notices out of the app (phone/browser push and WhatsApp).
//  - From the database (part 25 trigger, via pg_net): header x-orelink-hook = PUSH_HOOK_SECRET,
//    body { id } for one new notice. This covers price alerts and everything else,
//    once the site is online (SITE_URL) and the secret is saved in Supabase Vault.
//  - Signed-in member, body { test: true }: a test push to all of their own devices.
//  - Signed-in admin, body { user_id }: send that member's new notices now (admin notices).
import crypto from 'crypto'
import { admin, userFrom } from '../../../../lib/server/supa.js'
import { deliver, pending } from '../../../../lib/server/deliver.js'
import { pushEnabled, pushToUser } from '../../../../lib/server/push.js'

export const runtime = 'nodejs'

function hookOk(request) {
  const want = process.env.PUSH_HOOK_SECRET || ''
  const got = request.headers.get('x-orelink-hook') || ''
  if (!want || !got) return false
  const a = Buffer.from(want), b = Buffer.from(got)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}))
  const db = admin()

  if (hookOk(request)) {
    const id = String(body.id || '')
    const q = /^[0-9a-f-]{36}$/i.test(id) ? db.from('notices').select('*').eq('id', id) : pending(db)
    const { data: ns } = await q
    return Response.json(await deliver(db, ns))
  }

  const user = await userFrom(request)
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 })

  if (body.test) {
    if (!pushEnabled()) return Response.json({ error: 'Push is off on the server: add the VAPID keys to .env.local and restart.' }, { status: 503 })
    const n = await pushToUser(db, user.id, { title: 'OreLink test', body: 'Push notifications are working on this device.', url: '/notifications', tag: 'test' })
    if (!n) return Response.json({ error: 'No device has alerts switched on for your account yet.' }, { status: 404 })
    return Response.json({ sent: n })
  }

  const uid = String(body.user_id || '')
  if (/^[0-9a-f-]{36}$/i.test(uid)) {
    const { data: ad } = await db.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!ad) return Response.json({ error: 'Only the OreLink team can do this.' }, { status: 403 })
    const { data: ns } = await pending(db).eq('user_id', uid)
    return Response.json(await deliver(db, ns))
  }
  return Response.json({ error: 'Nothing to send.' }, { status: 400 })
}
