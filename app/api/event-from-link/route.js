// Admin › Events › "Add from a link": reads the organiser's page and returns its
// details to fill the event form. Admins only. Pictures are not copied.
import { admin, userFrom } from '../../../lib/server/supa.js'
import { readPage } from '../../../lib/server/pageinfo.js'

export const runtime = 'nodejs'

export async function POST(request) {
  const user = await userFrom(request)
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const { data: isAdmin } = await admin().from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
  if (!isAdmin) return Response.json({ error: 'Only the OreLink team can do this.' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  try {
    return Response.json(await readPage(String(body.url || '').trim()))
  } catch (e) {
    const m = e && e.name === 'TimeoutError' ? 'The website took too long to answer.' : (e && e.message) || 'Could not read that page.'
    return Response.json({ error: m }, { status: 400 })
  }
}
