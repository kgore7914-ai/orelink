// Reads an event page's own details: title, summary, picture address, and, when the
// page publishes structured event data (schema.org Event), its dates and venue. SERVER ONLY.
import dns from 'dns/promises'
import net from 'net'

const ent = (s) => String(s || '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
const clean = (s) => ent(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

function meta(html, names) {
  for (const n of names) {
    const re = new RegExp('<meta[^>]+(?:property|name)=["\']' + n.replace(/[:.]/g, '\\$&') + '["\'][^>]*>', 'i')
    const tag = html.match(re)
    if (tag) { const c = tag[0].match(/content=["']([^"']*)["']/i); if (c && c[1].trim()) return clean(c[1]) }
    const re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']' + n.replace(/[:.]/g, '\\$&') + '["\']', 'i')
    const t2 = html.match(re2)
    if (t2 && t2[1].trim()) return clean(t2[1])
  }
  return ''
}

// Every schema.org Event in the page's JSON-LD blocks
function ldEvents(html) {
  const out = []
  const walk = (x) => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(walk); return }
    const t = [].concat(x['@type'] || [])
    if (t.some((y) => /Event$/i.test(String(y)))) out.push(x)
    if (x['@graph']) walk(x['@graph'])
  }
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let m
  while ((m = re.exec(html))) { try { walk(JSON.parse(m[1].trim())) } catch (e) { /* skip broken blocks */ } }
  return out
}

const ymd = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '-' + m[2] + '-' + m[3] : '' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// "8 to 11 February", "26 April to 1 May"
export function dateRange(a, b) {
  if (!a) return ''
  const [, am, ad] = a.split('-').map(Number), A = ad + ' ' + MONTHS[am - 1]
  if (!b || b === a) return A
  const [, bm, bd] = b.split('-').map(Number)
  return am === bm ? ad + ' to ' + bd + ' ' + MONTHS[bm - 1] : A + ' to ' + bd + ' ' + MONTHS[bm - 1]
}

function place(loc) {
  const l = [].concat(loc || [])[0]
  if (!l) return ''
  if (typeof l === 'string') return clean(l)
  const a = l.address
  const town = typeof a === 'string' ? a : a ? [a.addressLocality, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter((x) => typeof x === 'string').join(', ') : ''
  return clean([l.name, town].filter(Boolean).join(', '))
}

export function parsePage(html, pageUrl) {
  const ev = ldEvents(html)[0] || {}
  const abs = (u) => { try { return u ? new URL(u, pageUrl).href : '' } catch (e) { return '' } }
  const title = clean(ev.name) || meta(html, ['og:title', 'twitter:title']) || clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1])
  let summary = clean(ev.description) || meta(html, ['og:description', 'description', 'twitter:description'])
  if (summary.length > 240) summary = summary.slice(0, 240).replace(/\s+\S*$/, '') + '…'
  const start = ymd(ev.startDate), end = ymd(ev.endDate)
  const img = [].concat(ev.image || [])[0]
  return {
    title: title.slice(0, 160), summary, start, end, when: dateRange(start, end), place: place(ev.location),
    url: abs(meta(html, ['og:url'])) || pageUrl,
    image: abs(typeof img === 'string' ? img : img && img.url) || abs(meta(html, ['og:image', 'twitter:image'])),
    structured: !!ev.name,
  }
}

// Only public websites: no local, private or internal addresses.
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  const s = ip.toLowerCase()
  return s === '::1' || s === '::' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe80') || s.startsWith('::ffff:') && privateIp(s.slice(7))
}
async function safeUrl(u) {
  let url
  try { url = new URL(u) } catch (e) { throw new Error('That is not a web address.') }
  if (!/^https?:$/.test(url.protocol)) throw new Error('The link must start with http:// or https://')
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(url.hostname)) throw new Error('That address is not a public website.')
  const ips = net.isIP(url.hostname) ? [{ address: url.hostname }] : await dns.lookup(url.hostname, { all: true }).catch(() => [])
  if (!ips.length) throw new Error('That website could not be found.')
  if (ips.some((x) => privateIp(x.address))) throw new Error('That address is not a public website.')
  return url
}

// Fetch a page (max 2 MB, 10 seconds, up to 4 redirects, each checked).
export async function readPage(u) {
  let url = await safeUrl(u)
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(url.href, {
      redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'user-agent': 'OreLink event reader (+https://orelink.co.zw)', accept: 'text/html,application/xhtml+xml' },
    })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = await safeUrl(new URL(r.headers.get('location'), url).href); continue }
    if (!r.ok) throw new Error('The website answered ' + r.status + '.')
    if (!/html/i.test(r.headers.get('content-type') || 'text/html')) throw new Error('That link is not a web page.')
    const reader = r.body.getReader(); const parts = []; let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length; parts.push(value)
      if (size > 2e6) { reader.cancel(); break }
    }
    return parsePage(Buffer.concat(parts.map((p) => Buffer.from(p))).toString('utf8'), url.href)
  }
  throw new Error('Too many redirects.')
}
