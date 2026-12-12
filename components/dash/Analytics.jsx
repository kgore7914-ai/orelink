'use client'
import { useEffect, useRef, useState } from 'react'
import { loadAnalytics } from '../../lib/analytics.js'
import { SkDash } from '../Loader.jsx'

// Analytics page (design "OreLink – Analytics"): period switch, headline
// numbers, views and enquiries per day (separate scales), views-to-deals
// funnel, per-listing table, where enquiries come from, and tips.

const PERIODS = [[7, '7 days'], [30, '30 days'], [90, '90 days']]

function niceMax(m) { const stp = m <= 10 ? 2 : m <= 100 ? 10 : 50; return Math.max(stp, Math.ceil(m / stp) * stp) }
function dateOf(i, n) { const d = new Date(Date.now() - (n - 1 - i) * 864e5); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }

// Bars for one measure, its own scale, hover/tap shows the day and count.
export function Bars({ vals, tone, label }) {
  const [hv, setHv] = useState(-1)
  const box = useRef(null)
  const n = vals.length, top = niceMax(Math.max(0, ...vals))
  const pick = (e) => {
    const r = box.current.getBoundingClientRect()
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left
    setHv(Math.max(0, Math.min(n - 1, Math.floor((x / r.width) * n))))
  }
  const gap = n > 40 ? 0.15 : 0.25
  return (
    <div className="anb">
      <div className="anb-y" aria-hidden="true"><span>{top}</span><span>{top / 2}</span><span>0</span></div>
      <div className="anb-p" ref={box} onMouseMove={pick} onMouseLeave={() => setHv(-1)} onTouchStart={pick} onTouchMove={pick}>
        <svg viewBox={'0 0 ' + n + ' 100'} preserveAspectRatio="none" role="img" aria-label={label + ': ' + vals.reduce((s, x) => s + x, 0) + ' in total'}>
          {[0, 50, 100].map((y) => <line key={y} x1="0" x2={n} y1={y} y2={y} className="anb-g" vectorEffect="non-scaling-stroke" />)}
          {vals.map((v, i) => {
            const h = v ? Math.max(1.5, (v / top) * 100) : 0
            return <rect key={i} x={i + gap / 2} width={1 - gap} y={100 - h} height={h} className={'anb-b ' + tone} opacity={hv < 0 || hv === i ? 1 : 0.45} />
          })}
        </svg>
        {hv >= 0 && <div className="anb-tip" style={{ left: Math.min(88, Math.max(0, (hv / n) * 100 - 6)) + '%' }}><span>{dateOf(hv, n)}</span> · <b>{vals[hv]}</b></div>}
        <div className="anb-x"><span>{dateOf(0, n)}</span><span>{dateOf(n - 1, n)}</span></div>
      </div>
    </div>
  )
}

export default function Analytics({ me, back }) {
  const [days, setDays] = useState(30)
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let on = true
    setErr('')
    loadAnalytics(me, days).then((x) => { if (on) setD(x) }).catch((e) => { if (on) setErr(e.message || String(e)) })
    return () => { on = false }
  }, [me, days])

  const range = days + ' days to ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return (
    <div className="dsh an">
      {back}
      <div className="an-hd">
        <div><h2>Analytics</h2><div className="gs">How your listings are doing</div></div>
        <div className="an-per" role="group" aria-label="Period">
          {PERIODS.map((p) => <button key={p[0]} aria-pressed={days === p[0]} className={days === p[0] ? 'on' : ''} onClick={() => setDays(p[0])}>{p[1]}</button>)}
        </div>
      </div>
      {err && <div className="warn">{err}</div>}
      {!d ? <SkDash /> : <>
        {d.sample ? <div className="note">Example numbers until your listings get real views and enquiries.</div>
          : !d.tracked ? <div className="note">Views are not being counted yet: run supabase/13_listing_views.sql in Supabase.</div>
            : null}

        <div className="an-k">
          {d.kpis.map((k) => (
            <div className="an-kc" key={k.label}>
              <small>{k.label}</small>
              <div className="an-kv"><b>{k.value}</b>{k.delta.t && <span className={'an-' + k.delta.tone}>{k.delta.t}</span>}</div>
              <small className="an-kn">{k.note}</small>
              {k.spark && <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d={k.spark} className={'an-sp ' + k.c} vectorEffect="non-scaling-stroke" /></svg>}
            </div>
          ))}
        </div>

        <div className="an-2">
          <div className="an-c"><div className="an-ch"><b>Views per day</b><small>{range}</small></div><Bars vals={d.vDaily} tone="v" label="Views per day" /></div>
          <div className="an-c"><div className="an-ch"><b>Enquiries per day</b><small>{range}</small></div><Bars vals={d.eDaily} tone="e" label="Enquiries per day" /></div>
        </div>

        <div className="an-3">
          <div className="an-c">
            <b>From views to deals</b>
            <div className="an-fn">{d.funnel.map((f) => (
              <div key={f.label}><div className="an-fr"><span>{f.label}</span><b>{f.value}</b></div>
                <div className="an-tr"><span className="v" style={{ width: f.w + '%' }} /></div>{f.rate && <small>{f.rate}</small>}</div>
            ))}</div>
          </div>
          <div className="an-c">
            <b>Where your enquiries come from</b>
            {d.where.length ? <div className="an-wh">{d.where.map((w) => (
              <div key={w.name}><span>{w.name}</span><span className="an-tr"><span className="e" style={{ width: w.w + '%' }} /></span><b>{w.n}</b></div>
            ))}</div> : <div className="gs" style={{ marginTop: 10 }}>No enquiries in this period yet.</div>}
          </div>
          <div className="an-c">
            <b>What would help</b>
            <ol className="an-tips">{d.tips.map((t, i) => <li key={i}><b>{t[0]}</b> <span>{t[1]}</span></li>)}</ol>
          </div>
        </div>

        <div className="an-c">
          <b>Your listings</b>
          <div className="an-tb" role="table" aria-label="Your listings">
            <div className="an-tr2 an-th" role="row"><span>Listing</span><span>Views</span><span>Enquiries</span><span>Enquiry rate</span><span>Live</span><span>Price</span><span>Compared with market</span></div>
            {d.rows.map((r) => (
              <div className="an-tr2" role="row" key={r.key}>
                <b>{r.name}</b>
                <span data-l="views">{r.views.toLocaleString('en-US')}</span>
                <span data-l="enquiries">{r.enq}</span>
                <span data-l="enquiry rate">{r.rate}</span>
                <span className="mu">{r.live} d</span>
                <span className="an-pr">{r.price}</span>
                <span className={'an-vs ' + (r.vs ? 'an-' + r.vs.tone : 'an-mu')}>{r.vs ? r.vs.text : 'No market price'}</span>
              </div>
            ))}
          </div>
        </div>
      </>}
    </div>
  )
}
