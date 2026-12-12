'use client'
import { useEffect, useState } from 'react'

// OreLink loading states (approved design "OreLink – Loading states").
// - OLMark: the OL logo. A gold trail runs round the O while the L fills with gold.
// - AppLoader: the big logo, shown full screen when the app first opens.
// - SectionLoader: the small logo inside a page (map, deal room).
// - Spin: the O ring for buttons ("Paying…"), via <Busy>.
// - Sk*: grey placeholders in each page's own layout, with a soft gold shimmer.
// Everything waits ~300 ms before showing, so fast pages don't flicker, and after
// 8 s adds "Still loading. Check your connection." with a Try again button.

let uid = 0
export function OLMark({ w = 132 }) {
  const [id] = useState(() => 'olc' + (++uid))
  return (
    <svg className="ol-mark" width={w} height={Math.round(w * 80 / 132)} viewBox="0 0 132 80" role="img" aria-label="Loading OreLink">
      <defs><clipPath id={id}><path d="M84 12h14v42h28v14H84z" /></clipPath></defs>
      <rect className="ol-o" x="8" y="17" width="64" height="46" rx="23" />
      <rect className="ol-trail" x="8" y="17" width="64" height="46" rx="23" pathLength="222" />
      <path className="ol-lbg" d="M84 12h14v42h28v14H84z" />
      <g clipPath={'url(#' + id + ')'}><rect className="ol-fill" x="80" y="12" width="50" height="58" /></g>
    </svg>
  )
}

function Dots() { return <span className="ol-dots" aria-hidden="true"><i /><i /><i /></span> }

// Shows nothing for `delay` ms, then its children; after 8 s also the slow-connection line.
function useDelay(delay) {
  const [on, setOn] = useState(delay <= 0)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const a = delay > 0 ? setTimeout(() => setOn(true), delay) : null
    const b = setTimeout(() => setSlow(true), 8000)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [delay])
  return [on, slow]
}

function Slow() {
  return (
    <div className="ol-slow" role="status">
      Still loading. Check your connection.
      <button className="btn s g" onClick={() => window.location.reload()}>Try again</button>
    </div>
  )
}

export function AppLoader({ text = 'Loading' }) {
  const [on, slow] = useDelay(200)
  return (
    <div className="ol-splash" aria-busy="true">
      {on && <>
        <OLMark w={132} />
        <div className="ol-cap">{text}<Dots /></div>
        {slow && <Slow />}
        <div className="ol-wm">ORELINK · ZIMBABWE{'’'}S MINING MARKET</div>
      </>}
    </div>
  )
}

export function SectionLoader({ text = 'Loading', delay = 300 }) {
  const [on, slow] = useDelay(delay)
  return (
    <div className="ol-sect" aria-busy="true">
      {on && <><OLMark w={72} /><div className="ol-cap">{text}<Dots /></div>{slow && <Slow />}</>}
    </div>
  )
}

export function Spin() {
  return (
    <svg className="ol-spin" viewBox="0 0 22 16" aria-hidden="true">
      <rect className="o" x="1.5" y="1.5" width="19" height="13" rx="6.5" />
      <rect className="t" x="1.5" y="1.5" width="19" height="13" rx="6.5" pathLength="70" />
    </svg>
  )
}

// Button label: the spinner plus the busy words while busy, otherwise the normal label.
export function Busy({ on, text, children }) {
  return on ? <span className="ol-busy"><Spin />{text}</span> : children
}

/* ---------------- Page placeholders ---------------- */
const B = ({ c, s }) => <div className={'sk' + (c ? ' ' + c : '')} style={s} />
const L = ({ w = 70, h, s }) => <B c="sk-l" s={{ width: w + '%', height: h, ...s }} />
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i))

function Skel({ children, label = 'Loading', delay = 300 }) {
  const [on, slow] = useDelay(delay)
  return (
    <div className="sk-wrap" aria-busy="true" aria-label={label}>
      {on && <>{children}{slow && <Slow />}</>}
    </div>
  )
}

export const SkTiles = ({ n = 6 }) => (
  <div className="sk-tiles">{rep(n, (i) => <div key={i} className="sk-tile"><B c="sk-img" /><div className="sk-tb"><L w={80} /><L w={50} h={8} /></div></div>)}</div>
)

const Row = () => <div className="sk-card sk-flex"><B c="sk-av" /><div style={{ flex: 1 }}><L w={60} /><L w={90} h={8} /></div></div>

export const SkRows = ({ n = 6 }) => <Skel>{rep(n, (i) => <Row key={i} />)}</Skel>

