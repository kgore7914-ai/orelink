'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { useFeed, reloadFeed } from '../../lib/feed.js'
import { imgOf } from '../../lib/market.js'
import { usePrices, useHistory, useWatchlist, useAlerts, useDealPrices, sampleSeries, linePaths, money, UNIT_WORD } from '../../lib/prices.js'
import FeedForm, { FeedDelete } from '../feed/FeedForm.jsx'
import QuoteAdmin from '../prices/QuoteAdmin.jsx'

// Prices page, from the approved design "OreLink – Prices".
// /feed shows all prices; /feed?m=XAU shows one mineral.

function since(ts) {
  if (!ts) return ''
  const m = (Date.now() - ts) / 6e4
  if (m < 60) return Math.max(1, Math.round(m)) + ' min ago'
  if (m < 1440) return Math.round(m / 60) + ' h ago'
  const d = Math.round(m / 1440)
  return d === 1 ? 'yesterday' : d + ' days ago'
}
function chgText(p) { return (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p).toFixed(2) + '%' }
function Pill() { return <span className="pr-smp">SAMPLE</span> }

function Bell() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
}

function Star({ on, name, onClick, big }) {
  return (
    <button type="button" className={'pr-star' + (on ? ' on' : '') + (big ? ' big' : '')} aria-pressed={on}
      aria-label={(on ? 'Remove ' : 'Add ') + name + (on ? ' from' : ' to') + ' your watchlist'} onClick={onClick}>
      {on ? '★' : '☆'}{big && <span>{on ? ' Watching' : ' Watch'}</span>}
    </button>
  )
}

function Spark({ vals, up, w, h }) {
  const p = linePaths(vals, w, h)
  if (!p) return <span className="pr-nospark" style={{ width: w }} />
  const c = up ? 'var(--ok)' : 'var(--dn)'
  return (
    <svg width={w} height={h} viewBox={'0 0 ' + w + ' ' + h} aria-hidden="true">
      <path d={p.area} fill={c} opacity=".12" /><path d={p.line} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function seriesFor(q, hist, days) {
  if (q.sample) return sampleSeries(q.sym, days, q.price).map((x) => x.price)
  const h = (hist[q.sym] || []).map((x) => x.price)
  return h.length >= 2 ? h : null
}

// ---------------------------------------------------------------------
// Overview sections
// ---------------------------------------------------------------------
// Admins: open this price in the admin form at the bottom of the page.
function editPrice(sym) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('pr-edit', { detail: sym }))
}

// Local prices (approved design "OreLink – Local prices cards"): equal
// cards, a photo strip, the price, and where the price comes from.
const LOCAL_TINT = { 'ZW-GOLD': '#f0a92b', 'ZW-CHROME': '#7d8794', 'ZW-LITHIUM': '#9cc8ff', USDZIG: '#2fd37a', USDZAR: '#5b8def' }
const LOCAL_SHORT = { 'ZW-GOLD': 'Gold buying price' }
const LOCAL_ABBR = { 'ZW-GOLD': 'Au', 'ZW-CHROME': 'Cr', 'ZW-LITHIUM': 'Li', USDZIG: 'ZiG', USDZAR: 'R' }
const SHORT_UNIT = (u) => String(u || '').replace(/^USD\s*\/\s*gram$/i, 'USD / g').replace(/^USD\s*\/\s*tonne$/i, 'USD / t').replace(/^(ZiG|ZAR) per USD 1$/i, '$1')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayOf = (ts) => { if (!ts) return ''; const d = new Date(ts); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() }

function LocalCard({ q, isAdmin }) {
  const [bad, setBad] = useState(false)
  const tint = LOCAL_TINT[q.sym] || q.color
  const src = q.sample ? 'Sample price' : q.fx ? 'Market rate · auto' : (q.src || 'OreLink team')
  const when = q.fx ? (since(q.ts) || 'today') : dayOf(q.ts)
  const grade = q.fx ? 'Market rate' : q.grade
  return (
    <div className="pr-lc">
      <div className="pr-lc-im" style={{ '--t': tint }}>
        {q.img && !bad ? <img src={q.img} alt="" loading="lazy" onError={() => setBad(true)} /> : <span aria-hidden="true">{LOCAL_ABBR[q.sym] || q.abbr}</span>}
      </div>
      <div className="pr-lc-b">
        <div className="pr-lc-n">{LOCAL_SHORT[q.sym] && q.name === 'Gold, licensed buying price' ? <><span className="pr-lc-nl">{q.name}</span><span className="pr-lc-ns">{LOCAL_SHORT[q.sym]}</span></> : q.name}</div>
        {grade && <div className="pr-lc-g">{grade}</div>}
        <div className="pr-lc-v">{money(q.price)}<small>{SHORT_UNIT(q.unit)}</small></div>
        <div className="pr-lc-f">
          <div className="pr-lc-s"><b>{src}</b>{when}</div>
          {isAdmin && <button type="button" className="pr-lc-e" onClick={() => editPrice(q.sym)} aria-label={'Edit ' + q.name}>Edit</button>}
        </div>
      </div>
    </div>
  )
}

