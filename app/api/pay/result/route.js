// Paynow calls this address when a payment's status changes (the "result URL").
// It only works once OreLink is online; on localhost the app checks the status itself.
import { admin, applyStatus } from '../../../../lib/server/supa.js'
import { verify, config } from '../../../../lib/server/paynow.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const text = await request.text()
    const params = new URLSearchParams(text)
    if (!verify(params, config().key)) return new Response('Invalid hash', { status: 400 })
    const db = admin()
    const { data: pay } = await db.from('payments').select('*').eq('reference', params.get('reference') || '').maybeSingle()
    if (pay) await applyStatus(db, pay, params.get('status'), params.get('paynowreference'))
    return new Response('OK')
  } catch (e) {
    return new Response('Error', { status: 500 })
  }
}
