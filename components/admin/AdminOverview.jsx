'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { SkDash } from '../Loader.jsx'

// Admin › Overview (approved design "OreLink – Admin overview"): greeting, four stat
// cards, growth chart, verification gauge, today's tasks, listings by market and the
// latest activity. All numbers come from public.admin_overview() (supabase/25).

const PERIODS = [[7, '7 days'], [30, '30 days'], [365, '12 months']]
const MARKETS = [['min', 'Minerals'], ['eq', 'Equipment'], ['svc', 'Services'], ['req', 'Buyer requests'], ['mine', 'Mines for sale'], ['fuel', 'Fuel & energy']]
const GOAL_KEY = 'ol-fee-goal'

const P = {
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7" /></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  deal: <path d="M7 11l3 3 7-7M4 6v12a2 2 0 0 0 2 2h12" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  flag: <path d="M5 21V4h11l-1.5 4L16 12H5" />,
  up: <path d="M12 19V5M5 12l7-7 7 7" />,
  wa: <path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.3L5 19z" />,
  chart: <path d="M3 17l6-6 4 4 8-8" />,
}
const Ic = ({ k }) => <svg viewBox="0 0 24 24" aria-hidden="true">{P[k]}</svg>

const n0 = (x) => (+x || 0)
const fmtN = (x) => n0(x).toLocaleString('en-US')
const usd = (x) => '$' + n0(x).toLocaleString('en-US', { maximumFractionDigits: 0 })
const pct = (a, b) => (n0(b) > 0 ? Math.round((100 * n0(a)) / n0(b)) : 0)
function ago(t) {
  if (!t) return ''
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000))
  if (m < 60) return m + ' min'
  const h = Math.round(m / 60)
  if (h < 24) return h + ' h'
  const d = Math.round(h / 24)
  return d + (d === 1 ? ' day' : ' days')
}
function hello() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
const initials = (s) => (s || 'M').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