// The Rand card is not shown; gold always comes first.
const HIDE_LOCAL = ['USDZAR']
function Local({ local: all, isAdmin }) {
  const local = all.filter((q) => !HIDE_LOCAL.includes(q.sym)).sort((a, b) => (a.sym === 'ZW-GOLD' ? 0 : 1) - (b.sym === 'ZW-GOLD' ? 0 : 1))
  return <>
    <div className="pr-hrow">
      <h3 className="pr-h">LOCAL PRICES · ZIMBABWE</h3>
      {local.some((q) => q.sample) && <Pill />}
    </div>
    {local.length ? <>
      <div className="pr-local">
        {local.map((q) => <LocalCard key={q.sym} q={q} isAdmin={isAdmin} />)}
      </div>
      <div className="pr-sub pr-attr">Always confirm the price with your buyer or seller.</div>
    </> : <div className="note">The OreLink team posts the licensed gold buying price, chrome and lithium prices and the ZiG and Rand rates here.</div>}
  </>
}

// International prices as a MetalCharts-style table (approved design
// "OreLink – Prices page with live international prices").
const BARS = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l3-6h4l3 6zM11 17l3-6h4l3 6zM7.5 10l3-5h3l3 5z" /></svg>
const TrU = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
const TrD = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8M15 17h6v-6" /></svg>
const UNIT_SHORT = (u) => String(u || '').replace(/^USD\s*\/\s*/i, '/').replace('troy ounce', 'troy oz')

function week(q, hist) {
  const pts = q.sample ? sampleSeries(q.sym, 8, q.price) : (hist[q.sym] || []).slice(-8)
  const vals = pts.map((x) => x.price)
  if (!q.sample && vals.length && vals[vals.length - 1] !== q.price) vals.push(q.price)
  if (vals.length < 2) return { vals: null, pct: null }
  return { vals, pct: ((vals[vals.length - 1] - vals[0]) / vals[0]) * 100 }
}

// Table that swipes sideways on phones, with an always-visible gold bar
// (approved design "OreLink – Swipeable prices table (phone)").
function SwipeTable({ children }) {
  const box = useRef(null)
  const [bar, setBar] = useState(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const up = () => {
      const over = el.scrollWidth - el.clientWidth > 2
      setBar(over ? { w: (el.clientWidth / el.scrollWidth) * 100, l: (el.scrollLeft / el.scrollWidth) * 100, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 } : null)
    }
    up()
    el.addEventListener('scroll', up, { passive: true })
    window.addEventListener('resize', up)
    return () => { el.removeEventListener('scroll', up); window.removeEventListener('resize', up) }
  }, [children])
  return <>
    {bar && <div className="pr-swh" aria-hidden="true">Swipe for more →</div>}
    <div className={'pr-swf' + (bar && !bar.end ? ' more' : '')}>
      <div className="pr-tw" ref={box}>{children}</div>
      {bar && <div className="pr-swb" aria-hidden="true"><i style={{ width: bar.w + '%', left: bar.l + '%' }} /></div>}
    </div>
  </>
}

export function LiveBadge() {
  return <span className="pr-live"><i />LIVE MARKET</span>
}

