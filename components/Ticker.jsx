'use client'
import { useNavigate } from '../lib/nav.js'
import { useFeed, prData, evData } from '../lib/feed.js'
import { pm } from '../lib/util.js'
import { metalColor } from '../lib/prices.js'

const TrUp = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
const TrDn = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8M15 17h6v-6" /></svg>

// Scrolling price tape under the header (prototype "tape2").
// New-listing items are added when the marketplace is built.
export default function Ticker() {
  const nav = useNavigate()
  const { feed, quotes } = useFeed()
  const pr = prData(quotes, true)
  const make = (pre) => {
  const items = pr.map((x, i) => {
    const up = x.pct >= 0
    return (
      <button key={pre + 'p' + i} className="tki" onClick={() => nav(x.sym ? '/feed?m=' + encodeURIComponent(x.sym) : '/feed')}>
        {x.live && <i className="tk-dot" style={{ background: metalColor(x.sym, x.n) }} />}
        <b>{x.live ? x.sym : String(x.n).toUpperCase()}</b><span>{(x.live ? '$' : '') + pm(x.p)}</span>
        <i className={'tk-chg ' + (up ? 'up' : 'dn')}>{up ? <TrUp /> : <TrDn />}{(up ? '+' : '−') + Math.abs(x.pct).toFixed(2)}%</i>
        {!x.live && <em>{x.u}</em>}
      </button>
    )
  })
  if (pr.some((x) => x.live)) items.push(
    <a key={pre + 'src'} className="tki" href="https://metalcharts.org" target="_blank" rel="noopener noreferrer">
      <em>Metal prices by MetalCharts</em>
    </a>
  )
  const ev = evData(feed)[0]
  if (ev) items.push(
    <button key={pre + 'ev'} className="tki" onClick={() => nav('/events')}>
      <b className="nw">EVENT</b><span>{ev.t}</span>
      <em>{(ev.place || '') + ' · ' + ev.d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</em>
    </button>
  )
  return items
  }
  const live = pr.some((x) => x.live), sample = pr.some((x) => x.smp)
  const items = make('a'), dup = make('b')
  return (
    <div className="tape2">
      {live ? <span className="tkl tk-live" title="Live market prices"><i /><b>LIVE</b></span>
        : <span className="tkl">{sample ? 'SAMPLE' : 'PRICES'}</span>}
      <div className="tkv"><div className="tkt" style={{ '--tkd': Math.max(40, items.length * 6) + 's' }}>{items}{dup}</div></div>
    </div>
  )
}
