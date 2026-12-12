'use client'
import { useNavigate } from '../../lib/nav.js'
import { MT } from '../../lib/art.js'

// Home page pieces chosen by the owner (Nov 2026):
//  - quick actions with the icons from mock-up design 2, placed under the big banner
//  - Featured minerals (design 2 layout)
//  - Mining equipment photos and Mining services & suppliers (design 3)

// 3D icons made for these buttons (Gemini, cut out): public/home/qa-*.png
const QA = [['cart', 'Place your listings', '/post'], ['stall', 'Find buyers', '/market?mkt=req'], ['doc', 'Submit requirements', '/post?type=min'], ['news', 'Get news updates', '/news']]

export function QuickActions() {
  const nav = useNavigate()
  return (
    <div className="hqa">
      {QA.map(([k, t, to]) => (
        <button key={k} className="hqa-b" onClick={() => nav(to)}>
          <span className="hqa-i"><img src={'/home/qa-' + k + '.png'} alt="" /></span><b>{t}</b>
        </button>
      ))}
    </div>
  )
}

const art = (n) => (MT.find((m) => m[0] === n) || MT[0])[2]
const FEAT = [['Copper', 'For power and wiring'], ['Lithium', 'For batteries'], ['Chrome', 'For stainless steel']]

export function FeaturedMinerals() {
  const nav = useNavigate()
  const go = (n) => nav('/market?min=' + encodeURIComponent(n))
  return (
    <div className="hfm">
      <button className="hfm-big" onClick={() => go('Gold')} style={{ backgroundImage: 'url(/home/feat-gold.webp)' }}>
        <span className="hfm-tx"><b>Gold</b><span>High-grade gold from verified sellers.</span><em>View listings {'›'}</em></span>
      </button>
      <div className="hfm-list">
        {FEAT.map(([n, d]) => (
          <button key={n} className="hfm-it" onClick={() => go(n)}>
            <img src={'/home/feat-' + n.toLowerCase() + '.webp'} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = art(n) }} /><span><b>{n}</b><em>{d}</em></span><i aria-hidden="true">{'›'}</i>
          </button>
        ))}
      </div>
    </div>
  )
}

const EQ = [['Excavators', 'eq-excavators', '/market?mkt=eq&q=excavator'], ['Dump trucks', 'eq-trucks', '/market?mkt=eq&q=truck'], ['Drilling rigs', 'eq-drills', '/market?eq=Drills'], ['Crushers', 'eq-crushers', '/market?eq=' + encodeURIComponent('Crushers and mills')]]

export function EquipmentRow() {
  const nav = useNavigate()
  return (
    <div className="heq">
      {EQ.map(([t, im, to]) => (
        <button key={t} className="heq-c" onClick={() => nav(to)} style={{ backgroundImage: 'url(/home/' + im + '.webp)' }}><b>{t}</b></button>
      ))}
    </div>
  )
}

// Services as photo cards, like Mining equipment (approved Nov 2026).
// Three services only (Dec 2026): contractors, logistics, professional services.
// [label, one-line description, photo (or null), SVC index in lib/constants.js]
const SV = [
  ['Mining contractors', 'Drilling, blasting and earthworks', 'sv-contractors', 0],
  ['Logistics', 'Haulage, weighing and sampling', 'sv-logistics', 8],
  ['Professional services', 'Geologists and consultants', 'sv-professional', 4],
]

export function ServicesRow() {
  const nav = useNavigate()
  return (
    <div className="hsv">
      {SV.map(([t, d, im, i]) => (
        <button key={t} className={'hsv-c' + (im ? '' : ' nophoto')} onClick={() => nav('/services?cat=' + i)} style={im ? { backgroundImage: 'url(/home/' + im + '.webp)' } : undefined}>
          {!im && <svg className="hsv-ph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>}
          <span className="hsv-tx"><b>{t}</b><em>{d}</em></span>
          <span className="hsv-go" aria-hidden="true">{'›'}</span>
        </button>
      ))}
    </div>
  )
}
