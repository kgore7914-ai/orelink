'use client'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { loadOwners, isLive } from '../../lib/market.js'
import { kycLabel } from '../../lib/kyc.js'
import Badge from '../Badge.jsx'
import { alias } from '../../lib/deal.js'
import Tile from '../market/Tile.jsx'
import { Lock } from './Market.jsx'
import { SkProfile } from '../Loader.jsx'

const REASONS = ['Scam or fake listing', 'Wrong or misleading information', 'Abusive behaviour', 'Other']

// Member profile (prototype sellerPage): badge, verification, reviews, live listings.
export default function Seller() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const id = qs.get('id') || ''
  const { user, isV } = useAuth()
  const [d, setD] = useState(null)
  const [rep, setRep] = useState(false)
  const [repF, setRepF] = useState({ r: REASONS[0], n: '' })
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [own, v, rt, l, e, s, b] = await Promise.all([
      loadOwners([id]),
      supabase.from('verifications').select('*').eq('user_id', id).maybeSingle(),
      supabase.from('ratings').select('*').eq('to_user', id).order('created_at', { ascending: false }),
      supabase.from('listings').select('*').eq('user_id', id).eq('sold', false).order('created_at', { ascending: false }),
      supabase.from('equipment').select('*').eq('user_id', id).eq('sold', false).order('created_at', { ascending: false }),
      supabase.from('services').select('*').eq('user_id', id).eq('sold', false).order('created_at', { ascending: false }),
      user ? supabase.from('blocks').select('blocked').eq('blocker', user.id).eq('blocked', id) : Promise.resolve({ data: [] }),
    ])
    const its = [].concat((l.data || []).map((it) => ({ it, col: 'listings' })), (e.data || []).map((it) => ({ it, col: 'equipment' })), (s.data || []).map((it) => ({ it, col: 'services' })))
      .filter((x) => isLive(x.it))
    setD({ p: own.P[id] || null, v: v.data, rt: rt.data || [], its, blocked: !!(b.data && b.data.length) })
  }, [id, user])

  useEffect(() => { load() }, [load])

  const back = <button className="lnk" onClick={() => (window.history.length > 1 ? window.history.back() : nav('/market'))}>{'←'} Back</button>
  if (!d) return <div className="pgn">{back}<SkProfile /></div>
  if (!d.p) return <div className="pgn">{back}<div className="note">This member could not be found.</div></div>
  const { p, v, rt, its } = d
  const avg = rt.length ? rt.reduce((t, x) => t + (+x.stars || 0), 0) / rt.length : 0
  const mine = user && user.id === id

  async function sendReport() {
    const { error } = await supabase.from('reports').insert({ against: id, reporter: user.id, reason: repF.r, details: repF.n })
    setRep(false); setMsg(error ? 'Could not send the report: ' + error.message : 'Thanks. The OreLink team will review your report.')
  }
  async function toggleBlock() {
    if (d.blocked) await supabase.from('blocks').delete().eq('blocker', user.id).eq('blocked', id)
    else await supabase.from('blocks').insert({ blocker: user.id, blocked: id })
    load()
  }

  return (
    <div className="pgw">
      {back}
      <div className="pg2">
        <div>
          <div className="card">
            <div className="big">{id === (user && user.id) ? (p.name || 'You') : alias(id, p.role === 'buyer' ? 'buyer' : 'seller')}</div>
            <div style={{ margin: '6px 0' }}><Badge status={v ? 'verified' : 'unverified'} /></div>
            <div className="sub">{p.role === 'buyer' ? 'Buyer' : 'Miner / seller'}{p.district ? ' · ' + p.district : ''}</div>
            <div className="sub">Active listings: {its.length}</div>
          </div>
          <div className="card">
            <div className="big">Verification</div>
            {v ? <>
              <div className="sub">Verified by the OreLink team on {new Date(v.verified_at).toLocaleDateString()}.</div>
              {v.docs && v.docs.length > 0 && <><div className="sub" style={{ marginTop: 6 }}>Documents checked:</div>
                {v.docs.map((x) => <div key={x}>{'✓'} {(kycLabel(x, p) || [x])[0]}</div>)}</>}
            </> : <div className="sub">Not verified yet. Take extra care before dealing.</div>}
            <div className="sub" style={{ marginTop: 8 }}>Documents are checked by our team and are not shown in the app.</div>
          </div>
        </div>
        <div>
          <div className="card">
            <div className="big">Reviews</div>
            {rt.length ? <>
              <div style={{ margin: '4px 0 8px' }}>{[1, 2, 3, 4, 5].map((n) => <span key={n} style={{ color: n <= Math.round(avg) ? 'var(--ac)' : '#4a505a' }}>{'★'}</span>)} <b>{avg.toFixed(1)}</b> <span className="sub">({rt.length} {rt.length === 1 ? 'review' : 'reviews'})</span></div>
              {rt.slice(0, 10).map((r) => (
                <div key={r.thread_id + r.from_user} style={{ borderTop: '1px solid var(--bd)', padding: '8px 0' }}>
                  <div style={{ color: 'var(--ac)' }}>{'★'.repeat(r.stars)}</div>
                  {r.tags && r.tags.length > 0 && <div className="sub">{r.tags.join(' · ')}</div>}
                  {r.body && <div>{r.body}</div>}
                  <div className="sub" style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString()}</div>
                </div>
              ))}
            </> : <div className="sub">No reviews yet. Reviews appear after completed deals.</div>}
          </div>
          {msg && <div className="note" style={{ borderColor: 'var(--ac)' }}>{msg}</div>}
          {mine ? <div className="note">This is your own profile.</div> : isV ? (
            <div className="row" style={{ gap: 8 }}>
              <button className="btn g" onClick={() => setRep(!rep)}>Report this member</button>
              <button className="btn g" onClick={toggleBlock}>{d.blocked ? 'Unblock' : 'Block'}</button>
            </div>
          ) : <Lock />}
          {rep && (
            <div className="card" style={{ borderColor: 'var(--ac)' }}>
              <div className="big">Report this member</div>
              <label>Reason</label>
              <select value={repF.r} onChange={(e) => setRepF({ ...repF, r: e.target.value })}>{REASONS.map((x) => <option key={x}>{x}</option>)}</select>
              <label>Details</label><textarea rows={2} value={repF.n} onChange={(e) => setRepF({ ...repF, n: e.target.value })} />
              <button className="btn" onClick={sendReport}>Send report</button>
              <button className="btn g" onClick={() => setRep(false)}>Cancel</button>
            </div>
          )}
        </div>
      </div>
      <div className="big" style={{ margin: '16px 0 4px' }}>Listings</div>
      {its.length ? <div className="mg">{its.map((x) => <Tile key={x.col + x.it.id} it={x.it} col={x.col} owner={p} verified={!!v} ratings={rt} />)}</div>
        : <div className="note">No active listings.</div>}
    </div>
  )
}
