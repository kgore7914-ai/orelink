// Send a 6-digit sign-up code to the member's WhatsApp or Gmail.
// The member is already signed in (Gmail + password); the code confirms one of their contacts.
import crypto from 'crypto'
import { admin, userFrom } from '../../../../lib/server/supa.js'
import { waEnabled, intl, sendCode } from '../../../../lib/server/whatsapp.js'
import { mailEnabled, sendCodeMail } from '../../../../lib/server/email.js'
import { hashCode } from '../../../../lib/server/codes.js'

export const runtime = 'nodejs'

const GMAIL = /^[^\s@]+@(gmail|googlemail)\.com$/i
const fail = (error, status) => Response.json({ error }, { status: status || 400 })

export async function POST(request) {
  const user = await userFrom(request)
  if (!user) return fail('Your session has ended. Go back and try again.', 401)
  const body = await request.json().catch(() => ({}))
  const via = body.via === 'gmail' ? 'gmail' : 'wa'
  const db = admin()

  // Already confirmed (e.g. came back later): no new code needed.
  const { data: done } = await db.from('signup_codes').select('via').eq('user_id', user.id).not('verified_at', 'is', null).limit(1)
  if (done && done.length) return Response.json({ verified: true })

  let target
  if (via === 'gmail') {
    target = String(user.email || '').toLowerCase()
    if (!GMAIL.test(target)) return fail('Enter a valid Gmail address, like name@gmail.com')
    if (!mailEnabled()) return fail('Gmail codes are not switched on yet. Choose WhatsApp.', 503)
  } else {
    target = intl(body.phone)
    if (!target) return fail('Enter a valid phone number')
    if (!waEnabled()) return fail('WhatsApp codes are not switched on yet. Choose Gmail.', 503)
    const { data: used } = await db.from('contacts').select('user_id').eq('phone', '+' + target).neq('user_id', user.id).limit(1)
    if (used && used.length) return fail('This number already has an account. Sign in instead.', 409)
  }

  const { data: row } = await db.from('signup_codes').select('*').eq('user_id', user.id).eq('via', via).maybeSingle()
  const now = Date.now()
  if (row && row.sent_at && now - new Date(row.sent_at).getTime() < 40000) return fail('Wait a few seconds before asking for a new code.', 429)
  let sends = 1
  let win = new Date(now).toISOString()
  if (row && row.window_start && now - new Date(row.window_start).getTime() < 3600000) {
    sends = row.sends + 1; win = row.window_start
    if (sends > 5) return fail('Too many codes were requested. Wait an hour and try again.', 429)
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const { error } = await db.from('signup_codes').upsert({
    user_id: user.id, via, target, code_hash: hashCode(user.id, code),
    expires_at: new Date(now + 10 * 60000).toISOString(), tries: 0, sends, window_start: win,
    sent_at: new Date(now).toISOString(), verified_at: null,
  })
  if (error) return fail('Could not make a code. Try again.', 500)

  try {
    if (via === 'wa') await sendCode(target, code)
    else await sendCodeMail(target, code)
  } catch (e) {
    return fail('We could not send the code. Try the other option.', 502)
  }
  return Response.json({ sent: true, via })
}
