// Shared by the WhatsApp share picture (app/api/og), the short links (app/r, app/n)
// and Admin > Content > "Publish to WhatsApp". Plain functions: safe on server and browser.
// Never puts names or phone numbers in a post: OreLink runs every deal.

export const shareCode = (id) => String(id || '').replace(/-/g, '').slice(0, 8)
export const sharePath = (col, id) => (col === 'feed' ? '/n/' : '/r/') + shareCode(id)

const up = (s) => String(s || '').toUpperCase()
const single = (s) => String(s || '').replace(/(ers|s)$/i, (m) => (m.toLowerCase() === 'ers' ? 'er' : ''))
function money(p) {
  const m = String(p || '').match(/(?:USD|\$)\s?([\d,]+(?:\.\d+)?)\s*(?:\/|per)?\s*([^\d]*)$/i)
  if (!m) return String(p || '')
  const n = m[1].replace(/,/g, '').split('.')
  return '$' + n[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (n[1] ? '.' + n[1] : '') + (m[2].trim() ? '/' + m[2].trim() : '')
}

// Everything the picture and the post need, from one listing, request or news story.
// x = a row with `col` ('listings' | 'equipment' | 'services' | 'feed') and `verified` (seller/buyer fully verified)
export function shareInfo(x) {
  const col = x.col
  if (col === 'feed') {
    const label = up(x.label || x.kicker || 'MINING')
    return {
      kind: 'news', word: label.split(/[\s,/]+/)[0] || 'MINING', rest: 'NEWS', sub: x.title,
      line: [x.kicker && x.kicker !== x.label ? x.kicker : null, 'OreLink News'].filter(Boolean).join(' · '),
      pill: 'Read on OreLink', pillTone: 'gold', title: x.title, desc: x.summary || '',
      tag: '📰 *ORELINK NEWS | ' + label + '*', bullets: [], cta: 'Read the full story',
    }
  }
  const qty = x.qty != null && x.qty !== '' ? x.qty + ' ' + (x.unit || '') : ''
  const v = !!x.verified
  if (col === 'listings') {
    const want = x.kind === 'demand'
    const min = x.mineral || (x.fuel ? 'Fuel' : 'Minerals')
    const title = x.title || min + (want ? ' wanted' : ' for sale')
    const bullets = [
      'Location: ' + (x.district ? x.district + ', Zimbabwe' : 'Zimbabwe'),
      qty && 'Quantity: ' + qty.trim(),
      x.grade && (want ? 'Grade wanted: ' : 'Grade: ') + x.grade,
      !want && x.price && 'Price: ' + money(x.price),
      want ? 'Buyer: ' + (v ? 'verified by OreLink (ID and business documents checked)' : 'not yet verified by OreLink')
        : 'Seller: ' + (v ? 'verified by OreLink (ID and business documents checked)' : 'not yet verified by OreLink'),
      want ? 'Sellers to provide: assay certificate and proof of origin' : (x.assay && x.assay !== 'no' ? 'Assay: available' : null),
    ].filter(Boolean)
    return {
      kind: want ? 'request' : 'sale', word: up(min), rest: want ? 'NEEDED' : 'FOR SALE',
      sub: want ? 'Buyer request on OreLink' : 'Seller listing on OreLink',
      line: [qty.trim(), x.grade, x.district].filter(Boolean).join(' · '),
      pill: v ? (want ? '✓ Verified buyer' : '✓ Verified seller') : (want ? 'Buyer request' : 'New listing'), pillTone: v ? 'green' : 'gold',
      title: (want ? up(min).charAt(0) + min.slice(1).toLowerCase() + ' needed' : title) + (qty ? ' – ' + qty.trim() : ''),
      desc: want ? 'A buyer on OreLink is looking for ' + min.toLowerCase() + '. View the full request and respond on the platform.'
        : min + ' for sale on OreLink. View the listing and make an offer on the platform.',
      tag: (want ? '🟡 *ORELINK | BUYER REQUEST*' : '🟡 *ORELINK | FOR SALE*'), bullets, cta: want ? 'View the request' : 'View the listing',
    }
  }
  if (col === 'equipment') {
    const what = x.mine ? 'MINE' : up(single(x.cat || 'Equipment'))
    return {
      kind: 'sale', word: what, rest: 'FOR SALE', sub: x.title || 'Equipment on OreLink',
      line: [x.cond, x.district].filter(Boolean).join(' · '),
      pill: v ? '✓ Verified seller' : 'New listing', pillTone: v ? 'green' : 'gold',
      title: x.title || (x.mine ? 'Mine for sale' : (x.cat || 'Equipment') + ' for sale'),
      desc: (x.mine ? 'A mine' : 'Mining equipment') + ' for sale on OreLink. View the listing and make an offer on the platform.',
      tag: '🟡 *ORELINK | ' + (x.mine ? 'MINE FOR SALE' : 'EQUIPMENT') + '*',
      bullets: ['Location: ' + (x.district ? x.district + ', Zimbabwe' : 'Zimbabwe'), x.cond && 'Condition: ' + x.cond, x.price && 'Price: ' + money(x.price),
        'Seller: ' + (v ? 'verified by OreLink' : 'not yet verified by OreLink')].filter(Boolean),
      cta: 'View the listing',
    }
  }
  const svc = x.sub || x.cat || 'Mining services'
  return {
    kind: 'service', word: up(single(String(svc).split(/[\s&,]+/)[0])), rest: 'SERVICES', sub: x.title || svc,
    line: [x.cat, x.district].filter(Boolean).join(' · '),
    pill: v ? '✓ Verified provider' : 'Service on OreLink', pillTone: v ? 'green' : 'gold',
    title: x.title || svc, desc: svc + ' on OreLink. View the details and get in touch on the platform.',
    tag: '🟡 *ORELINK | SERVICES*',
    bullets: ['Service: ' + svc, 'Location: ' + (x.district ? x.district + ', Zimbabwe' : 'Zimbabwe'), x.price && 'Rate: ' + money(x.price),
      'Provider: ' + (v ? 'verified by OreLink' : 'not yet verified by OreLink')].filter(Boolean),
    cta: 'View the service',
  }
}

// The WhatsApp post, using WhatsApp's own formatting (*bold*, _italic_). url = the short link.
export function shareText(x, url) {
  const s = shareInfo(x)
  const out = [s.tag, '*' + s.title + '*']
  if (s.kind === 'news') {
    if (s.desc) out.push(s.desc)
    out.push('', '👉 ' + s.cta + ': ' + url)
  } else {
    s.bullets.forEach((b) => out.push('• ' + b))
    out.push('', '_OreLink runs every deal. Respond on the platform so your enquiry is tracked._', '👉 ' + s.cta + ': ' + url)
  }
  return out.join('\n')
}

// Photo for the share picture (public/share, 760 x 630 JPEG: the picture maker can't read WebP).
export function sharePhoto(x) {
  const t = [x.mineral, x.cat, x.sub, x.title, x.label, x.kicker].join(' ')
  if (/gold/i.test(t)) return '/share/gold.jpg'
  if (/chrom/i.test(t)) return '/share/chrome.jpg'
  if (/lithium|petalite|spodumene/i.test(t)) return '/share/lithium.jpg'
  if (/copper|cathode/i.test(t)) return '/share/copper.jpg'
  if (/excavat|loader/i.test(t)) return '/share/excavator.jpg'
  if (/truck|vehicle/i.test(t)) return '/share/truck.jpg'
  if (/haul|transport|logistic/i.test(t)) return '/share/logistics.jpg'
  if (/drill/i.test(t)) return '/share/drill.jpg'
  if (/blast|contract/i.test(t)) return '/share/contractor.jpg'
  if (/crush|plant|mill/i.test(t)) return '/share/crusher.jpg'
  if (x.col === 'services' || /survey|geolog|consult/i.test(t)) return '/share/survey.jpg'
  if (x.col === 'equipment') return '/share/excavator.jpg'
  return '/share/gold.jpg'
}
