'use client'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '../../lib/nav.js'
import { useFeed, nwData, evData } from '../../lib/feed.js'
import { usePrices, metalColor, money } from '../../lib/prices.js'
import { HERO, TRUST, MARKETS, DEAL, PBAN, MAP, HOW, HELP, BAND, FOOT } from '../../lib/landingHtml.js'

// Public landing page. Signed-out visitors see this at "/".
// Built from the approved design "OreLink – Landing page (updated)".
// The menu, the live ticker and the "Everything mining" cards are React
// (real prices, news and events); the rest is the design's own markup.

const UP = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
const DN = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8M15 17h6v-6" /></svg>
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const day = (t) => { const d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()].charAt(0) + MON[d.getMonth()].slice(1).toLowerCase() + ' ' + d.getFullYear() }
const ago = (ts) => { if (!ts) return ''; const m = Math.round((Date.now() - ts) / 60000); return m < 60 ? (m <= 1 ? 'just now' : m + ' min ago') : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago' }
const Html = ({ h }) => <div className="lx-raw" dangerouslySetInnerHTML={{ __html: h }} />

function Chg({ pct }) {
  const up = pct >= 0
  return <em className={'lx-tc ' + (up ? 'lx-u' : 'lx-d')}>{up ? UP : DN}{(up ? '+' : '−') + Math.abs(pct).toFixed(2)}%</em>
}

function Ticker({ intl }) {
  const live = intl.filter((q) => q.live)
  if (!live.length) return null
  const items = (k) => live.map((q) => (
    <span key={k + q.sym} className="lx-tki"><i style={{ background: metalColor(q.sym, q.name) }} /><b>{q.sym}</b><span className="lx-tp">${money(q.price, 2)}</span><Chg pct={q.pct} /></span>
  )).concat(<span key={k + 'mc'} className="lx-tki"><a className="lx-mc" href="https://metalcharts.org" target="_blank" rel="noopener noreferrer">Metal prices by MetalCharts</a></span>)
  return (
    <div className="lx-tape">
      <span className="lx-tl lx-lv" title="Live market prices"><i /><b>LIVE</b></span>
      <div className="lx-tv"><div className="lx-tt">{items('a')}{items('b')}</div></div>
    </div>
  )
}

function Nav({ intl }) {
  const [open, setOpen] = useState(false)
  const link = (h, t) => <a href={h} onClick={() => setOpen(false)}>{t}</a>
  return (
    <div className="lx-nav" role="banner">
      <div className="lx-pill">
        <a href="#top" aria-label="OreLink home"><img src="/logo-dark.png" alt="OreLink" /></a>
        <div className="lx-links" role="navigation">{link('#mk', 'Marketplace')}{link('#trust', 'Trust & safety')}{link('#how', 'How it works')}{link('#help', 'Help')}{link('/about', 'About')}</div>
        <div className="lx-act"><a className="lx-o" href="/signin">Sign in</a><a className="lx-g" href="/welcome">Create a profile</a></div>
        <button type="button" className="lx-burg" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
        </button>
      </div>
      {open && <div className="lx-menu">{link('#mk', 'Marketplace')}{link('#trust', 'Trust & safety')}{link('#how', 'How it works')}{link('#help', 'Help')}{link('/about', 'About')}<a className="lx-g" href="/welcome">Create a profile</a></div>}
      <Ticker intl={intl} />
    </div>
  )
}

function Features({ pr, feed }) {
  const pick = (re) => pr.intl.find((q) => re.test(q.sym + ' ' + q.name))
  const rows = [pick(/XAU|gold/i), pick(/XAG|silver/i), pick(/\bHG\b|copper/i)].filter(Boolean)
  const zig = pr.local.find((q) => q.sym === 'USDZIG')
  const news = nwData(feed)
  const realNews = news[0] && !news[0].smp ? news.slice(0, 2).map((n) => ({ tag: 'NEWS', t: n.t, d: day(n.ts) })) : [
    { tag: 'ECONOMY', t: 'RBZ cuts its policy rate to 25%', d: '29 Nov 2026' },
    { tag: 'GOLD', t: 'Fidelity buying price: $108.45 a gram', d: '27 Nov 2026' },
  ]
  const ev = evData(feed)[0]
  const event = ev && !ev.smp ? { m: MON[ev.d.getMonth()], d: ev.d.getDate(), t: ev.t, p: ev.place || '' } : { m: 'FEB', d: 8, t: 'Mining Indaba 2027', p: 'Cape Town · 8–11 Feb' }
  return (
    <section className="lx-feat" id="more"><div className="lx-in"><div className="lx-c lx-rv"><div className="lx-eye">More than a marketplace</div><h2>Everything mining, in one place</h2><p className="lx-lead">Live prices, the news that moves them, the next big event and what buyers want today.</p></div>
      <div className="lx-fg">
        <div className="lx-fc lx-big lx-rv"><div className="lx-fv lx-pt">
          <div className="lx-pth">{pr.live ? <span className="lx-lvb"><i />LIVE MARKET</span> : <span className="lx-mu">Reference prices</span>}<span className="lx-mu">{pr.live && pr.liveTs ? 'Updated ' + ago(pr.liveTs) : ''}</span></div>
          {rows.map((q) => <div key={q.sym} className="lx-ptr"><i style={{ background: metalColor(q.sym, q.name) }} /><b>{q.name}</b><span>${money(q.price, q.price < 1000 ? 2 : 0)} <em>{/ounce|oz/i.test(q.unit) ? '/oz' : '/t'}</em></span><Chg pct={q.pct} /></div>)}
          {zig && <div className="lx-ptr"><i style={{ background: '#2fd37a' }} /><b>US$ to ZiG</b><span>{money(zig.price, 2)}</span><em className="lx-mu">{zig.fx ? 'Market' : 'RBZ'}</em></div>}
        </div><h3>Live prices</h3><p>Metal prices from MetalCharts every 4 hours, plus the Fidelity gold buying price and the ZiG and Rand rates.</p></div>
        <div className="lx-fc lx-rv"><div className="lx-fv lx-nws">{realNews.map((n) => <div key={n.t} className="lx-nwi"><span className="lx-nt">{n.tag}</span><b>{n.t}</b><span className="lx-mu">{n.d}</span></div>)}</div><h3>Mining news</h3><p>Policy changes, new rules and market moves, in plain words.</p></div>
        <div className="lx-fc lx-rv"><div className="lx-fv lx-ev"><div className="lx-dt"><b>{event.m}</b><span>{event.d}</span></div><div><b>{event.t}</b><span className="lx-mu">{event.p}</span></div></div><h3>Events</h3><p>Expos, auctions and training, all in one calendar.</p></div>
        <div className="lx-fc lx-big lx-rv"><div className="lx-fv lx-rq"><div className="lx-rqi"><b>WANTED</b><span>Lithium ore · 100 t</span><em>4 offers</em></div><div className="lx-rqi"><b>WANTED</b><span>Diesel generator 60 kVA</span><em>2 offers</em></div><div className="lx-exn">Example requests</div></div><h3>Buyer requests</h3><p>Buyers post what they need, and verified sellers answer with offers.</p></div>
      </div></div></section>
  )
}

export function LpBar({ minimal }) {
  const nav = useNavigate()
  const go = (id) => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth' }) }
  return (
    <div className="lp-bar">
      <div className="lp-in lp-bar-in">
        <button className="lp-logo" onClick={() => (minimal ? nav('/') : window.scrollTo({ top: 0, behavior: 'smooth' }))} aria-label="OreLink home">
          <img src="/logo-dark.png" alt="OreLink" />
        </button>
        {!minimal && (
          <div className="lp-links">
            <button onClick={() => go('markets')}>Markets</button>
            <button onClick={() => go('how')}>How it works</button>
            <button onClick={() => go('trust')}>Trust</button>
            <button onClick={() => go('faq')}>FAQ</button>
          </div>
        )}
        <div className="lp-act">
          <button className="lp-si" onClick={() => nav('/signin')}>Sign in</button>
          <button className="lp-cta s" onClick={() => nav('/welcome')}>{minimal ? 'Join' : 'Create a profile'}</button>
        </div>
      </div>
    </div>
  )
}

// Wraps About, Help and Terms when someone who is not signed in opens them.
export function PublicPage({ children }) {
  useEffect(() => { document.body.classList.add('lpb'); return () => document.body.classList.remove('lpb') }, [])
  return (
    <div className="lp">
      <LpBar minimal />
      <div className="lp-in lp-pub">{children}</div>
      <Foot />
    </div>
  )
}

function Foot() {
  const nav = useNavigate()
  return (
    <footer className="lp-foot">
      <div className="lp-in lp-foot-in">
        <div>
          <img src="/logo-dark.png" alt="OreLink" className="lp-foot-logo" />
          <p className="sub">Connecting Africa{'’'}s mining industry. Built in Zimbabwe.</p>
        </div>
        <div className="lp-foot-l">
          <button onClick={() => nav('/about')}>About</button>
          <button onClick={() => nav('/help')}>Help</button>
          <button onClick={() => nav('/terms')}>Terms of use</button>
          <button onClick={() => nav('/privacy')}>Privacy policy</button>
          <button onClick={() => nav('/disclaimer')}>Disclaimer</button>
          <button onClick={() => nav('/signin')}>Sign in</button>
        </div>
      </div>
      <div className="lp-in lp-copy">
        <span>{'©'} {new Date().getFullYear()} OreLink</span>
        <span>OreLink verifies members and runs agreed deals, but isn{'’'}t the buyer or the seller. Trade only what you{'’'}re licensed to trade.</span>
      </div>
    </footer>
  )
}

export default function Landing() {
  const nav = useNavigate()
  const box = useRef(null)
  const { feed } = useFeed()
  const pr = usePrices()

  useEffect(() => { document.body.classList.add('lpb'); return () => document.body.classList.remove('lpb') }, [])

  // Links inside the page: app pages open without a reload, # links scroll.
  useEffect(() => {
    const el = box.current
    if (!el) return
    function onClick(e) {
      const a = e.target.closest && e.target.closest('a[href]')
      if (!a || !el.contains(a)) return
      const h = a.getAttribute('href')
      if (h === '#top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
      if (h.startsWith('#')) { e.preventDefault(); const t = el.querySelector(h); if (t) t.scrollIntoView({ behavior: 'smooth' }); return }
      if (h.startsWith('/')) { e.preventDefault(); nav(h) }
    }
    el.addEventListener('click', onClick)
    return () => el.removeEventListener('click', onClick)
  }, [nav])

  // Header height (menu + ticker) so the top banner starts below it.
  useEffect(() => {
    const el = box.current, hd = el && el.querySelector('.lx-nav')
    if (!hd) return
    const set = () => el.style.setProperty('--hh', hd.offsetHeight + 'px')
    set()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null
    if (ro) ro.observe(hd)
    window.addEventListener('resize', set)
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', set) }
  }, [])

  // Fade-ins, the six markets scroll story and the map animation.
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') { if (el) el.querySelectorAll('.lx-rv').forEach((x) => x.classList.add('lx-vis')); return }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) e.target.classList.add('lx-vis') }), { threshold: 0.15 })
    el.querySelectorAll('.lx-rv').forEach((x) => io.observe(x))
    const lays = [...el.querySelectorAll('.lx-lay')], blks = [...el.querySelectorAll('.lx-blk')]
    const io2 = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return
      const i = +e.target.dataset.i
      blks.forEach((b) => b.classList.toggle('lx-on', b === e.target))
      lays.forEach((l) => l.classList.toggle('lx-on', +l.dataset.i === i))
    }), { rootMargin: '-45% 0px -45% 0px' })
    blks.forEach((b) => io2.observe(b))
    const m = el.querySelector('#map')
    const io3 = m ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const h = m.innerHTML; m.innerHTML = ''; m.innerHTML = h; io3.disconnect() } }), { threshold: 0.3 }) : null
    if (io3) io3.observe(m)
    return () => { io.disconnect(); io2.disconnect(); if (io3) io3.disconnect() }
  }, [])

  return (
    <div className="lpx" id="top" ref={box}>
      <Nav intl={pr.intl} />
      <Html h={HERO} />
      <Html h={TRUST} />
      <Html h={MARKETS} />
      <Html h={DEAL} />
      <Features pr={pr} feed={feed} />
      <Html h={PBAN} />
      <Html h={MAP} />
      <Html h={HOW} />
      <Html h={HELP} />
      <Html h={BAND} />
      <Html h={FOOT} />
    </div>
  )
}
