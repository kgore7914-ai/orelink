'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { kycReq } from '../../lib/util.js'
import { kycLabel, signedUrls, verWa, WHY, ID_TYPES } from '../../lib/kyc.js'
import { Kst, Kthumb } from './VerCentre.jsx'
import Checks from '../verify/Checks.jsx'
import Badge from '../Badge.jsx'
import AdminDeals from '../admin/AdminDeals.jsx'
import AdminContent from '../admin/AdminContent.jsx'
import AdminOverview from '../admin/AdminOverview.jsx'
import { useNavigate } from '../../lib/nav.js'
import { Logo } from '../Header.jsx'
import { SkDash } from '../Loader.jsx'

// Admin dashboard (approved design "OreLink – Admin dashboard"): its own menu with
// Overview, Content, Verifications, Reports, Deal desk, Members and Prices.
export default function Admin() {
  const { user, isAdmin, profile } = useAuth()
  const [d, setD] = useState(null)
  const [msg, setMsg] = useState('')
  const [why, setWhy] = useState({})
  const [busy, setBusy] = useState('')
  const [sec, setSec] = useState('overview')
  const [cnt, setCnt] = useState({})
  const [more, setMore] = useState(false)
  const [members, setMembers] = useState(null)
  const nav = useNavigate()

  const load = useCallback(async () => {
    const [k, kd, v, s, r] = await Promise.all([
      supabase.from('kyc').select('*').eq('submitted', true).order('submitted_at', { ascending: true }),
      supabase.from('kyc_docs').select('*'),
      supabase.from('verifications').select('*').order('verified_at', { ascending: false }),
      supabase.from('suspensions').select('*'),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
    ])
    const err = [k, kd, v, s, r].find((x) => x.error)
    if (err) { setMsg('Could not load: ' + err.error.message); setD({ kyc: [], docs: [], ver: [], sus: [], rep: [], P: {}, C: {}, urls: {} }); return }
    const ids = new Set()
    k.data.forEach((x) => ids.add(x.user_id)); v.data.forEach((x) => ids.add(x.user_id))
    r.data.forEach((x) => { ids.add(x.against); ids.add(x.reporter) })
    const idl = Array.from(ids)
    const [p, c] = idl.length ? await Promise.all([
      supabase.from('profiles').select('*').in('id', idl),
      supabase.from('contacts').select('*').in('user_id', idl),
    ]) : [{ data: [] }, { data: [] }]
    const P = {}, C = {}
    ;(p.data || []).forEach((x) => { P[x.id] = x })
    ;(c.data || []).forEach((x) => { C[x.user_id] = x })
    const verified = new Set(v.data.map((x) => x.user_id))
    const pendIds = new Set(k.data.filter((x) => !verified.has(x.user_id)).map((x) => x.user_id))
    const docs = kd.data.filter((x) => pendIds.has(x.user_id))
    const urls = await signedUrls(docs.map((x) => x.path))
    const pids = Array.from(pendIds)
    const pay = pids.length ? await supabase.from('payments').select('*').in('user_id', pids).eq('paid', true) : { data: [] }
    const PAY = {}
    ;(pay.data || []).forEach((x) => { PAY[x.user_id] = x })
    setD({ kyc: k.data, docs, ver: v.data, sus: s.data, rep: r.data, P, C, urls, verified, PAY })
  }, [])

  useEffect(() => { if (isAdmin) load() }, [isAdmin, load])
  useEffect(() => {
    if (!isAdmin) return
    supabase.from('profiles').select('id', { count: 'exact', head: true }).then((r) => setMembers(r.count ?? null))
    Promise.all(['listings', 'equipment', 'services'].map((t) => supabase.from(t).select('id', { count: 'exact', head: true }).eq('sold', false)))
      .then((rs) => setCnt((c) => ({ ...c, live: rs.reduce((a, r) => a + (r.count || 0), 0) })))
  }, [isAdmin])

  if (!isAdmin) return <div className="pgn"><h2 style={{ margin: '10px 0' }}>Admin review</h2><div className="note">Only the OreLink team can open this page.</div></div>
  if (!d) return <SkDash />

  const S = new Set(d.sus.map((x) => x.user_id))
  const pend = d.kyc.filter((x) => !d.verified.has(x.user_id))
  const docsOf = (i) => { const o = {}; d.docs.filter((x) => x.user_id === i).forEach((x) => { o[x.doc_key] = x }); return o }

  async function act(key, fn, done) {
    setBusy(key); setMsg('')
    const { error } = await fn()
    setBusy('')
    if (error) { setMsg('Something went wrong: ' + error.message); return }
    if (done) setMsg(done)
    load()
  }

  const reviewDoc = (i, key, st) => act(i + key + st, () => supabase.from('kyc_docs').update({
    status: st, reason: st === 'rej' ? (why[i + key] || WHY[0]) : null, reviewed_by: user.id, reviewed_at: new Date().toISOString(),
  }).eq('user_id', i).eq('doc_key', key))

  function approve(i, k) {
    const dd = docsOf(i), rq = kycReq(d.P[i], k.id_type || 'nid')
    if (!rq.every((x) => dd[x] && dd[x].status === 'ok')) { setMsg('Accept every required document first'); return }
    act('ap' + i, () => supabase.from('verifications').insert({ user_id: i, docs: rq, method: 'documents', verified_by: user.id }),
      'Approved. Tap Send WhatsApp under Verified members to send them the congratulations message.')
  }
  const sendBack = (i) => act('sb' + i, () => supabase.from('kyc').update({ submitted: false }).eq('user_id', i), 'Sent back. The member can change their documents and submit again.')
  const revoke = (i) => act('rv' + i, () => supabase.from('verifications').delete().eq('user_id', i))
  const suspend = (i) => act('su' + i, () => supabase.from('suspensions').insert({ user_id: i, suspended_by: user.id }))
  const unsuspend = (i) => act('us' + i, () => supabase.from('suspensions').delete().eq('user_id', i))
  const dismiss = (id) => act('ds' + id, () => supabase.from('reports').delete().eq('id', id))

  const st = (i) => (d.verified.has(i) ? 'verified' : pend.some((x) => x.user_id === i) ? 'pending' : 'unverified')
  const idName = (t) => (ID_TYPES.find((x) => x[0] === t) || ID_TYPES[0])[1]

  const SECS = [
    ['overview', 'Overview', 'grid'], ['content', 'Content', 'list'], ['verify', 'Verifications', 'shield', pend.length],
    ['reports', 'Reports', 'flag', d.rep.length], ['deals', 'Deal desk', 'deal'], ['members', 'Members', 'people'], ['prices', 'Prices', 'chart'],
  ]
  const IC = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    list: <path d="M4 5h16M4 12h16M4 19h10" />, shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />, flag: <path d="M5 21V4h11l-2 4 2 4H5" />,
    deal: <path d="M7 11l5-5 5 5M12 6v12" />, people: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5M16 4.5a3.5 3.5 0 0 1 0 7M21 20c-.5-2.5-1.8-4-3.5-4.6" /></>,
    chart: <path d="M4 17l5-6 4 3 7-8" />, back: <path d="M15 6l-6 6 6 6" />, more: <path d="M4 6h16M4 12h16M4 18h16" />,
  }
  const Ic = ({ k }) => <svg viewBox="0 0 24 24" aria-hidden="true">{IC[k]}</svg>
  const go = (k) => { setMore(false); if (k === 'prices') { nav('/prices'); return } setSec(k); if (typeof window !== 'undefined') window.scrollTo(0, 0) }
  const side = (
    <aside className="admx-sb" aria-label="Admin menu">
      <Logo className="admx-logo" />
      <div className="admx-sbh">ADMIN</div>
      {SECS.map(([k, t, ic, n]) => (
        <button key={k} className={'admx-si' + (sec === k ? ' on' : '')} onClick={() => go(k)}><Ic k={ic} />{t}{n ? <span className="admx-ct">{n}</span> : null}</button>
      ))}
      <div className="admx-sbh">APP</div>
      <button className="admx-si" onClick={() => nav('/')}><Ic k="back" />Back to OreLink</button>
    </aside>
  )
  const PN = [['overview', 'Overview', 'grid'], ['content', 'Content', 'list'], ['verify', 'Verify', 'shield', pend.length]]
  const phone = (
    <>
      <div className="admx-pt"><Logo className="admx-plogo" /><span className="admx-pill">ADMIN</span></div>
      <div className="admx-pn" role="navigation" aria-label="Admin">
        {PN.map(([k, t, ic, n]) => <button key={k} className={sec === k ? 'on' : ''} onClick={() => go(k)}><Ic k={ic} />{t}{n ? <i>{n}</i> : null}</button>)}
        <button className={more || !PN.some((x) => x[0] === sec) ? 'on' : ''} onClick={() => setMore(!more)}><Ic k="more" />More{d.rep.length ? <i>{d.rep.length}</i> : null}</button>
      </div>
      {more && <><div className="adc-scrim" onClick={() => setMore(false)} /><div className="admx-more">
        {SECS.filter((x) => !PN.some((y) => y[0] === x[0])).map(([k, t, ic, n]) => <button key={k} className={'admx-si' + (sec === k ? ' on' : '')} onClick={() => go(k)}><Ic k={ic} />{t}{n ? <span className="admx-ct">{n}</span> : null}</button>)}
        <button className="admx-si" onClick={() => nav('/')}><Ic k="back" />Back to OreLink</button>
      </div></>}
    </>
  )
  const stat = (t, v, al, k) => <button className={'admx-st' + (al && v ? ' al' : '')} onClick={() => k && go(k)}><span>{t}</span><b>{v ?? '—'}</b></button>
  const stats = (
    <div className="admx-stats">
      {stat('Members', members)}{stat('To verify', pend.length, 1, 'verify')}{stat('Reports', d.rep.length, 1, 'reports')}
      {stat('Live listings', cnt.live, 0, 'content')}{stat('News', cnt.news, 0, 'content')}{stat('Events', cnt.events, 0, 'content')}
    </div>
  )
  const top = (t, sub, btn) => <div className="admx-top"><div><h1>{t}</h1>{sub && <div className="admx-sub">{sub}</div>}</div>{btn}</div>
  const wrap = (body) => <div className="admx">{side}{phone}<main className="admx-main">{body}</main></div>
  const refresh = <button className="admx-o" onClick={load}>Refresh</button>

  if (sec === 'overview') {
    const nm = (profile && (profile.first_name || (profile.name || '').split(' ')[0])) || ''
    return wrap(<AdminOverview name={nm} go={go} onRefreshCounts={load} />)
  }
  if (sec === 'content') return wrap(<AdminContent stats={stats} onCounts={(c) => setCnt((x) => ({ ...x, news: c.news, events: c.events, live: c.live ?? x.live }))} />)
  if (sec === 'deals') return wrap(<>{top('Deal desk', 'Deals OreLink is helping members close.')}<AdminDeals /></>)
  return wrap(
    <>
      {top(sec === 'verify' ? 'Verifications' : sec === 'reports' ? 'Reports' : 'Members', sec === 'verify' ? 'Check documents and approve members.' : sec === 'reports' ? 'Suspend members or dismiss reports.' : 'Verified members. Send the welcome message or revoke.', refresh)}
      {msg && <div className="note" style={{ borderColor: 'var(--ac)' }}>{msg}</div>}
      {sec === 'reports' && !d.rep.length && <div className="note">No open reports.</div>}
      {sec === 'reports' && d.rep.length > 0 && <>
        {d.rep.map((x) => {
          const p = d.P[x.against] || {}
          return (
            <div className="card" key={x.id}>
              <div className="big">{p.name || 'Member'} <Badge status={st(x.against)} /></div>
              <div className="sub">{x.reason}{x.details ? ' · ' + x.details : ''}</div>
              <div className="sub">Reported by {(d.P[x.reporter] || {}).name || 'a member'} {'·'} {new Date(x.created_at).toLocaleDateString()}</div>
              <div className="row" style={{ marginTop: 8, justifyContent: 'flex-start', gap: 8 }}>
                {S.has(x.against)
                  ? <button className="btn s g" onClick={() => unsuspend(x.against)}>Unsuspend</button>
                  : <button className="btn s" onClick={() => suspend(x.against)}>Suspend</button>}
                <button className="btn s g" onClick={() => dismiss(x.id)}>Dismiss</button>
              </div>
            </div>
          )
        })}
      </>}

      {sec === 'verify' && (pend.length ? pend.map((k) => {
        const i = k.user_id, p = d.P[i] || {}, c = d.C[i] || {}, dd = docsOf(i)
        const req = kycReq(p, k.id_type || 'nid')
        const all = req.every((x) => dd[x] && dd[x].status === 'ok')
        const keys = req.concat(['biz2']).filter((x) => dd[x])
        const missing = req.filter((x) => !dd[x])
        const det = k.details || {}
        return (
          <div className="card" key={i}>
            <div className="row"><span className="big">{p.name || 'Member'}</span><span className="tag">{p.role}</span></div>
            <div className="sub">{[p.district, c.phone, c.email, 'ID type: ' + idName(k.id_type)].filter(Boolean).join(' · ')}</div>
            {d.PAY[i]
              ? <div className="sub" style={{ color: '#2ea043' }}>✓ Paid USD {Number(d.PAY[i].amount).toFixed(2)} via {d.PAY[i].method === 'web' ? 'Paynow' : d.PAY[i].method} · Paynow ref {d.PAY[i].paynow_ref || d.PAY[i].reference} · {new Date(d.PAY[i].paid_at || d.PAY[i].updated_at).toLocaleDateString()}</div>
              : <div className="sub" style={{ color: '#e5534b' }}>⚠ No Paynow payment found. Reference given: {k.pay_ref || '-'}. Check it before approving.</div>}
            {k.details && <div className="sub">Born {det.dob} {'·'} {det.cit} {'·'} ID from {det.idc} {'·'} {det.adr}, {det.town}{det.prov ? ', ' + det.prov : ''}</div>}
            <div className="kgrid">
              {keys.map((key) => {
                const doc = dd[key], lb = kycLabel(key, p)
                return (
                  <div className="kd" key={key}>
                    <div className="row"><b>{lb[0]}</b><Kst d={doc} /></div>
                    {doc.status === 'rej' && doc.reason && <div className="sub">Reason: {doc.reason}</div>}
                    <Kthumb d={doc} url={d.urls[doc.path]} />
                    <Checks c={doc.checks} admin />
                    <div className="row" style={{ gap: 8, marginTop: 8 }}>
                      <button className="btn s" disabled={!!busy} onClick={() => reviewDoc(i, key, 'ok')}>Accept</button>
                      <select style={{ flex: 1, margin: 0 }} value={why[i + key] || WHY[0]} onChange={(e) => setWhy({ ...why, [i + key]: e.target.value })}>
                        {WHY.map((w) => <option key={w}>{w}</option>)}
                      </select>
                      <button className="btn s g" disabled={!!busy} onClick={() => reviewDoc(i, key, 'rej')}>Reject</button>
                    </div>
                  </div>
                )
              })}
            </div>
            {missing.length > 0 && <div className="warn">Missing: {missing.map((x) => kycLabel(x, p)[0]).join(', ')}</div>}
            <div className="row" style={{ marginTop: 8, justifyContent: 'flex-start', gap: 8 }}>
              <button className="btn s" disabled={!all || !!busy} onClick={() => approve(i, k)}>Approve member</button>
              <button className="btn s g" disabled={!!busy} onClick={() => sendBack(i)}>Send back</button>
            </div>
            {!all && <div className="sub">Accept every required document to approve.</div>}
          </div>
        )
      }) : <div className="note">No verification requests yet.</div>)}

      {sec === 'members' && <div className="big" style={{ marginTop: 4 }}>Verified members</div>}
      {sec === 'members' && (d.ver.length ? d.ver.map((v) => {
        const p = d.P[v.user_id] || {}, wa = verWa(p, d.C[v.user_id])
        return (
          <div className="card row" key={v.user_id}>
            <span>{p.name || v.user_id}{S.has(v.user_id) ? ' (suspended)' : ''}</span>
            <span style={{ display: 'flex', gap: 6 }}>
              {wa && <a className="btn s" style={{ textDecoration: 'none', display: 'inline-block' }} href={wa} target="_blank" rel="noopener noreferrer">Send WhatsApp</a>}
              {v.user_id !== user.id && <button className="btn s g" onClick={() => revoke(v.user_id)}>Revoke</button>}
            </span>
          </div>
        )
      }) : <div className="note">None yet.</div>)}
    </>
  )
}
