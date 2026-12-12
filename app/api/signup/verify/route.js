// Check the 6-digit sign-up code. 5 wrong tries or 10 minutes and a new code is needed.
import crypto from 'crypto'
import { admin, userFrom } from '../../../../lib/server/supa.js'
import { hashCode } from '../../../../lib/server/codes.js'

export const runtime = 'nodejs'

const fail = (error, status) => Response.json({ error }, { status: status || 400 })

export async function POST(request) {
  const user = await userFrom(request)
  if (!user) return fail('Your session has ended. Go back and try again.', 401)
  const body = await request.json().catch(() => ({}))
  const via = body.via === 'gmail' ? 'gmail' : 'wa'
  const code = String(body.code || '').replace(/\D/g, '')
  const where = via === 'wa' ? 'WhatsApp' : 'Gmail'
  const db = admin()

  const { data: row } = await db.from('signup_codes').select('*').eq('user_id', user.id).eq('via', via).maybeSingle()
  if (row && row.verified_at) return Response.json({ verified: true })
  if (!row || !row.code_hash) return fail('Ask for a new code.')
  if (new Date(row.expires_at).getTime() < Date.now()) return fail('This code has expired. Ask for a new one.')
  if (row.tries >= 5) return fail('Too many wrong tries. Ask for a new code.')

  const a = Buffer.from(hashCode(user.id, code)), b = Buffer.from(row.code_hash)
  if (code.length !== 6 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await db.from('signup_codes').update({ tries: row.tries + 1 }).eq('user_id', user.id).eq('via', via)
    return fail('That code is not right. Check your ' + where + ' and try again.')
  }
  await db.from('signup_codes').update({ verified_at: new Date().toISOString(), code_hash: null }).eq('user_id', user.id).eq('via', via)
  return Response.json({ verified: true })
}
