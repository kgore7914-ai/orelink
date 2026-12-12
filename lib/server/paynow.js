// Paynow (Zimbabwe) helpers. SERVER ONLY: never import this from a page or component.
// Docs: https://developers.paynow.co.zw
import crypto from 'node:crypto'

const BASE = 'https://www.paynow.co.zw/interface/'
const PAID = ['Paid', 'Awaiting Delivery', 'Delivered']

export function config() {
  const id = process.env.PAYNOW_INTEGRATION_ID
  const key = process.env.PAYNOW_INTEGRATION_KEY
  if (!id || !key) throw new Error('Paynow is not set up yet: add PAYNOW_INTEGRATION_ID and PAYNOW_INTEGRATION_KEY to .env.local')
  return { id, key }
}

export function isPaid(status) {
  return PAID.some((s) => s.toLowerCase() === String(status || '').toLowerCase())
}

// Paynow hash: join the values (in the order they are sent), add the integration
// key, SHA512, upper-case hex.
export function makeHash(values, key) {
  const s = values.join('') + key
  return crypto.createHash('sha512').update(s, 'utf8').digest('hex').toUpperCase()
}

// Check a message from Paynow is genuine (hash over every field except "hash").
export function verify(params, key) {
  const vals = []
  let got = ''
  for (const [k, v] of params) { if (k.toLowerCase() === 'hash') got = v; else vals.push(v) }
  return !!got && makeHash(vals, key) === got.toUpperCase()
}

async function post(url, fields) {
  const body = new URLSearchParams(fields).toString()
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, cache: 'no-store' })
  const text = await r.text()
  return new URLSearchParams(text)
}

// Start a payment. method: 'ecocash' | 'onemoney' (PIN prompt on the phone) or 'web' (Paynow page).
export async function initiate({ reference, amount, info, email, returnUrl, resultUrl, method, phone }) {
  const { id, key } = config()
  const mobile = method === 'ecocash' || method === 'onemoney'
  const f = [
    ['id', id],
    ['reference', reference],
    ['amount', Number(amount).toFixed(2)],
    ['additionalinfo', info || ''],
    ['returnurl', returnUrl],
    ['resulturl', resultUrl],
  ]
  if (email) f.push(['authemail', email])
  if (mobile) { f.push(['phone', phone]); f.push(['method', method]) }
  f.push(['status', 'Message'])
  f.push(['hash', makeHash(f.map((x) => x[1]), key)])

  const res = await post(BASE + (mobile ? 'remotetransaction' : 'initiatetransaction'), f)
  const st = (res.get('status') || '').toLowerCase()
  if (st !== 'ok') throw new Error(res.get('error') || 'Paynow did not accept the payment request')
  if (!verify(res, key)) throw new Error('Could not confirm the reply from Paynow (hash mismatch)')
  return {
    pollUrl: res.get('pollurl'),
    redirect: res.get('browserurl') || null,
    instructions: res.get('instructions') || null,
    paynowRef: res.get('paynowreference') || null,
  }
}

// Ask Paynow for the latest status of a payment.
export async function poll(pollUrl) {
  const { key } = config()
  const res = await post(pollUrl, [])
  if (!verify(res, key)) throw new Error('Could not confirm the reply from Paynow (hash mismatch)')
  return { status: res.get('status'), paynowRef: res.get('paynowreference'), reference: res.get('reference'), amount: res.get('amount') }
}
