'use client'
import Seal from '../Seal.jsx'
import { useNavigate } from '../../lib/nav.js'
import { alias } from '../../lib/deal.js'
import { imgOf, titleOf, priceParts, caution, ratingText } from '../../lib/market.js'

// Listing card in the marketplace grid (prototype mtile).
export default function Tile({ it, col, owner, verified, ratings }) {
  const nav = useNavigate()
  const l = col === 'listings', dem = l && it.kind === 'demand'
  const tg = l ? (it.fuel ? it.mineral || 'Fuel' : it.mineral) : col === 'equipment' ? (it.mine ? 'Mine for sale' : it.cat || 'Equipment') : it.sub || it.cat || 'Service'
  let rl, rv
  if (l) { rl = it.fuel ? (dem ? 'Required spec' : 'Specification') : (dem ? 'Required grade' : 'Indicative grade'); rv = it.grade || 'Not given' }
  else if (col === 'equipment') { rl = it.mine ? 'Registration' : 'Condition'; rv = it.mine ? ((it.notes || '').match(/Registration: ([^.]*)/) || [])[1] || '' : it.cond || '' }
  else { rl = 'Category'; rv = it.cat || '' }
  const pp = it.price ? priceParts(it.price) : null
  const av = l ? (dem ? 'Needed' : 'Available') + ' · ' + (it.qty == null ? '' : it.qty) + ' ' + (it.unit || '') : ''
  const go = () => nav('/listing?ref=' + col + ':' + it.id)
  // Phone tile (Facebook Marketplace size): one badge, price, title, district + quantity.
  const warn = caution(it, col, verified)
  const pbad = dem ? 'w' : verified ? 'v' : ''
  const extra = l ? (it.qty == null ? '' : it.qty + ' ' + (it.unit || '')) : col === 'equipment' ? (it.mine ? '' : it.cond || '') : it.cat || ''
  const c3 = [it.district, extra.trim()].filter(Boolean).join(' · ')
  return (
    <div className="mt" onClick={go} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go()}>
      <div className="mi">
        <img src={imgOf(it, col)} alt="" />
        {verified && <span className="mv"><Seal z={14} />Verified</span>}
        <span className="mk">{tg}</span>
        <span className={'mbg' + (pbad ? ' ' + pbad : '')}>{pbad === 'v' ? <><Seal z={11} />Verified</> : pbad === 'w' ? 'Wanted' : tg}</span>
      </div>
      <div className="mc">
        <div className="mc1">{pp ? <>{pp[0]}{pp[1] && <span>/{pp[1]}</span>}</> : 'Price on request'}</div>
        <div className="mc2">{titleOf(it, col)}</div>
        {warn ? <div className="mc3 x">{'⚠'} Check carefully</div> : <div className="mc3">{c3}</div>}
      </div>
      <div className="mb">
        <b className="m1">{titleOf(it, col)}</b>
        <div className="mloc">{'📍'} {it.district}, Zimbabwe</div>
        <div className="mseller">{alias(it.user_id, dem ? 'buyer' : 'seller')} {'·'} {ratingText(ratings)}</div>
        {caution(it, col, verified) && <div className="ms" style={{ color: '#e5534b', fontWeight: 700 }}>{'⚠'} Check carefully</div>}
        {rv && <div className="mrow"><span>{rl}</span><b>{rv}</b></div>}
        {pp
          ? <div className="mpr"><span className="mpp">{pp[0]}</span>{pp[1] && <span className="mpu"> / {pp[1]}</span>}</div>
          : <div className="mpr"><span className="mpp" style={{ fontSize: 15 }}>Price on request</span></div>}
        {av && <div className="mav">{av}</div>}
      </div>
      <button className="mplus" aria-label="View listing" onClick={(e) => { e.stopPropagation(); go() }}>+</button>
    </div>
  )
}
