// Start the USD registration payment with Paynow. Called by the profile page.
import { admin, userFrom, siteUrl } from '../../../../lib/server/supa.js'
import { initiate } from '../../../../lib/server/paynow.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const METHODS = ['ecocash', 'onemoney', 'web']

export async function POST(request) {
  try {
    const user = await userFrom(request)
    if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
    const body = await request.json().catch(() => ({}))
    const method = METHODS.includes(body.method) ? body.method : 'ecocash'
    let phone = String(body.phone || '').replace(/\D/g, '')
    if (phone.startsWith('263')) phone = '0' + phone.slice(3)
    if (method !== 'web' && !/^07\d{8}$/.test(phone)) return Response.json({ error: 'Enter your EcoCash or OneMoney number, e.g. 0771234567' }, { status: 400 })

    const db = admin()
    const { data: prof } = await db.from('profiles').select('id,name,plan').eq('id', user.id).maybeSingle()
    if (!prof) return Response.json({ error: 'Create your profile first.' }, { status: 400 })

    // Registration fee: USD 50 for a person, USD 100 for a company (set FEE_PERSON_USD / FEE_COMPANY_USD to change).
    const kind = body.kind === 'company' ? 'company' : 'person'
    const amount = Number(kind === 'company' ? (process.env.FEE_COMPANY_USD || 100) : (process.env.FEE_PERSON_USD || 50))
    const reference = 'OL-' + Date.now().toString(36).toUpperCase() + '-' + user.id.slice(0, 4).toUpperCase()
    const site = siteUrl(request)
    // In Paynow test mode the payer email must be one of YOUR Paynow login emails.
    const email = process.env.PAYNOW_AUTH_EMAIL || user.email

    const { data: pay, error } = await db.from('payments').insert({
      user_id: user.id, reference, amount, method, purpose: kind === 'company' ? 'registration-company' : 'registration', phone: method === 'web' ? null : phone,
    }).select('*').single()
    if (error) throw new Error(error.message)

    const r = await initiate({
      reference, amount, method, phone, email,
      info: 'OreLink ' + (prof.plan || 'Member') + ' registration' + (kind === 'company' ? ' (company)' : ''),
      returnUrl: site + '/me?paid=' + encodeURIComponent(reference),
      resultUrl: site + '/api/pay/result',
    })
    await db.from('payments').update({ poll_url: r.pollUrl, instructions: r.instructions, paynow_ref: r.paynowRef, status: 'Sent', updated_at: new Date().toISOString() }).eq('id', pay.id)
    return Response.json({ reference, redirect: r.redirect, instructions: r.instructions })
  } catch (e) {
    return Response.json({ error: e.message || String(e) }, { status: 500 })
  }
}
