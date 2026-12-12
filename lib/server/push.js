// Phone and browser push (Web Push with VAPID keys). SERVER ONLY.
// Off until these are in .env.local:
//   NEXT_PUBLIC_VAPID_PUBLIC_KEY  public key (the browser needs it, so it has NEXT_PUBLIC_)
//   VAPID_PRIVATE_KEY             private key (never NEXT_PUBLIC_)
//   VAPID_SUBJECT                 mailto:your-support-email
// Make the pair once with:  npx web-push generate-vapid-keys
import { setVapidDetails, sendNotification } from 'web-push'

let ready = false
export function pushEnabled() {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}
function init() {
  if (ready) return
  setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@orelink.co.zw', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY)
  ready = true
}

// Where a tap on the notification should go.
export function urlFor(n) {
  if (n.thread_id) return '/chats?t=' + n.thread_id
  if (n.data && n.data.sym) return '/feed?m=' + encodeURIComponent(n.data.sym)
  return '/notifications'
}

// Push one message to every device a member switched alerts on for.
// Returns how many devices got it. Dead subscriptions are removed.
export async function pushToUser(db, userId, msg) {
  if (!pushEnabled()) return 0
  init()
  const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', userId)
  let n = 0
  for (const s of subs || []) {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 60 * 60 * 24, urgency: 'high' })
      n++
    } catch (e) {
      // 404/410: the browser dropped this subscription (app removed, permission reset).
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await db.from('push_subs').delete().eq('endpoint', s.endpoint)
      else console.error('push failed', e && e.statusCode, e && e.body)
    }
  }
  return n
}
