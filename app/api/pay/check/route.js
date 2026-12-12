// Ask Paynow for the latest status of one of the signed-in member's payments.
import { admin, userFrom, applyStatus } from '../../../../lib/server/supa.js'
import { poll, isPaid } from '../../../../lib/server/paynow.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const user = await userFrom(request)
    if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
    const { reference } = await request.json().catch(() => ({}))
    const db = admin()
    const { data: pay } = await db.from('payments').select('*').eq('reference', String(reference || '')).eq('user_id', user.id).maybeSingle()
    if (!pay) return Response.json({ error: 'Payment not found' }, { status: 404 })
    if (pay.paid || !pay.poll_url) return Response.json({ status: pay.status, paid: pay.paid, paynowRef: pay.paynow_ref })
    const r = await poll(pay.poll_url)
    const up = await applyStatus(db, pay, r.status, r.paynowRef)
    return Response.json({ status: up.status, paid: isPaid(up.status) || up.paid, paynowRef: up.paynow_ref })
  } catch (e) {
    return Response.json({ error: e.message || String(e) }, { status: 500 })
  }
}
