'use client'
import Analytics, { Bars as AnBars } from '../dash/Analytics.jsx'
import { loadAnalytics } from '../../lib/analytics.js'
import { useCallback, useEffect, useState } from 'react'
import { alias, code, DEAL_STATE } from '../../lib/deal.js'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFeed, mediaUrl } from '../../lib/feed.js'
import { isLive, LIVE_DAYS, loadOwners, ago } from '../../lib/market.js'
import Tile from '../market/Tile.jsx'
import { SkDash, SkRows } from '../Loader.jsx'

// Dashboard icons, copied from the prototype (DP / di()).
const DP = {
  doc: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  clip: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2M9 11h6M9 15h6" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  chart: <path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3" />,
  heart: <path d="M12 20S4 14.5 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5.5-8 11-8 11z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  hist: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 8v5l3 2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  arr: <path d="M9 6l6 6-6 6" />,
  pin: <><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
}
export function Di({ n, z = 18 }) {
  return <svg viewBox="0 0 24 24" style={{ width: z, height: z, stroke: 'currentColor', fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', flex: 'none' }}>{DP[n]}</svg>
}

function dfmt(ts) {
  const d = new Date(ts || 0), n = new Date(), t = d.toTimeString().slice(0, 5)
  if (d.toDateString() === n.toDateString()) return 'Today, ' + t
  if (d.toDateString() === new Date(n - 864e5).toDateString()) return 'Yesterday, ' + t
  return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ', ' + t
}

// Dashboard card: the last 30 days of views, linking to the full Analytics page.
function MiniViews({ me }) {
  const [d, setD] = useState(null)
  useEffect(() => { loadAnalytics(me, 30).then(setD).catch(() => setD(null)) }, [me])
  if (!d) return <SkDash />
  return <div className="an">
    <div className="an-ch"><b style={{ fontSize: 14 }}>{d.kpis[0].value} view{d.kpis[0].value === '1' ? '' : 's'} · {d.kpis[1].value} enquir{d.kpis[1].value === '1' ? 'y' : 'ies'}</b><small>{d.sample ? 'Example numbers' : 'Last 30 days'}</small></div>
    <AnBars vals={d.vDaily} tone="v" label="Views per day" />
  </div>
}

function Dcard({ t, more, onMore, children, className }) {
  return (
    <div className={'dc' + (className ? ' ' + className : '')}>
      {t && <div className="ch"><b>{t}</b>{more && <a onClick={onMore} role="button" tabIndex={0}>View all</a>}</div>}
      {children}
    </div>
  )
}

function enqState(t, me) {
  const ds = t.deal && t.deal.st
  const rep = t.last_sender === me
  const c = (ds === 'offer' || ds === 'accepted' || ds === 'active' || ds === 'done') ? 'sent' : rep ? 'prog' : 'new'
  const l = ds ? (DEAL[ds] || ds) : rep ? 'In Progress' : 'New'
  return [c, l]
}

function EnqRows({ rows, me, people, nav, limit }) {
  if (!rows.length) return <div className="note">No enquiries yet. They appear here when a buyer messages you about a listing.</div>
  return rows.slice(0, limit || 999).map((t) => {
    const [c, l] = enqState(t, me)
    return (
      <div className="er" key={t.id}>
        <div className="t"><b>{t.title}</b><small>{alias(t.other, 'buyer')} {'·'} {dfmt(t.last_at || t.updated_at)}</small></div>
        <span className={'pl2 ' + c}>{l}</span>
        <button className="vb2" onClick={() => nav('/chats?t=' + t.id)}>View</button>
      </div>
    )
  })
}

const SAMPLE_ENQ = [['Today, 10:24', 'Excavator (20T)', 'ZimGold Mining', 'new', 'New'], ['Today, 08:17', 'Crusher Spare Parts', 'Masvingo Minerals', 'prog', 'In Progress'], ['Yesterday, 16:45', 'Generator 500kVA', 'Ridgeway Contractors', 'sent', 'Quote Sent'], ['Yesterday, 12:32', 'Drilling Rig', 'Ngezi Mining', 'new', 'New'], ['16 Oct, 14:20', 'Site Maintenance', 'Hwange Resources', 'prog', 'In Progress']]

function greet() {
  const hr = new Date().getHours()
  return hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'
}

// Supplier dashboard (prototype dashSup).
function Supplier({ d, me, profile, nav }) {
  const live = d.mine.filter((x) => isLive(x.it))
  const smp = !live.length && !d.enq.length
  const S = smp ? [12, 8, 5, 342] : [live.length, d.enq.length, d.nreq, '–']
  const U = smp ? ['2 new this week', '3 more than last week', '2 pending', '18% this week'] : ['live now', 'from buyers', 'open buyer requests', 'not tracked yet']
  const IC = ['doc', 'mail', 'clip', 'eye'], LB = ['Active Listings', 'New Enquiries', 'Quotation Requests', 'Profile Views']
  return <>
    {smp && <div className="note">Sample data is shown until you post a listing or get an enquiry.</div>}
    <div className="stg">
      {S.map((v, i) => (
        <div className="dst" key={i}><div className="ic2"><Di n={IC[i]} z={20} /></div>
          <div><small>{LB[i]}</small><div className="n">{v}</div><div className="up">{'↑'} {U[i]}</div></div></div>
      ))}
    </div>
    <Dcard t="Recent Enquiries" more onMore={() => nav('/dash?sec=enq')}>
      {smp ? SAMPLE_ENQ.map((e) => (
        <div className="er" key={e[1]}><div className="t"><b>{e[1]}</b><small>{e[2]} {'·'} {e[0]}</small></div>
          <span className={'pl2 ' + e[3]}>{e[4]}</span><button className="vb2" onClick={() => nav('/market')}>View</button></div>
      )) : <EnqRows rows={d.enq} me={me} people={d.people} nav={nav} limit={5} />}
    </Dcard>
    <Dcard t="Your Listings Performance" more onMore={() => nav('/dash?sec=an')}><MiniViews me={me} /></Dcard>
    <Dcard t="Popular Categories">
      <div className="dcat">{[['c1', 'Mining Equipment', '42 views'], ['c2', 'Crushing Equipment', '17 views'], ['c3', 'Processing Equipment', '17 views'], ['c4', 'Services', '12 views']].map((c) => (
        <div key={c[0]}><img src={'/img/' + c[0] + '.jpg'} alt="" /><span><b>{c[1]}</b>{c[2]}</span></div>
      ))}</div>
    </Dcard>
    <div className="dc dpr">
      <div className="ph" style={{ backgroundImage: 'linear-gradient(transparent 30%,var(--card)),url(/img/promo.jpg)' }} />
      <div className="dpb"><h4>Grow your business on OreLink</h4><p>Upgrade to a Professional or Enterprise plan for more visibility, better tools and higher enquiry limits.</p>
        <button className="gb" onClick={() => nav('/sub')}>View Plans</button></div>
    </div>
    <Dcard t="Quick Actions">
      {[['clip', 'Deal desk', '/dash?sec=deals'], ['doc', 'Add New Listing', '/post'], ['clip', 'Post a Requirement', '/post?type=min'], ['edit', 'Update Business Profile', '/me'], ['chart', 'View Analytics', '/dash?sec=an']].map((q) => (
        <button className="dqa" key={q[1]} onClick={() => nav(q[2])}><span className="b"><Di n={q[0]} /></span>{q[1]}</button>
      ))}
    </Dcard>
  </>
}

const T6 = [['Mining Equipment', '/market?mkt=eq'], ['Spare Parts', '/market?mkt=svc&cat=3'], ['Minerals', '/market?mkt=min'], ['Processing', '/market?mkt=svc&cat=1'], ['Contractors', '/market?mkt=svc&cat=0'], ['Services', '/market?mkt=svc']]
const SAMPLE_NEWS = [['Gold price up 2.4% this week', 'Gold prices have risen due to increased global demand...'], ['New suppliers added in Zimbabwe', '5 new verified suppliers have joined OreLink...'], ['Processing capacity expansion', 'New milling facility now operational in Masvingo...']]
const SAMPLE_REQ = [['Excavator (20T)', 'Open', 'o', 'Posted 2 days ago • 5 quotes'], ['Gold Processing Services', 'Open', 'o', 'Posted 4 days ago • 3 quotes'], ['Drill Rig Rental', 'In Progress', 'p2', 'Posted 6 days ago • 7 quotes'], ['Crusher Spare Parts', 'Closed', 'c', 'Posted 1 week ago • 6 quotes']]

// Buyer dashboard (prototype dashBuy).
function Buyer({ d, profile, nav }) {
  const { feed } = useFeed()
  const [q, setQ] = useState('')
  const nw = feed.filter((x) => x.type === 'news').slice(0, 3)
  const search = () => nav('/market?q=' + encodeURIComponent(q.trim()))
  return <>
    <div className="dsr"><Di n="search" />
      <input placeholder="Search equipment, suppliers, services or minerals..." value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
      <button className="gb" style={{ padding: '9px 14px' }} onClick={search}>Search</button></div>
    <div className="dtg">{T6.map((t, i) => <button key={t[0]} onClick={() => nav(t[1])}><img src={'/img/t' + (i + 1) + '.jpg'} alt="" />{t[0]}</button>)}</div>

    <Dcard t="Featured Suppliers" more onMore={() => nav('/market')}>
      {d.featured.length ? <div className="dsl">{d.featured.map((o, i) => (
        <div className="dsp" key={o.id}>
          <img className="p" src={'/img/s' + (i % 4 + 1) + '.jpg'} alt="" />
          <b>{o.name}</b>
          <div className="m"><span style={{ color: '#f0a92b' }}>{'★'}</span> {o.rating} <span className="ok">{'✓'} Verified</span></div>
          <div className="m">{o.cat || o.plan || 'Mining supplier'}</div>
          <div className="m"><Di n="pin" z={11} /> {o.district || 'Zimbabwe'}</div>
          <button onClick={() => nav('/seller?id=' + o.id)}>View Profile</button>
        </div>
      ))}</div> : <div className="note">No verified suppliers yet.</div>}
    </Dcard>

    <Dcard t="Latest Market Updates" more onMore={() => nav('/news')}>
      {nw.length ? nw.map((x, i) => (
        <div className="dnw" key={x.id}><img src={x.img_path ? mediaUrl(x.img_path) : '/img/n' + (i % 3 + 1) + '.jpg'} alt="" />
          <div><b>{x.title}</b><small>{new Date(x.created_at).toLocaleDateString()}</small><p>{String(x.body || '').slice(0, 70)}</p></div></div>
      )) : SAMPLE_NEWS.map((x, i) => (
        <div className="dnw" key={x[0]}><img src={'/img/n' + (i + 1) + '.jpg'} alt="" /><div><b>{x[0]}</b><small>Sample</small><p>{x[1]}</p></div></div>
      ))}
    </Dcard>

    <div className="dc dpr">
      <div className="ph" style={{ backgroundImage: 'linear-gradient(transparent 20%,var(--card)),url(/img/banner.jpg)' }} />
      <div className="dpb"><h4>Need multiple quotes?</h4><p>Post a quotation request and get responses from verified suppliers.</p>
        <button className="gb" onClick={() => nav('/post?type=min')}>Create Request</button></div>
    </div>

    <Dcard t="My Recent Requests" more onMore={() => nav('/dash?sec=listings')}>
      {!d.reqs.length && <div className="sub" style={{ marginBottom: 6 }}>Sample data until you post a buyer request.</div>}
      {(d.reqs.length ? d.reqs.map((l) => {
        const op = isLive(l)
        return [l.mineral + ' (' + l.qty + ' ' + l.unit + ')', op ? 'Open' : 'Closed', op ? 'o' : 'c', 'Posted ' + ago(l.created_at) + ' • ' + (d.reqCount[l.id] || 0) + ' enquiries', () => nav('/listing?ref=listings:' + l.id)]
      }) : SAMPLE_REQ.map((x) => x.concat([() => nav('/post?type=min')]))).map((r) => (
        <button className="drq" key={r[0] + r[3]} onClick={r[4]}><span className="b"><Di n="doc" /></span>
          <span style={{ flex: 1 }}><b>{r[0]} <span className={'s ' + r[2]}>{r[1]}</span></b><small>{r[3]}</small></span><Di n="arr" /></button>
      ))}
    </Dcard>

    <Dcard t="Quick Links">
      <div className="dql">{[['heart', 'Saved listings', '/dash?sec=saved'], ['search', 'Browse market', '/market'], ['hist', 'Deal desk', '/dash?sec=deals'], ['info', 'Help & Support', '/help']].map((l) => (
        <button key={l[1]} onClick={() => nav(l[2])}><Di n={l[0]} z={22} />{l[1]}</button>
      ))}</div>
    </Dcard>
  </>
}

const DEAL = DEAL_STATE

// Dashboard (prototype dashPage + dsecPage).
export default function Dash() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const sec = qs.get('sec') || ''
  const { user, profile } = useAuth()
  const [role, setRole] = useState(null)
  const [d, setD] = useState(null)
  const me = user && user.id

  const load = useCallback(async () => {
    if (!me) return
    const since = new Date(Date.now() - LIVE_DAYS * 864e5).toISOString()
    const [l, e, s, th, nreq, ver] = await Promise.all([
      supabase.from('listings').select('*').eq('user_id', me).order('created_at', { ascending: false }),
      supabase.from('equipment').select('*').eq('user_id', me).order('created_at', { ascending: false }),
      supabase.from('services').select('*').eq('user_id', me).order('created_at', { ascending: false }),
      supabase.from('threads').select('*').or('owner.eq.' + me + ',other.eq.' + me).order('last_at', { ascending: false }),
      supabase.from('listings').select('id', { count: 'exact', head: true }).eq('kind', 'demand').eq('sold', false).neq('user_id', me).gte('created_at', since),
      supabase.from('verifications').select('user_id').order('verified_at', { ascending: false }).limit(30),
    ])
    const mine = [].concat(
      (l.data || []).map((it) => ({ it, col: 'listings' })),
      (e.data || []).map((it) => ({ it, col: 'equipment' })),
      (s.data || []).map((it) => ({ it, col: 'services' })))
    const threads = th.data || []
    const enq = threads.filter((t) => t.owner === me)
    const reqs = (l.data || []).filter((x) => x.kind === 'demand').slice(0, 4)
    const reqCount = {}
    enq.forEach((t) => { reqCount[t.item_id] = (reqCount[t.item_id] || 0) + 1 })
    const fid = (ver.data || []).map((x) => x.user_id).filter((x) => x !== me).slice(0, 6)
    const people = await loadOwners(threads.map((t) => (t.owner === me ? t.other : t.owner)).concat(fid))
    const svc = fid.length ? await supabase.from('services').select('user_id,cat').in('user_id', fid).limit(50) : { data: [] }
    const featured = fid.filter((id) => people.P[id]).map((id) => {
      const rt = people.RT[id] || []
      const o = people.P[id], sv = (svc.data || []).find((x) => x.user_id === id)
      return { ...o, cat: sv && sv.cat, rating: rt.length ? (rt.reduce((t, x) => t + (+x.stars || 0), 0) / rt.length).toFixed(1) + ' (' + rt.length + ')' : 'New' }
    })
    setD({ mine, threads, enq, nreq: nreq.count || 0, reqs, reqCount, featured, people })
  }, [me])

  useEffect(() => { load() }, [load])

  if (!d || !profile) return <SkDash />
  const r = role || (profile.role === 'buyer' ? 'buy' : 'sup')
  const back = <button className="lnk" onClick={() => nav('/dash')}>{'←'} Dashboard</button>

  if (sec === 'listings') {
    return <div className="dsh">{back}
      <h2 style={{ margin: '6px 0 2px' }}>My Listings</h2><div className="gs">Everything you have posted on OreLink.</div>
      {d.mine.length ? <div className="mg">{d.mine.map((x) => <Tile key={x.col + x.it.id} it={x.it} col={x.col} owner={profile} verified ratings={[]} />)}</div>
        : <div className="note">You have no listings yet.</div>}
      <button className="btn" onClick={() => nav('/post')}>Add new listing</button>
    </div>
  }
  if (sec === 'enq') {
    return <div className="dsh">{back}
      <h2 style={{ margin: '6px 0 2px' }}>Enquiries</h2><div className="gs">Buyers who have contacted you.</div>
      <Dcard t="All Enquiries"><EnqRows rows={d.enq} me={me} people={d.people} nav={nav} /></Dcard>
    </div>
  }
  if (sec === 'an') return <Analytics me={me} back={back} />
  if (sec === 'deals') {
    const deals = d.threads.filter((t) => t.deal && t.deal.st)
    return <div className="dsh">{back}
      <h2 style={{ margin: '6px 0 2px' }}>Deal desk</h2><div className="gs">Your deals and what is left to do.</div>
      <Dcard t="Your deals">
        {deals.length ? deals.map((t) => {
          const oid = t.owner === me ? t.other : t.owner, dl = t.deal
          return (
            <div className="er" key={t.id}>
              <div className="t"><b>{t.title}</b><small>{alias(oid, t.owner === me ? 'buyer' : 'seller')} {'·'} #OL-{code(t.id)} {'·'} {dl.price || ''}{dl.qty ? ' · ' + dl.qty : ''}</small></div>
              <span className={'pl2 ' + (dl.st === 'done' ? 'sent' : dl.st === 'declined' ? 'new' : 'prog')}>{DEAL[dl.st] || dl.st}</span>
              <button className="vb2" onClick={() => nav('/chats?t=' + t.id)}>View</button>
            </div>
          )
        }) : <div className="note">No deals yet. Open a listing and tap Start a deal.</div>}
      </Dcard>
      <div className="sub">OreLink runs each deal: agreement, assay, payment, transport and delivery. Open a deal to see where it is.</div>
    </div>
  }
  if (sec === 'saved') return <Saved me={me} back={back} />

  return (
    <div className="dsh">
      {/* Greeting first, then the Supplier/Buyer switch */}
      {r === 'sup' ? <>
        <h2>Welcome back, {(profile || {}).name || 'there'}</h2>
        <p className="gs">Here{'’'}s what{'’'}s happening with your business today.</p>
      </> : <>
        <h2>{greet()}, {((profile || {}).name || 'there').split(' ')[0]}</h2>
        <p className="gs">Find the right suppliers, equipment and services for your mining business.</p>
      </>}
      <div className="dr2">
        <button className={r === 'sup' ? 'on' : ''} onClick={() => setRole('sup')}>Supplier dashboard</button>
        <button className={r === 'buy' ? 'on' : ''} onClick={() => setRole('buy')}>Buyer dashboard</button>
      </div>
      {r === 'sup' ? <Supplier d={d} me={me} profile={profile} nav={nav} /> : <Buyer d={d} profile={profile} nav={nav} />}
    </div>
  )
}

// Saved listings (kept on this device).
function Saved({ me, back }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    let refs = []
    try { refs = JSON.parse(localStorage.getItem('sv_' + me) || '[]') } catch (e) {}
    const by = {}
    refs.forEach((r) => { const [c, id] = r.split(':'); (by[c] = by[c] || []).push(id) })
    Promise.all(Object.keys(by).map((c) => supabase.from(c).select('*').in('id', by[c]).then((x) => (x.data || []).map((it) => ({ it, col: c })))))
      .then(async (parts) => {
        const all = [].concat(...parts)
        const own = await loadOwners(all.map((x) => x.it.user_id))
        if (live) setRows({ all, own })
      })
    return () => { live = false }
  }, [me])
  return <div className="dsh">{back}
    <h2 style={{ margin: '6px 0 2px' }}>Saved listings</h2><div className="gs">Listings you saved on this device.</div>
    {!rows ? <SkRows n={4} /> : rows.all.length
      ? <div className="mg">{rows.all.map((x) => <Tile key={x.col + x.it.id} it={x.it} col={x.col} owner={rows.own.P[x.it.user_id]} verified={rows.own.V.has(x.it.user_id)} ratings={rows.own.RT[x.it.user_id]} />)}</div>
      : <div className="note">Nothing saved yet. Tap Save on a listing to keep it here.</div>}
  </div>
}

