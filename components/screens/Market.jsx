'use client'
import { Icon } from '../Icons.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { ECAT, SVC } from '../../lib/constants.js'
import { MKTS, PH, COL_OF, FUELT, MT_NAMES, LIVE_DAYS, loadOwners } from '../../lib/market.js'
import Tile from '../market/Tile.jsx'
import { SkMarket } from '../Loader.jsx'

export function Lock() {
  const nav = useNavigate()
  return <div className="note">Get verified to post listings, message sellers and make offers. <button className="lnk" onClick={() => nav('/me')}>Get verified</button></div>
}

function Chips({ items, on, set }) {
  return (
    <div className="chips" style={{ flexWrap: 'wrap', marginTop: 12 }}>
      {items.map((c) => {
        const v = Array.isArray(c) ? c[0] : c, t = Array.isArray(c) ? c[1] : c
        return <button key={v} className={on === v ? 'on' : ''} onClick={() => set(on === v ? '' : v)}>{t}</button>
      })}
    </div>
  )
}

const KINDS = [['all', 'All'], ['supply', 'For sale'], ['demand', 'Wanted']]

// Marketplace (prototype marketPage): one search box, a section picker, filter chips, listing grid.
export default function Market() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { isV, user } = useAuth()

  const [mkt, setMkt] = useState(qs.get('mkt') || (qs.get('eq') ? 'eq' : qs.get('cat') != null ? 'svc' : qs.get('min') ? 'min' : 'all'))
  const [q, setQ] = useState(qs.get('q') || '')
  const [chip, setChip] = useState(qs.get('min') || qs.get('eq') || '')
  const [kind, setKind] = useState('all')
  const [svc, setSvc] = useState(qs.get('cat') != null ? qs.get('cat') : '')
  const [svs, setSvs] = useState('')
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const inp = useRef(null)
  const col = COL_OF[mkt]

  useEffect(() => { if (qs.get('focus') && inp.current) inp.current.focus() }, [qs])

  useEffect(() => {
    let live = true
    setData(null); setErr('')
    const since = new Date(Date.now() - LIVE_DAYS * 864e5).toISOString()
    const base = (t) => supabase.from(t).select('*').eq('sold', false).gte('created_at', since).order('created_at', { ascending: false }).limit(300)
    let job
    if (col === 'all') {
      // "All": every kind of listing (minerals, fuel, buyer requests, equipment, mines, services), newest first.
      job = Promise.all(['listings', 'equipment', 'services'].map((t) => base(t).then((r) => ({ t, ...r })))).then((rs) => {
        const bad = rs.find((r) => r.error)
        const rows = [].concat(...rs.map((r) => (r.data || []).map((x) => ({ ...x, _col: r.t }))))
        rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        return { data: rows, error: bad ? bad.error : null }
      })
    } else {
      let r = base(col)
      if (col === 'listings') r = r.eq('fuel', mkt === 'fuel')
      if (col === 'equipment') r = r.eq('mine', mkt === 'mine')
      if (mkt === 'req') r = r.eq('kind', 'demand')
      job = r
    }
    job.then(async ({ data: rows, error }) => {
      if (!live) return
      if (error && !(rows && rows.length)) { setErr(error.message); setData({ rows: [], P: {}, V: new Set(), RT: {} }); return }
      const own = await loadOwners(rows.map((x) => x.user_id))
      const bl = user ? await supabase.from('blocks').select('blocked').eq('blocker', user.id) : { data: [] }
      const blocked = new Set((bl.data || []).map((x) => x.blocked))
      if (live) setData({ rows: rows.filter((x) => !blocked.has(x.user_id)), ...own })
    })
    return () => { live = false }
  }, [col, mkt, user])

  function pick(v) { setMkt(v); setChip(''); setKind('all'); setSvc(''); setSvs('') }

  const shown = useMemo(() => {
    if (!data) return []
    const t = q.trim().toLowerCase()
    const has = (s) => !t || s.toLowerCase().indexOf(t) > -1
    return data.rows.filter((x) => {
      if (mkt === 'all') return has([x.mineral, x.title, x.cat, x.sub, x.district, x.grade, x.notes, x.kind === 'demand' ? 'wanted buyer request' : ''].join(' '))
      if (mkt === 'min' || mkt === 'req') return (kind === 'all' || mkt === 'req' || x.kind === kind) && (!chip || x.mineral === chip) && has([x.mineral, x.title, x.district, x.grade].join(' '))
      if (mkt === 'fuel') return (kind === 'all' || x.kind === kind) && (!chip || x.mineral === chip) && has([x.title, x.mineral, x.district, x.grade].join(' '))
      if (mkt === 'eq') return (!chip || x.cat === chip) && has([x.title, x.cat, x.district].join(' '))
      if (mkt === 'mine') return has([x.title, x.district, x.notes].join(' '))
      return (svc === '' || x.cat === SVC[+svc].c) && (!svs || x.sub === svs) && has([x.title, x.cat, x.sub, x.district, x.notes].join(' '))
    })
  }, [data, q, chip, kind, mkt, svc, svs])

  return (
    <div className="mkp">
      {!isV && <Lock />}
      <div className="sbox" style={{ marginTop: 8 }}>
        <select value={mkt} onChange={(e) => pick(e.target.value)}>
          {MKTS.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}
        </select>
        <input ref={inp} placeholder={PH[mkt]} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <button className="sbgo" aria-label="Search" onClick={() => { const i = inp.current; if (!i) return; if (q) i.blur(); else i.focus() }}><Icon name="search" /></button>
      </div>
      <div className="mkchips">
      {mkt === 'all' && <Chips items={MKTS} on="all" set={(v) => pick(v || 'all')} />}

      {mkt === 'min' && <><Chips items={MT_NAMES} on={chip} set={setChip} /><Chips items={KINDS} on={kind} set={(v) => setKind(v || 'all')} /></>}
      {mkt === 'fuel' && <><Chips items={FUELT} on={chip} set={setChip} /><Chips items={KINDS} on={kind} set={(v) => setKind(v || 'all')} /></>}
      {mkt === 'eq' && <Chips items={ECAT} on={chip} set={setChip} />}
      {mkt === 'svc' && <>
        <Chips items={SVC.map((c, i) => [String(i), c.c])} on={svc} set={(v) => { setSvc(v); setSvs('') }} />
        {svc !== '' && SVC[+svc].s && <Chips items={SVC[+svc].s} on={svs} set={setSvs} />}
      </>}
      </div>

      {err && <div className="warn">Could not load listings: {err}</div>}
      {!data ? <div style={{ marginTop: 14 }}><SkMarket /></div>
        : shown.length ? (
          <div className="mg">
            {shown.map((x) => <Tile key={(x._col || col) + x.id} it={x} col={x._col || col} owner={data.P[x.user_id]} verified={data.V.has(x.user_id)} ratings={data.RT[x.user_id]} />)}
          </div>
        ) : (
          <div className="note" style={{ marginTop: 14 }}>
            {q ? 'Nothing found for "' + q + '" yet.' : 'Nothing found yet.'} {isV && <button className="lnk" onClick={() => nav('/post?type=' + (mkt === 'req' || mkt === 'all' ? 'min' : mkt))}>Post the first one</button>}
          </div>
        )}
    </div>
  )
}