function IntlPrices({ intl, hist, watch, open, live, liveTs }) {
  const [only, setOnly] = useState(false)
  const w = watch.list
  const rows = intl.slice().sort((a, b) => (w.includes(b.sym) ? 1 : 0) - (w.includes(a.sym) ? 1 : 0))
  const shown = only ? rows.filter((q) => w.includes(q.sym)) : rows
  return <>
    <div className="pr-hrow">
      <h3 className="pr-h pr-h-live">INTERNATIONAL PRICES {live && <LiveBadge />}</h3>
      <div className="pr-seg" role="group" aria-label="Show">
        <button type="button" aria-pressed={!only} className={!only ? 'on' : ''} onClick={() => setOnly(false)}>All<span className="pr-hide-s"> minerals</span></button>
        <button type="button" aria-pressed={only} className={only ? 'on' : ''} onClick={() => setOnly(true)}>{'★ Watchlist (' + w.length + ')'}</button>
      </div>
    </div>
    {live && <div className="pr-sub pr-live-upd">{liveTs ? 'Updated ' + (since(liveTs) || 'just now') + ' · ' : ''}refreshes every 4 hours</div>}
    {shown.length > 0 && (
      <SwipeTable>
        <table className="pr-tb">
          <thead><tr><th className="pr-c-n">#</th><th className="pr-c-nm">NAME</th><th>PRICE</th><th>24H %</th><th className="pr-c-w">7D %</th><th className="pr-c-s">LAST 7 DAYS</th><th className="pr-c-st"><span className="sr-only">Watchlist</span></th></tr></thead>
          <tbody>
            {shown.map((q, i) => {
              const up = q.pct >= 0, wk = week(q, hist)
              const wUp = wk.pct == null ? up : wk.pct >= 0
              return (
                <tr key={q.sym} onClick={() => open(q.sym)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') open(q.sym) }} aria-label={'Open ' + q.name}>
                  <td className="pr-c-n">{i + 1}</td>
                  <td className="pr-c-nm"><div className="pr-nm"><span className="pr-mi" style={{ background: q.color }}>{BARS}</span><div><b>{q.name}</b><span>{q.sym}{q.sample ? ' · sample' : ''}</span></div></div></td>
                  <td className="pr-pr">{money(q.price)} <em>{UNIT_SHORT(q.unit)}</em></td>
                  <td><span className={'pr-pill ' + (up ? 'u' : 'd')}>{up ? TrU : TrD}{(up ? '+' : '−') + Math.abs(q.pct).toFixed(2)}%</span></td>
                  <td className={'pr-c-w pr-wk ' + (wk.pct == null ? '' : wUp ? 'u' : 'd')}>{wk.pct == null ? '–' : (wUp ? '+' : '−') + Math.abs(wk.pct).toFixed(2) + '%'}</td>
                  <td className="pr-c-s">{wk.vals ? <Spark vals={wk.vals} up={wUp} w={130} h={34} /> : <span className="pr-sub">Builds over 7 days</span>}</td>
                  <td className="pr-c-st" onClick={(e) => e.stopPropagation()}><Star on={w.includes(q.sym)} name={q.name} onClick={() => watch.toggle(q.sym)} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </SwipeTable>
    )}
    {live && <div className="pr-sub pr-attr">Metal prices by <a href="https://metalcharts.org" target="_blank" rel="noopener noreferrer">MetalCharts</a>. Copper and nickel shown per tonne. Always confirm the price with your buyer or seller.</div>}
    {only && !w.length && <div className="note">Tap ☆ on a mineral to add it to your watchlist.</div>}
  </>
}

function DealPrices({ dp }) {
  if (!dp.ready) return null
  const row = (d) => {
    const ch = d.prev_avg ? ((d.avg_price - d.prev_avg) / d.prev_avg) * 100 : null
    return { ch, chTxt: ch == null ? 'New' : Math.abs(ch) < 0.05 ? '— same' : chgText(ch).replace(/(\.\d)\d%/, '$1%'), cls: ch == null || Math.abs(ch) < 0.05 ? '' : ch > 0 ? 'up' : 'dn', unit: '/ ' + (UNIT_WORD[d.unit] || d.unit) }
  }
  return <>
    <div className="pr-hrow">
      <h3 className="pr-h">ORELINK DEAL PRICES <span className="pr-only">ONLY ON ORELINK</span></h3>
      {dp.sample && <Pill />}
    </div>
    <div className="pr-sub">What minerals actually sold for in closed OreLink deals · last 30 days · names are never shown</div>
    <div className="pr-tblw">
      <table className="pr-tbl">
        <thead><tr><th>Mineral</th><th>Area</th><th>Grade</th><th className="r">Deals</th><th className="r">Average price</th><th className="r">Range</th><th className="r">vs last month</th></tr></thead>
        <tbody>
          {dp.rows.map((d) => {
            const r = row(d)
            return (
              <tr key={d.mineral + d.district + d.unit}>
                <td><b>{d.mineral}</b></td><td>{d.district}</td><td>{d.grades || '-'}</td><td className="r">{d.deals}</td>
                <td className="r"><b>${money(d.avg_price)}</b> <span className="pr-u">{r.unit}</span></td>
                <td className="r">${money(d.low)} – ${money(d.high)}</td>
                <td className={'r ' + r.cls}><b>{r.chTxt}</b></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
    <div className="pr-cards">
      {dp.rows.map((d) => {
        const r = row(d)
        return (
          <div key={d.mineral + d.district + d.unit} className="pr-dc">
            <div className="pr-dc-t"><b>{d.mineral}</b><span><b>${money(d.avg_price)}</b> <span className="pr-u">{r.unit}</span></span></div>
            <div className="pr-dc-s"><span>{d.district}{d.grades ? ' · ' + d.grades : ''} · {d.deals} deals</span><b className={r.cls}>{r.chTxt}</b></div>
          </div>
        )
      })}
    </div>
    <div className="pr-sub">An area shows once it has at least 2 closed deals for a mineral, so no single deal can be traced.</div>
  </>
}

function Step({ label, value, unit, dec, inc, canDec }) {
  return (
    <div className="pr-step">
      <span className="pr-step-l">{label}</span>
      <div>
        <button type="button" aria-label={'Less ' + label.toLowerCase()} disabled={canDec === false} onClick={dec}>{'−'}</button>
        <span><b>{value}</b> <span className="pr-u">{unit}</span></span>
        <button type="button" aria-label={'More ' + label.toLowerCase()} onClick={inc}>+</button>
      </div>
    </div>
  )
}

function Calculator({ intl, local, dp }) {
  const find = (re, list) => list.find((q) => re.test(q.name.toLowerCase()))
  const gold = find(/^gold/, intl), chrome = find(/chrom/, intl)
  const liLocal = find(/lith/, local)
  const liDeal = dp.sample ? null : dp.rows.find((d) => /lith/i.test(d.mineral) && d.unit === 't')
  const liRef = liLocal ? liLocal.price : liDeal ? +liDeal.avg_price : 410
  const C = [
    { n: 'Gold', qu: 'grams', qs: 10, gl: 'Purity', gs: 1, gmax: 99.9, q0: 100, g0: 85,
      v: (q, g) => (gold ? q * (g / 100) * (gold.price / 31.1035) : null),
      note: 'Based on the international gold price' + (gold && gold.sample ? ' (sample)' : '') + '. Licensed buyers pay a share of this.' },
    { n: 'Chrome ore', qu: 'tonnes', qs: 5, gl: 'Grade (Cr₂O₃)', gs: 1, gmax: 55, q0: 50, g0: 40,
      v: (q, g) => (chrome ? q * chrome.price * (g / 42) : null),
      note: 'Based on the 42% chrome ore price' + (chrome && chrome.sample ? ' (sample)' : '') + ', adjusted for your grade.' },
    { n: 'Lithium ore', qu: 'tonnes', qs: 5, gl: 'Grade (Li₂O)', gs: 0.1, gmax: 7, q0: 20, g0: 1.4,
      v: (q, g) => q * liRef * (g / 1.4),
      note: liLocal ? 'Based on the local lithium ore price, adjusted for your grade.' : liDeal ? 'Based on recent OreLink lithium deals, adjusted for your grade.' : 'Based on a sample lithium price until real prices are posted.' },
  ]
  const [m, setM] = useState(0)
  const [qv, setQv] = useState(C.map((c) => c.q0))
  const [gv, setGv] = useState(C.map((c) => c.g0))
  const c = C[m], q = qv[m], g = gv[m]
  const setQ = (v) => setQv(qv.map((x, i) => (i === m ? Math.max(c.qs, v) : x)))
  const setG = (v) => setGv(gv.map((x, i) => (i === m ? Math.min(c.gmax, Math.max(c.gs, Math.round(v * 10) / 10)) : x)))
  const val = c.v(q, g)
  return (
    <section className="pr-box" aria-labelledby="pr-calc-h">
      <h3 id="pr-calc-h" className="pr-h">WHAT IS MY MINERAL WORTH?</h3>
      <div className="pr-sub">A rough guide before you list or accept an offer</div>
      <div className="pr-chips" role="group" aria-label="Mineral">
        {C.map((x, i) => <button key={x.n} type="button" aria-pressed={i === m} className={i === m ? 'on' : ''} onClick={() => setM(i)}>{x.n}</button>)}
      </div>
      <div className="pr-steps">
        <Step label="Quantity" value={money(q, 0)} unit={c.qu} dec={() => setQ(q - c.qs)} inc={() => setQ(q + c.qs)} canDec={q > c.qs} />
        <Step label={c.gl} value={c.gs < 1 ? g.toFixed(1) : money(g, 0)} unit="%" dec={() => setG(g - c.gs)} inc={() => setG(g + c.gs)} canDec={g > c.gs} />
      </div>
      <div className="pr-val">
        <div><span className="pr-sub">Rough value</span><b>{val == null ? 'Price not posted yet' : '≈ US$ ' + money(val, 0)}</b></div>
      </div>
      <div className="pr-sub">{c.note} The assay result decides the final price.</div>
    </section>
  )
}

const ADIR = [['above', 'Above'], ['below', 'Below']]

function AlertForm({ intl, alerts, fixed, onDone }) {
  const opts = fixed ? [fixed] : intl
  const [i, setI] = useState(0)
  const q = opts[Math.min(i, opts.length - 1)]
  const [dir, setDir] = useState('above')
  const [p, setP] = useState(null)
  const step = q ? (q.price >= 5000 ? 50 : q.price >= 500 ? 10 : q.price >= 50 ? 1 : 0.1) : 1
  const price = p == null && q ? Math.round((q.price * (dir === 'above' ? 1.02 : 0.98)) / step) * step : p
  useEffect(() => { setP(null) }, [i, dir])
  if (!q) return null
  return (
    <div className="pr-af">
      {!fixed && (
        <select aria-label="Mineral" value={i} onChange={(e) => setI(+e.target.value)}>
          {opts.map((x, k) => <option key={x.sym} value={k}>{x.name}</option>)}
        </select>
      )}
      {fixed && <span>Tell me when {q.name.toLowerCase()} goes</span>}
      <div className="pr-seg sm" role="group" aria-label="Direction">
        {ADIR.map((d) => <button key={d[0]} type="button" aria-pressed={dir === d[0]} className={dir === d[0] ? 'on' : ''} onClick={() => setDir(d[0])}>{d[1]}</button>)}
      </div>
      <div className="pr-pstep">
        <button type="button" aria-label="Lower the price" onClick={() => setP(Math.max(step, Math.round((price - step) * 10) / 10))}>{'−'}</button>
        <b>${money(price)}</b>
        <button type="button" aria-label="Raise the price" onClick={() => setP(Math.round((price + step) * 10) / 10)}>+</button>
      </div>
      <button type="button" className="pr-add" disabled={q.sample} onClick={async () => { await alerts.add(q.sym, q.name, dir, price); setP(null); onDone && onDone() }}>Add alert</button>
      {q.sample && <div className="pr-sub" style={{ flexBasis: '100%' }}>Alerts work once the OreLink team posts real prices.</div>}
    </div>
  )
}

function AlertList({ alerts, names }) {
  if (!alerts.list.length) return <div className="pr-sub" style={{ margin: '12px 0' }}>No alerts yet.</div>
  return (
    <div className="pr-al">
      {alerts.list.map((a) => (
        <div key={a.id} className={'pr-ali' + (a.active ? '' : ' off')}>
          <span><b>{a.name || names[a.sym] || a.sym}</b> {a.dir === 'above' ? 'goes above' : 'goes below'} <b>${money(a.price)}</b>
            {a.fired_at && <span className="pr-sub"> · reached {since(new Date(a.fired_at).getTime())}</span>}</span>
          <button type="button" role="switch" aria-checked={a.active} aria-label="Alert on" className={'pr-sw' + (a.active ? ' on' : '')} onClick={() => alerts.toggle(a)}><i /></button>
          <button type="button" className="pr-x" aria-label="Delete alert" onClick={() => alerts.remove(a)}>{'×'}</button>
        </div>
      ))}
    </div>
  )
}

function Alerts({ intl, alerts }) {
  const names = Object.fromEntries(intl.map((q) => [q.sym, q.name]))
  return (
    <section className="pr-box" id="alerts" aria-labelledby="pr-al-h">
      <h3 id="pr-al-h" className="pr-h">PRICE ALERTS</h3>
      <div className="pr-sub">We'll tell you in Notifications when a price crosses your line</div>
      <AlertList alerts={alerts} names={names} />
      <div className="pr-sub" style={{ marginTop: 6 }}>New alert</div>
      <AlertForm intl={intl} alerts={alerts} />
      {alerts.err && <div className="warn">{alerts.err}</div>}
    </section>
  )
}

const SAMPLE_NOTES = [
  ['PRICE', 'Prices on this page are samples until the OreLink team posts real ones.'],
  ['CHROME', 'Sample update: buyers are asking for 42% grade and above this week.'],
  ['GOLD', 'Sample update: licensed buying points report steady demand. Bring your permit and ID when selling.'],
]

function MarketFeed({ notes, nav }) {
  const items = notes.length ? notes.slice(0, 8).map((x) => ({ id: x.id, tag: (x.label || 'UPDATE').toUpperCase(), t: x.title, b: x.body, when: since(new Date(x.created_at).getTime()) }))
    : SAMPLE_NOTES.map((a, i) => ({ id: 's' + i, tag: a[0], b: a[1], when: 'Sample', smp: 1 }))
  return <>
    <div className="pr-hrow">
      <h3 className="pr-h">MARKET FEED <span className="pr-sub pr-hide-s" style={{ letterSpacing: 0, fontWeight: 400 }}>Short updates from the OreLink team</span></h3>
      <button type="button" className="pr-link" onClick={() => nav('/news')}>All news {'→'}</button>
    </div>
    <div className="pr-feed">
      {items.map((n) => (
        <article key={n.id} className="pr-post">
          <span className="pr-av" aria-hidden="true">OL</span>
          <div>
            <div className="pr-post-h"><b>OreLink team</b><span className="pr-tag">{n.tag}</span><span className="pr-sub">{n.when}</span></div>
            {n.t && <div className="pr-post-t">{n.t}</div>}
            {n.b && <div className="pr-post-b">{n.b}</div>}
            {!n.smp && <FeedDelete id={n.id} />}
          </div>
        </article>
      ))}
    </div>
  </>
}

// ---------------------------------------------------------------------
// One mineral
// ---------------------------------------------------------------------
const RANGES = [['1W', 7, 'past week', 'A week ago'], ['1M', 30, 'past month', 'A month ago'], ['6M', 182, 'past 6 months', '6 months ago'], ['1Y', 365, 'past year', 'A year ago']]

function useMineralExtras(q) {
  const [ls, setLs] = useState([])
  const word = q ? q.name.split(' ')[0] : ''
  useEffect(() => {
    if (!word) return
    supabase.from('listings').select('*').ilike('mineral', '%' + word + '%').eq('sold', false).order('created_at', { ascending: false }).limit(3)
      .then(({ data }) => setLs(data || []))
  }, [word])
  return ls
}

function Mineral({ q, data, hist, watch, alerts, dp, back, nav }) {
  const [r, setR] = useState(1)
  const [showAlert, setShowAlert] = useState(false)
  const R = RANGES[r]
  const vals = q.sample ? sampleSeries(q.sym, R[1], q.price).map((x) => x.price)
    : (hist[q.sym] || []).filter((x) => new Date(x.day) >= new Date(Date.now() - R[1] * 864e5)).map((x) => x.price)
  const big = linePaths(vals, 800, 300, 10)
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
  const word = q.name.split(' ')[0].toLowerCase()
  const loc = data.local.find((x) => x.name.toLowerCase().startsWith(word))
  const deals = dp.rows.filter((d) => d.mineral.toLowerCase().startsWith(word))
  const { feed } = useFeed()
  const news = feed.filter((x) => x.type === 'news' && ((x.label || '').toLowerCase().startsWith(word) || (x.title || '').toLowerCase().includes(word))).slice(0, 2)
  const listings = useMineralExtras(q)
  const mine = alerts.list.filter((a) => a.sym === q.sym)
  const up = q.pct >= 0

  return (
    <div className="pr pr-m">
      <button className="lnk" onClick={back}>{'←'} All prices</button>
      <div className="pr-mcols">
        <div className="pr-mmain">
          <div className="pr-box">
            <div className="pr-mh">
              <span className="pr-sym lg" style={{ background: q.color }}>{q.abbr}</span>
              <div className="pr-mh-n"><h1>{q.name}</h1><span className="pr-sub">International price · {q.unit}</span></div>
              {q.sample && <Pill />}
              <Star big on={watch.list.includes(q.sym)} name={q.name} onClick={() => watch.toggle(q.sym)} />
              <button type="button" className={'pr-abtn' + (showAlert ? ' on' : '')} aria-expanded={showAlert} onClick={() => setShowAlert(!showAlert)}><Bell />{mine.some((a) => a.active) ? 'Alert set' : 'Set price alert'}</button>
            </div>
            {showAlert && (
              <div className="pr-minline">
                <AlertForm fixed={q} alerts={alerts} intl={data.intl} onDone={() => setShowAlert(false)} />
                {alerts.err && <div className="warn">{alerts.err}</div>}
              </div>
            )}
            {mine.length > 0 && <AlertList alerts={{ ...alerts, list: mine }} names={{ [q.sym]: q.name }} />}
            <div className="pr-mp"><b>{money(q.price)}</b><span className={'pr-chg ' + (up ? 'up' : 'dn')}>{chgText(q.pct)} today</span></div>
            <div className="pr-seg" role="group" aria-label="Chart range">
              {RANGES.map((x, i) => <button key={x[0]} type="button" aria-pressed={i === r} className={i === r ? 'on' : ''} onClick={() => setR(i)}>{x[0]}</button>)}
            </div>
            {big ? <>
              <div className="pr-chart">
                <svg viewBox="0 0 800 300" preserveAspectRatio="none" role="img" aria-label={q.name + ' price chart, ' + R[2]}>
                  <defs><linearGradient id="prfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f0a92b" stopOpacity=".28" /><stop offset="1" stopColor="#f0a92b" stopOpacity="0" /></linearGradient></defs>
                  <path d="M0 75 H800 M0 150 H800 M0 225 H800" stroke="var(--bd)" strokeWidth="1" />
                  <path d={big.area} fill="url(#prfill)" />
                  <path d={big.line} fill="none" stroke="#f0a92b" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <span className="pr-chart-hi">{money(big.hi)}</span><span className="pr-chart-lo">{money(big.lo)}</span>
              </div>
              <div className="pr-chart-x"><span>{R[3]}</span><span>Today</span></div>
              <div className="pr-stats">
                <div><span>High · {R[2]}</span><b>{money(big.hi)}</b></div>
                <div><span>Low · {R[2]}</span><b>{money(big.lo)}</b></div>
                <div><span>Average · {R[2]}</span><b>{money(avg)}</b></div>
              </div>
            </> : <div className="note">The chart fills in as the OreLink team updates this price each day.</div>}
          </div>

          {loc && (
            <div className="pr-locm">
              <div><div className="pr-h" style={{ margin: 0 }}>LOCAL · ZIMBABWE</div><b>{loc.name}</b><div className="pr-sub">Set by the OreLink team · {since(loc.ts) || 'today'}</div></div>
              <div className="r"><b className="pr-locv">{money(loc.price)}</b><div className="pr-sub">{loc.unit}</div></div>
            </div>
          )}

          {deals.length > 0 && (
            <div className="pr-box">
              <div className="pr-hrow"><h3 className="pr-h" style={{ margin: 0 }}>{q.name.toUpperCase()} ON ORELINK · LAST 30 DAYS <span className="pr-only">ONLY ON ORELINK</span></h3>{dp.sample && <Pill />}</div>
              <div className="pr-sub">What {q.name.toLowerCase()} actually sold for in closed OreLink deals · no names shown</div>
              <div className="pr-mdeals">
                {deals.map((d) => {
                  const ch = d.prev_avg ? ((d.avg_price - d.prev_avg) / d.prev_avg) * 100 : null
                  return (
                    <div key={d.mineral + d.district + d.unit} className="pr-mdc">
                      <b>{d.mineral}</b><div className="pr-sub">{d.district}{d.grades ? ' · ' + d.grades : ''}</div>
                      <div><b className="pr-locv sm">${money(d.avg_price)}</b> <span className="pr-u">/ {UNIT_WORD[d.unit] || d.unit}</span></div>
                      <div className="pr-sub">{d.deals} deals{ch != null && <> · <b className={ch >= 0 ? 'up' : 'dn'}>{chgText(ch).replace(/(\.\d)\d%/, '$1%')}</b></>}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <div className="pr-sub" style={{ marginTop: 12 }}>Prices are for reference only.{/^gold/i.test(q.name) ? ' Gold is sold through licensed channels, as the law requires.' : ' Final prices are agreed in each deal.'}</div>
        </div>

        <aside className="pr-mside" aria-label={q.name + ' on OreLink'}>
          <h3 className="pr-h">BUY OR SELL {q.name.toUpperCase()} ON ORELINK</h3>
          {listings.length ? listings.map((l) => {
            const img = imgOf(l, 'listings')
            return (
              <button key={l.id} type="button" className="pr-lst" onClick={() => nav('/listing?ref=listings:' + l.id)}>
                {img ? <img src={img} alt="" /> : <span className="pr-lst-ph" aria-hidden="true">{q.abbr}</span>}
                <span><b>{l.title || (l.kind === 'demand' ? 'Buyer request: ' : '') + l.mineral}</b>
                  <span className="pr-sub">{[l.qty != null ? l.qty + ' ' + (l.unit || '') : '', l.district].filter(Boolean).join(' · ')}</span>
                  {l.assay === 'yes' && <span className="pr-ok">Lab-verified grade</span>}</span>
              </button>
            )
          }) : <div className="note">No {q.name.toLowerCase()} listings right now.</div>}
          <button type="button" className="pr-outline" onClick={() => nav('/market?min=' + encodeURIComponent(q.name.split(' ')[0]))}>See all {q.name.toLowerCase()} listings</button>
          {news.length > 0 && <>
            <h3 className="pr-h" style={{ marginTop: 24 }}>{q.name.toUpperCase()} NEWS</h3>
            {news.map((x) => (
              <button key={x.id} type="button" className="pr-news" onClick={() => nav('/news?id=' + x.id)}>
                <span className="pr-tag">{(x.label || q.name).toUpperCase()}</span><b>{x.title}</b><span className="pr-sub">{since(new Date(x.created_at).getTime())}</span>
              </button>
            ))}
          </>}
        </aside>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
export default function Prices() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { user, isAdmin } = useAuth()
  const data = usePrices()
  const watch = useWatchlist(user)
  const alerts = useAlerts(user)
  const dp = useDealPrices(30)
  const syms = useMemo(() => data.intl.filter((q) => !q.sample).map((q) => q.sym), [data.intl])
  const hist = useHistory(syms, 365)
  const m = qs.get('m') || ''

  // New prices from the OreLink team appear without a reload.
  useEffect(() => {
    const ch = supabase.channel('quotes-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, () => reloadFeed())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  const top = () => { if (typeof window !== 'undefined') window.scrollTo(0, 0) }
  const open = (sym) => { nav('/feed?m=' + encodeURIComponent(sym)); top() }
  const back = () => { nav('/feed'); top() }

  if (m) {
    const q = data.intl.find((x) => x.sym === m) || data.local.find((x) => x.sym === m)
    if (q) return <Mineral q={q} data={data} hist={hist} watch={watch} alerts={alerts} dp={dp} back={back} nav={nav} />
    if (data.loaded) return <div className="pr"><button className="lnk" onClick={back}>{'←'} All prices</button><div className="note">This price is no longer listed.</div></div>
  }

  const on = alerts.list.filter((a) => a.active).length
  return (
    <div className="pr">
      <div className="pr-top">
        <h2 className="st-h" style={{ margin: 0 }}>Prices</h2>
        {data.sample && <Pill />}
        <span className="pr-grow" />
        <a href="#alerts" className="pr-mya"><Bell /><span className="pr-hide-s">My price alerts</span><span className="pr-cnt">{on}</span></a>
      </div>
      <div className="pr-sub pr-upd">{data.live ? 'International prices from MetalCharts · Local prices set by the OreLink team' : (data.updated ? 'Updated ' + since(data.updated) + ' · ' : '') + 'Reference prices, not live trading'}</div>

      <Local local={data.local} isAdmin={isAdmin} />
      <IntlPrices intl={data.intl} hist={hist} watch={watch} open={open} live={data.live} liveTs={data.liveTs} />
      {data.sample && <div className="pr-sub" style={{ marginTop: 8 }}>Sample values for testing. Prices posted by the OreLink team replace them.</div>}
      <DealPrices dp={dp} />
      <div className="pr-two">
        <Calculator intl={data.intl} local={data.local} dp={dp} />
        <Alerts intl={data.intl.filter((q) => !q.sample).length ? data.intl.filter((q) => !q.sample) : data.intl} alerts={alerts} />
      </div>
      <MarketFeed notes={data.notes} nav={nav} />
      {isAdmin && <div className="pr-two" style={{ alignItems: 'start' }}><QuoteAdmin /><FeedForm type="price" /></div>}
      <div className="pr-sub" style={{ marginTop: 24 }}>Prices are for reference only. Final prices are agreed between buyer and seller in each deal.</div>
    </div>
  )
}
