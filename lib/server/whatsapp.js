// OreLink's own WhatsApp number (WhatsApp Business Platform, Meta Cloud API). SERVER ONLY.
// Off until these are in .env.local (no NEXT_PUBLIC_):
//   WHATSAPP_TOKEN        permanent access token from Meta
//   WHATSAPP_PHONE_ID     the phone number ID (not the number itself)
//   WHATSAPP_APP_SECRET   app secret, to check replies really come from Meta
//   WHATSAPP_VERIFY_TOKEN any word you choose, also typed into Meta's webhook settings
// Templates to create and get approved in Meta (WhatsApp Manager > Message templates), language English:
//   orelink_update    Utility. Body: "OreLink update: {{1}}\n{{2}}"
//   orelink_question  Utility. Body: "OreLink question about {{1}}:\n{{2}}" + two Quick reply buttons: "Yes", "No"
//   orelink_code      Authentication. Code delivery: "Copy code" button. (Meta writes the body: "{{1}} is your verification code.")
import crypto from 'crypto'

const API = 'https://graph.facebook.com/v21.0/'

export function waEnabled() {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID)
}

// 0771234567 -> 263771234567. Numbers already starting with a country code are kept.
export function intl(phone) {
  let p = String(phone || '').replace(/\D/g, '')
  if (!p) return ''
  if (p.startsWith('00')) p = p.slice(2)
  if (p.startsWith('0')) p = '263' + p.slice(1)
  return p.length >= 10 ? p : ''
}

async function send(payload) {
  const r = await fetch(API + process.env.WHATSAPP_PHONE_ID + '/messages', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j.error && j.error.message) || 'WhatsApp error ' + r.status)
  return j
}

const clip = (s, n) => String(s || '').replace(/[\n\t]+/g, ' ').replace(/ {4,}/g, '   ').slice(0, n)

// A deal update from OreLink.
export function sendUpdate(to, title, body) {
  return send({
    to, type: 'template',
    template: { name: 'orelink_update', language: { code: 'en' }, components: [
      { type: 'body', parameters: [{ type: 'text', text: clip(title, 120) }, { type: 'text', text: clip(body, 900) }] },
    ] },
  })
}

// A 6-digit sign-up code (Authentication template with a "Copy code" button).
export function sendCode(to, code) {
  return send({
    to, type: 'template',
    template: { name: 'orelink_code', language: { code: 'en' }, components: [
      { type: 'body', parameters: [{ type: 'text', text: code }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
    ] },
  })
}

// A Yes / No question. Tapping a button comes back to /api/wa/webhook with the payload.
export function sendYesNo(to, about, question, messageId) {
  return send({
    to, type: 'template',
    template: { name: 'orelink_question', language: { code: 'en' }, components: [
      { type: 'body', parameters: [{ type: 'text', text: clip(about, 120) }, { type: 'text', text: clip(question, 600) }] },
      { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: 'ans:' + messageId + ':Yes' }] },
      { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: 'ans:' + messageId + ':No' }] },
    ] },
  })
}

// Check that a webhook call really comes from Meta.
export function validSignature(raw, header) {
  const secret = process.env.WHATSAPP_APP_SECRET
  if (!secret || !header) return false
  const want = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex')
  const a = Buffer.from(want), b = Buffer.from(String(header))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
