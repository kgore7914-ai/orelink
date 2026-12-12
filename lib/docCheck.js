'use client'
// Free document reader: Tesseract.js reads the text from a photo of a
// document on the member's device, then simple checks look for the
// holder's name, a document number, the mineral, the district and the
// expiry date. No account or key needed. Install once:  pnpm add tesseract.js@5
// The OreLink team still checks every document by eye.

export async function readText(file, onProgress) {
  const { createWorker } = await import('tesseract.js')
  const w = await createWorker('eng', 1, {
    logger: (m) => { if (onProgress && m && m.status === 'recognizing text') onProgress(m.progress || 0) },
  })
  try {
    const r = await w.recognize(file)
    return { text: (r.data && r.data.text) || '', conf: (r.data && r.data.confidence) || 0 }
  } finally {
    await w.terminate()
  }
}

const MINERALS = ['gold', 'chrome', 'chromite', 'lithium', 'diamond', 'coal', 'copper', 'nickel', 'platinum', 'iron ore', 'manganese', 'tantalite', 'granite', 'emerald', 'tin', 'silver', 'graphite']
const PLACES = ['Mazowe', 'Shamva', 'Bindura', 'Kadoma', 'Kwekwe', 'Gweru', 'Shurugwi', 'Zvishavane', 'Mutare', 'Masvingo', 'Gwanda', 'Filabusi', 'Bulawayo', 'Hwange', 'Chegutu', 'Chinhoyi', 'Mberengwa', 'Bikita', 'Goromonzi', 'Mutoko', 'Makonde', 'Insiza', 'Umzingwane', 'Matobo', 'Penhalonga', 'Harare', 'Guruve', 'Mhangura', 'Mutorashanga', 'Chimanimani', 'Beitbridge', 'Plumtree', 'Marondera', 'Rusape', 'Chiredzi', 'Gokwe', 'Lupane', 'Hurungwe', 'Karoi', 'Kariba', 'Esigodini', 'Silobela', 'Zvimba', 'Chipinge']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function dates(text) {
  const out = []
  const add = (i, y, m, d) => {
    y = +y; m = +m; d = +d
    if (y < 100) y += 2000
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return
    out.push({ i, at: new Date(y, m - 1, d) })
  }
  let r
  const a = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g // 14/12/2026 (day first, as in Zimbabwe)
  while ((r = a.exec(text))) add(r.index, r[3], r[2], r[1])
  const b = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g // 2026-12-14
  while ((r = b.exec(text))) add(r.index, r[1], r[2], r[3])
  const c = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/g // 14 December 2026
  while ((r = c.exec(text))) { const m = MONTHS.indexOf(r[2].slice(0, 3).toLowerCase()); if (m >= 0) add(r.index, r[3], m + 1, r[1]) }
  const e = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g // December 14, 2026
  while ((r = e.exec(text))) { const m = MONTHS.indexOf(r[1].slice(0, 3).toLowerCase()); if (m >= 0) add(r.index, r[3], m + 1, r[2]) }
  return out
}

const fmtD = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Turn the text into findings: s = ok | warn | bad | info, t = title, sub = detail.
export function analyse(text, conf, ctx) {
  const T = String(text || ''), up = T.toUpperCase(), f = []
  if (T.replace(/\s/g, '').length < 40 || conf < 45) {
    f.push({ s: 'warn', t: 'Hard to read', sub: 'Take a clearer photo in good light, flat and not cut off.' })
  }
  // Holder name
  const parts = String((ctx && ctx.name) || '').toUpperCase().split(/\s+/).filter((x) => x.length >= 3)
  if (parts.length) {
    const hit = parts.filter((x) => up.includes(x))
    if (hit.length === parts.length) f.push({ s: 'ok', t: 'Holder: ' + ctx.name, sub: 'Matches your profile name' })
    else if (hit.length) f.push({ s: 'warn', t: 'Only part of your name was found', sub: 'Found: ' + hit.map((x) => x.charAt(0) + x.slice(1).toLowerCase()).join(' ') })
    else f.push({ s: 'bad', t: 'Your name was not found', sub: 'The document should be in the name on your profile.' })
  }
  // Document number
  const num = /(?:\bno\b\.?|number|\breg(?:istration)?\b|permit|certificate|\bref(?:erence)?\b|claim)\s*[:#.]?\s*(?:no\.?\s*)?([A-Z]{0,4}\s?\d[\dA-Z\/\-]{2,})/i.exec(T)
  if (num) f.push({ s: 'ok', t: 'Number: ' + num[1].trim() })
  else f.push({ s: 'warn', t: 'No document number found', sub: 'Make sure the number is in the photo.' })
  // Mineral and place
  const mins = MINERALS.filter((m) => new RegExp('\\b' + m + '\\b', 'i').test(T))
  const place = PLACES.find((p) => new RegExp('\\b' + p + '\\b', 'i').test(T))
  if (mins.length || place) {
    const m = mins.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(', ')
    f.push({ s: 'ok', t: [m && 'Mineral: ' + m, place && (m ? place + ' District' : 'District: ' + place)].filter(Boolean).join(' · ') })
  }
  // Expiry
  const ds = dates(T)
  const kw = /expir|valid\s+(?:until|till|to)|expiry|renew(?:al)?\s+date/ig
  let exp = null, r
  while ((r = kw.exec(T))) { const near = ds.find((d) => d.i > r.index && d.i - r.index < 80); if (near) { exp = near.at; break } }
  if (exp) {
    const days = Math.round((exp - new Date()) / 864e5)
    if (days < 0) f.push({ s: 'bad', t: 'Expired ' + fmtD(exp), sub: 'Upload your current document.' })
    else if (days <= 60) f.push({ s: 'warn', t: 'Expires ' + fmtD(exp), sub: 'Expires in ' + days + ' day' + (days === 1 ? '' : 's') + '. Renew soon to keep selling.' })
    else f.push({ s: 'ok', t: 'Valid until ' + fmtD(exp) })
  } else {
    f.push({ s: 'info', t: 'No expiry date found', sub: 'The team will check the dates.' })
  }
  return { kind: 'doc', at: new Date().toISOString(), conf: Math.round(conf || 0), findings: f }
}
