// Emails from OreLink, sent through Resend (resend.com, free for 100 emails a day). SERVER ONLY.
// Off until these are in .env.local and on Vercel (no NEXT_PUBLIC_):
//   RESEND_API_KEY  Resend > API Keys > Create API key (Sending access)
//   MAIL_FROM       the sender, on a domain verified in Resend > Domains,
//                   e.g. OreLink <codes@orelink.co.zw>. Not a @gmail.com address:
//                   mail sent "from Gmail" by another service lands in spam.

export function mailEnabled() {
  return !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM)
}

function sender() {
  const f = String(process.env.MAIL_FROM || '').trim()
  return f.includes('<') ? f : 'OreLink <' + f + '>'
}

async function sendMail(to, subject, html, text) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: sender(), to: [to], subject, html, text }),
  })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j.message || 'Email error ' + r.status)
  }
}

// The 6-digit sign-up code.
export function sendCodeMail(to, code) {
  const html = '<div style="font-family:system-ui,Segoe UI,Roboto,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#1d1b18">'
    + '<div style="font-weight:800;letter-spacing:.06em;font-size:18px">ORE<span style="color:#d18a12">LINK</span></div>'
    + '<h2 style="margin:22px 0 8px;font-size:20px">Your sign-up code</h2>'
    + '<p style="color:#5d6773;margin:0 0 18px">Enter this code in OreLink to confirm your Gmail. It works for 10 minutes.</p>'
    + '<div style="font-size:32px;font-weight:800;letter-spacing:10px;background:#f6f3ee;border-radius:12px;padding:16px;text-align:center">' + code + '</div>'
    + '<p style="color:#8b95a1;font-size:13px;margin:18px 0 0">If you did not sign up for OreLink, ignore this email.</p></div>'
  return sendMail(to, code + ' is your OreLink code', html, code + ' is your OreLink sign-up code. It works for 10 minutes.')
}