export function SkHome() {
  return <Skel>
    <B s={{ height: 110, borderRadius: 14, marginBottom: 10 }} />
    <div className="sk-g3">{rep(3, (i) => <div key={i} className="sk-card sk-c"><B s={{ height: 30, width: 30, margin: '0 auto 6px' }} /><L w={80} h={7} s={{ margin: '0 auto' }} /></div>)}</div>
    <div className="sk-g2">{rep(2, (i) => <div key={i} className="sk-card"><B s={{ height: 70, marginBottom: 6 }} /><L w={90} /><L w={60} h={8} /></div>)}</div>
  </Skel>
}

export function SkMarket() { return <Skel label="Loading listings"><SkTiles n={6} /></Skel> }

export function SkListing() {
  return <Skel>
    <B s={{ height: 220, borderRadius: 12, marginBottom: 12 }} />
    <L w={40} h={18} /><L w={80} /><L w={60} h={8} />
    <div className="sk-card sk-flex" style={{ marginTop: 12 }}><B c="sk-av" /><div style={{ flex: 1 }}><L w={50} /><L w={30} h={8} /></div></div>
    <B s={{ height: 44, borderRadius: 12, marginTop: 6 }} />
  </Skel>
}

export function SkDash() {
  return <Skel>
    <div className="sk-g2">{rep(4, (i) => <div key={i} className="sk-card"><L w={50} h={8} /><L w={70} h={20} /></div>)}</div>
    <div className="sk-card"><L w={40} />{rep(4, (i) => <div key={i} className="sk-flex" style={{ margin: '10px 0' }}><B s={{ width: 16, height: 16, borderRadius: '50%', flex: 'none' }} /><L w={70} s={{ margin: 0 }} /></div>)}</div>
  </Skel>
}

export function SkNews() {
  return <Skel label="Loading news">
    <B s={{ height: 150, borderRadius: 12, marginBottom: 10 }} />
    {rep(4, (i) => <div key={i} className="sk-card sk-flex"><B s={{ width: 72, height: 54, flex: 'none' }} /><div style={{ flex: 1 }}><L w={90} /><L w={50} h={8} /></div></div>)}
  </Skel>
}

export function SkPrices() {
  return <Skel>
    <div className="sk-g2">{rep(2, (i) => <div key={i} className="sk-card"><B s={{ height: 50, marginBottom: 6 }} /><L w={60} /><L w={40} h={14} /></div>)}</div>
    {rep(6, (i) => <div key={i} className="sk-trow"><L w={30} s={{ margin: 0 }} /><B c="sk-l" s={{ width: 60, margin: 0 }} /></div>)}
  </Skel>
}

export function SkProfile() {
  return <Skel>
    <div style={{ textAlign: 'center', margin: '8px 0 16px' }}><B s={{ width: 76, height: 76, borderRadius: '50%', margin: '0 auto 10px' }} /><L w={40} h={14} s={{ margin: '0 auto 6px' }} /><L w={25} h={8} s={{ margin: '0 auto' }} /></div>
    {rep(4, (i) => <div key={i} className="sk-card sk-flex"><B s={{ width: 22, height: 22, flex: 'none' }} /><L w={60} s={{ margin: 0 }} /></div>)}
  </Skel>
}

export function SkTable({ n = 8 }) {
  return <Skel>{rep(n, (i) => <div key={i} className="sk-trow"><L w={20} s={{ margin: 0 }} /><L w={45} s={{ margin: 0 }} /><B c="sk-l" s={{ width: 70, margin: 0 }} /></div>)}</Skel>
}

// The right placeholder for a page, by its address (used while the app is checking who you are).
export function SkFor({ path = '/' }) {
  if (path === '/') return <SkHome />
  if (path.startsWith('/market') || path.startsWith('/equipment') || path.startsWith('/services')) return <SkMarket />
  if (path.startsWith('/listing') || path.startsWith('/l/')) return <SkListing />
  if (path.startsWith('/chats') || path.startsWith('/notifications')) return <SkRows />
  if (path.startsWith('/dash') || path.startsWith('/deal')) return <SkDash />
  if (path.startsWith('/news') || path.startsWith('/events')) return <SkNews />
  if (path.startsWith('/prices')) return <SkPrices />
  if (path.startsWith('/me') || path.startsWith('/seller') || path.startsWith('/settings')) return <SkProfile />
  if (path.startsWith('/admin')) return <SkTable />
  return <SkRows n={5} />
}