// Change badge: compares this period with the one before it.
function Delta({ cur, prev, count }) {
  cur = n0(cur); prev = n0(prev)
  if (!cur && !prev) return null
  let t, up
  if (count || !prev) { const d = cur - prev; t = (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d); up = d >= 0 }
  else { const p = Math.round(((cur - prev) / prev) * 100); t = (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%'; up = p >= 0 }
  return <span className={'aov-d ' + (up ? 'up' : 'dn')}>{t}</span>
}

function Kpi({ ic, v, l, bar, sub, delta, onClick }) {
  return (
    <button className="aov-kpi" onClick={onClick}>
      <span className="aov-ic"><Ic k={ic} /></span>{delta}
      <b className="aov-v">{v}</b><span className="aov-l">{l}</span>
      <span className="aov-meter"><i style={{ width: Math.min(100, Math.max(0, bar)) + '%' }} /></span>
      <span className="aov-sub">{sub}</span>
    </button>
  )
}

// New members (gold bars) and new listings (silver line), one y axis for both counts.
function Growth({ series }) {
  const box = useRef(null)
  const [tip, setTip] = useState(null)
  const [cw, setCw] = useState(760)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setCw(Math.round(e.contentRect.width) || 760))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Drawn at the real width so the labels stay readable on phones.
  const W = Math.max(280, cw), H = W < 500 ? 200 : 250, L = 30, R = W - 8, T = 12, B = H - 26
  const n = series.length || 1
  const top = Math.max(4, ...series.map((s) => Math.max(s.members, s.listings)))
  const step = top <= 5 ? 1 : top <= 10 ? 2 : top <= 25 ? 5 : top <= 50 ? 10 : Math.ceil(top / 50) * 10
  const max = Math.ceil(top / step) * step
  const x = (i) => L + ((R - L) * (i + 0.5)) / n
  const y = (v) => B - ((B - T) * v) / max
  const bw = Math.max(3, Math.min(26, ((R - L) / n) * 0.55))
  const every = Math.max(1, Math.ceil(n / Math.max(4, Math.floor((R - L) / 62))))
  const ticks = []
  for (let v = 0; v <= max; v += step) ticks.push(v)
  return (
    <div className="aov-chart" ref={box} onMouseLeave={() => setTip(null)}>
      <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label="New members and new listings over time">
        {ticks.map((v) => <g key={v}><line x1={L} x2={R} y1={y(v)} y2={y(v)} className="aov-grid" /><text x={L - 8} y={y(v) + 4} className="aov-ax" textAnchor="end">{v}</text></g>)}
        {series.map((s, i) => {
          const h = B - y(s.members)
          return <g key={i}>
            {s.members > 0 && <path className="aov-bar" d={'M' + (x(i) - bw / 2) + ',' + B + ' V' + (B - h + Math.min(4, h)) + ' a' + Math.min(4, h) + ',' + Math.min(4, h) + ' 0 0 1 ' + Math.min(4, h) + ',' + -Math.min(4, h) + ' h' + (bw - 2 * Math.min(4, h)) + ' a' + Math.min(4, h) + ',' + Math.min(4, h) + ' 0 0 1 ' + Math.min(4, h) + ',' + Math.min(4, h) + ' V' + B + 'Z'} />}
            {i % every === 0 && <text x={x(i)} y={B + 17} className="aov-ax" textAnchor="middle">{s.label}</text>}
          </g>
        })}
        <path className="aov-line" d={series.map((s, i) => (i ? 'L' : 'M') + x(i) + ',' + y(s.listings)).join(' ')} />
        {n <= 14 && series.map((s, i) => <circle key={i} className="aov-dot" cx={x(i)} cy={y(s.listings)} r={4.5} />)}
        {series.map((s, i) => <rect key={'h' + i} x={x(i) - (R - L) / n / 2} y={T} width={(R - L) / n} height={B - T} fill="transparent"
          onMouseMove={(e) => { const b = box.current.getBoundingClientRect(); setTip({ i, left: e.clientX - b.left + 12, top: e.clientY - b.top - 10 }) }} />)}
      </svg>
      {tip && series[tip.i] && <div className="aov-tt" style={{ left: Math.min(tip.left, (box.current ? box.current.clientWidth : 300) - 150), top: tip.top }}>
        <b>{series[tip.i].label}</b>New members: {series[tip.i].members}<br />New listings: {series[tip.i].listings}</div>}
    </div>
  )
}

function Gauge({ a, d, w }) {
  const tot = a + d + w
  const cx = 120, cy = 124, r = 96, gap = 0.03
  let a0 = Math.PI
  const parts = tot ? [[a, 'g'], [d, 's'], [w, 'w']] : [[1, 'w']]
  const sum = tot || 1
  return (
    <svg className="aov-gauge" viewBox="0 0 240 140" role="img" aria-label={pct(a, a + d) + '% approved'}>
      {parts.filter((p) => p[0] > 0).map(([v, c], i) => {
        const a1 = a0 + (Math.PI * v) / sum, s0 = a0 + gap / 2, s1 = Math.max(s0 + 0.001, a1 - gap / 2)
        const p = (q) => [cx + r * Math.cos(q), cy + r * Math.sin(q)]
        const [x0, y0] = p(s0), [x1, y1] = p(s1)
        a0 = a1
        return <path key={i} className={'aov-arc ' + c} d={'M' + x0 + ',' + y0 + ' A' + r + ',' + r + ' 0 ' + (s1 - s0 > Math.PI ? 1 : 0) + ' 1 ' + x1 + ',' + y1} />
      })}
      <text x={cx} y={cy - 18} textAnchor="middle" className="aov-gv">{a + d ? pct(a, a + d) + '%' : '—'}</text>
      <text x={cx} y={cy + 2} textAnchor="middle" className="aov-ax">approved</text>
    </svg>
  )
}

export default function AdminOverview({ name, go, onRefreshCounts }) {
  const [days, setDays] = useState(30)
  const [o, setO] = useState(null)
  const [err, setErr] = useState('')
  const [goal, setGoal] = useState(1000)
  useEffect(() => { try { const g = +localStorage.getItem(GOAL_KEY); if (g > 0) setGoal(g) } catch (e) { /* storage off */ } }, [])

  const load = useCallback(async () => {
    setErr('')
    const { data, error } = await supabase.rpc('admin_overview', { p_days: days })
    if (error) { setErr(error.message); setO((x) => x || {}); return }
    setO((Array.isArray(data) ? data[0] : data) || {})
  }, [days])
  useEffect(() => { setO(null); load() }, [load])

  function editGoal() {
    const v = window.prompt('Monthly verification fees goal in USD', String(goal))
    const g = Math.round(+String(v || '').replace(/[^0-9.]/g, ''))
    if (g > 0) { setGoal(g); try { localStorage.setItem(GOAL_KEY, String(g)) } catch (e) { /* storage off */ } }
  }

  const head = (
    <div className="aov-top">
      <div><h1>{hello()}{name ? ', ' + name : ''}</h1>
        <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} {'·'} here{'’'}s how OreLink is doing</p></div>
      <span className="aov-sp" />
      <div className="aov-seg" role="group" aria-label="Period">{PERIODS.map(([v, t]) => <button key={v} className={days === v ? 'on' : ''} onClick={() => setDays(v)}>{t}</button>)}</div>
      <button className="admx-o" onClick={() => { load(); onRefreshCounts && onRefreshCounts() }}>Refresh</button>
    </div>
  )
  if (!o) return <>{head}<SkDash /></>

  const m = o.members || {}, f = o.fees || {}, li = o.listings || {}, de = o.deals || {}, ve = o.verify || {}
  const series = o.series || []
  const sumM = series.reduce((a, s) => a + n0(s.members), 0), sumL = series.reduce((a, s) => a + n0(s.listings), 0)
  const goalFor = days >= 365 ? goal * 12 : Math.round((goal * days) / 30)
  const mk = o.market || {}
  const mkMax = Math.max(1, ...MARKETS.map(([k]) => n0(mk[k])))
  const tasks = [
    ['shield', 'Check verifications', ve.waiting ? 'Oldest waiting ' + ago(ve.oldest) : 'Nobody waiting', n0(ve.waiting), 'verify', 'Start with verifications'],
    ['flag', 'Open reports', o.reports ? o.reports + (o.reports === 1 ? ' member reported' : ' reports to look at') : 'No open reports', n0(o.reports), 'reports', 'Open the reports'],
    ['up', 'Deals waiting on OreLink', de.on_us ? 'Book a sampler, release a payment' : 'Nothing to do', n0(de.on_us), 'deals', 'Open the deal desk'],
    ['wa', 'Not yet on WhatsApp', 'News and listings from the last 7 days', n0(o.not_on_wa), 'content', 'Publish to WhatsApp'],
    ['chart', 'Local prices', o.prices_at ? 'Last updated ' + ago(o.prices_at) + ' ago' : 'Not set yet', o.prices_at && Date.now() - new Date(o.prices_at).getTime() < 2 * 864e5 ? 0 : 1, 'prices', 'Update local prices'],
  ]
  const first = tasks.find((t) => t[3] > 0)
  const period = PERIODS.find((p) => p[0] === days)[1]

  return (
    <>
      {head}
      {err && <div className="note" style={{ borderColor: 'var(--ac)' }}>Could not load the numbers: {err}. Run supabase/25_admin_overview.sql in Supabase.</div>}
      <div className="aov">
        <div className="aov-left">
          <div className="aov-kpis">
            <Kpi ic="people" v={fmtN(m.total)} l="Members" bar={pct(m.verified, m.total)} sub={pct(m.verified, m.total) + '% verified'} delta={<Delta cur={m.cur} prev={m.prev} />} onClick={() => go('members')} />
            <Kpi ic="card" v={usd(f.cur)} l="Verification fees" bar={pct(f.cur, goalFor)} sub={<span>{pct(f.cur, goalFor)}% of {usd(goalFor)} goal <u onClick={(e) => { e.stopPropagation(); editGoal() }}>Set goal</u></span>} delta={<Delta cur={f.cur} prev={f.prev} />} onClick={() => go('verify')} />
            <Kpi ic="grid" v={fmtN(li.live)} l="Live listings" bar={pct(li.on_wa, li.live)} sub={pct(li.on_wa, li.live) + '% shared on WhatsApp'} delta={<Delta cur={li.cur} prev={li.prev} />} onClick={() => go('content')} />
            <Kpi ic="deal" v={fmtN(de.open)} l="Deals in progress" bar={pct(de.assay, de.open)} sub={n0(de.assay) + ' at the assay stage'} delta={<Delta cur={de.done} prev={de.done_prev} count />} onClick={() => go('deals')} />
          </div>

          <section className="aov-card aov-growth">
            <div className="aov-ch"><b>Growth</b><span className="aov-sp" /><span className="aov-leg"><span><i className="g" />New members</span><span><i className="s" />New listings</span></span></div>
            <div className="aov-hero">
              <div><small>New members</small><strong>{fmtN(sumM)}</strong></div>
              <div><small>New listings</small><strong>{fmtN(sumL)}</strong></div>
              <div><small>Deals completed</small><strong>{fmtN(de.done)}</strong></div>
            </div>
            <Growth series={series} />
          </section>

          <div className="aov-low">
            <section className="aov-card">
              <div className="aov-ch"><b>Listings by market</b><span className="aov-sp" /><a className="aov-a" href="/market">Open marketplace</a></div>
              {MARKETS.map(([k, t]) => <div key={k} className="aov-hb"><span>{t}</span><span className="aov-tr"><i style={{ width: (100 * n0(mk[k])) / mkMax + '%' }} /></span><b>{n0(mk[k])}</b></div>)}
            </section>
            <section className="aov-card">
              <div className="aov-ch"><b>Latest activity</b></div>
              {(o.activity || []).length ? o.activity.map((a, i) => (
                <div key={i} className="aov-ac"><span className="aov-av">{initials(a.name)}</span>
                  <span className="aov-at"><b>{a.name}</b><span>{a.what} {'·'} {ago(a.at)}</span></span>
                  <span className={'aov-pill ' + a.tone}>{a.tag}</span></div>
              )) : <div className="aov-empty">Nothing yet.</div>}
            </section>
          </div>
        </div>

        <div className="aov-right">
          <section className="aov-card aov-feature">
            <div className="aov-ch"><b>Verification</b><span className="aov-sp" /><span className="aov-muted">last {period}</span></div>
            <Gauge a={n0(ve.approved)} d={n0(ve.declined)} w={n0(ve.waiting)} />
            <div className="aov-gl">
              <div><b>{n0(ve.approved)}</b><i className="g" />Approved</div>
              <div><b>{n0(ve.declined)}</b><i className="s" />Declined</div>
              <div><b>{n0(ve.waiting)}</b><i className="w" />Waiting</div>
            </div>
          </section>
          <section className="aov-card aov-tasks">
            <div className="aov-ch"><b>Needs you today</b></div>
            {tasks.map(([ic, t, s, c, k]) => (
              <button key={t} className="aov-task" onClick={() => go(k)}>
                <span className="aov-ic"><Ic k={ic} /></span>
                <span className="aov-tx"><b>{t}</b><span>{s}</span></span>
                <span className={'aov-c' + (c ? '' : ' z')}>{c ? (k === 'prices' ? '!' : c) : '✓'}</span>
              </button>
            ))}
            {first ? <button className="aov-cta" onClick={() => go(first[4])}>{first[5]}</button>
              : <div className="aov-done">All caught up.</div>}
          </section>
        </div>
      </div>
    </>
  )
}
