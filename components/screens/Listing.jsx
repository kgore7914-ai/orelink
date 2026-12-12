'use client'
import Seal from '../Seal.jsx'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { DISTRICTS } from '../../lib/constants.js'
import { imgOf, titleOf, flags, hasLicence, ratingText, distTxt, ago, loadOwners, savedList, toggleSaved } from '../../lib/market.js'
import { Lock } from './Market.jsx'
import { Legal, FuelLegal } from './Post.jsx'
import MapCard from '../market/MapCard.jsx'
import { startChat } from '../../lib/chat.js'
import { alias, code } from '../../lib/deal.js'
import { SkListing } from '../Loader.jsx'

const SCOPE = { local: 'Local trade', intl: 'International trade', both: 'Local and international' }
const REASONS = ['Scam or fake listing', 'Wrong or misleading information', 'Abusive behaviour', 'Other']

function Row({ k, v }) { return v ? <div className="dr2"><span>{k}</span><b>{v}</b></div> : null }

function DetailRows({ it, col }) {
  const lic = hasLicence(it) ? it.lic_type + (it.lic_no ? ' · No. ' + it.lic_no : '') : 'None shown'
  if (col === 'listings' && it.fuel) return <>
    <Row k="Type" v={it.mineral} /><Row k="Quantity" v={it.qty + ' ' + (it.unit || '')} /><Row k="Specification" v={it.grade || 'Not given'} />
    <Row k="Price per unit" v={it.price || 'Not given'} /><Row k="Deal" v={it.kind === 'demand' ? 'Buyer request' : 'For sale'} />
    <Row k="Delivery area" v={it.district} /><Row k="Licence" v={lic} />
  </>
  if (col === 'listings') return <>
    <Row k="Mineral" v={it.mineral} /><Row k="Quantity" v={it.qty + ' ' + (it.unit || '')} /><Row k="Grade" v={it.grade || 'Not given'} />
    <Row k="Assay" v={it.assay === 'yes' ? 'Report available' : 'Not assayed'} /><Row k="Price per unit" v={it.price || 'Not given'} />
    <Row k="Type" v={it.kind === 'demand' ? 'Buyer request' : 'For sale'} /><Row k="Licence" v={lic} />
  </>
  if (col === 'equipment') return <><Row k="Category" v={it.cat} /><Row k={it.mine ? 'Status' : 'Condition'} v={it.cond} /><Row k="Price" v={it.price} /></>
  return <><Row k="Category" v={it.cat} /><Row k="Type" v={it.sub} /><Row k="Price" v={it.price} /></>
}

// Listing page (prototype detailPage).
export default function Listing() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const ref = qs.get('ref') || ''
  const [col, id] = ref.split(':')
  const { user, profile, isV, isAdmin } = useAuth()
  const [st, setSt] = useState(null)
  const [saved, setSaved] = useState([])
  const [rep, setRep] = useState(false)
  const [repF, setRepF] = useState({ r: REASONS[0], n: '' })
  const [msg, setMsg] = useState('')
  const [edit, setEdit] = useState(null)
  const [blocked, setBlocked] = useState(false)
  const [first, setFirst] = useState('Hi, is this still available?')
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    if (!['listings', 'equipment', 'services'].includes(col) || !id) { setSt({ it: null }); return }
    const { data: it } = await supabase.from(col).select('*').eq('id', id).maybeSingle()
    // count the view for the owner's Analytics (once a day per member; owners don't count)
    if (it && user && it.user_id !== user.id) supabase.rpc('record_view', { t: col, i: id }).then(() => {}, () => {})
    if (!it) { setSt({ it: null }); return }
    const own = await loadOwners([it.user_id])
    const b = user ? await supabase.from('blocks').select('blocked').eq('blocker', user.id).eq('blocked', it.user_id) : { data: [] }
    setBlocked(!!(b.data && b.data.length))
    setSt({ it, o: own.P[it.user_id] || {}, ver: own.V.has(it.user_id), rs: own.RT[it.user_id] || [] })
  }, [col, id, user])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (user) setSaved(savedList(user.id)) }, [user])

  const back = <button className="lnk" onClick={() => (window.history.length > 1 ? window.history.back() : nav('/market'))}>{'←'} Back</button>
  if (!st) return <div className="pgn">{back}<SkListing /></div>
  if (!st.it) return <div className="pgn">{back}<div className="note">This listing is no longer available.</div></div>

  const { it, o, ver, rs } = st
  const mine = user && it.user_id === user.id
  const title = titleOf(it, col)
  const isSaved = saved.indexOf(ref) > -1
  const avg = rs.length ? rs.reduce((t, x) => t + (+x.stars || 0), 0) / rs.length : 0
  const ini = code(it.user_id).slice(0, 2)
  const jn = o.created_at ? new Date(o.created_at).getFullYear() : ''
  const f = flags(it, col, ver)
  const shareUrl = typeof window !== 'undefined' ? window.location.href : ''
  const wa = 'https://wa.me/?text=' + encodeURIComponent(title + ' on OreLink: ' + shareUrl)

  async function message() {
    setSending(true)
    try {
      const tid = await startChat(user, col, it, title)
      nav('/chats?t=' + tid)
    } catch (x) {
      setMsg('Could not start the deal: ' + (x.message || x))
      setSending(false)
    }
  }
  async function upd(patch, done) {
    const { error } = await supabase.from(col).update({ ...patch, updated_at: new Date().toISOString() }).eq('id', it.id)
    if (error) { setMsg('Could not save: ' + error.message); return }
    setMsg(done || ''); load()
  }
  async function remove() {
    if (!window.confirm('Remove this listing? This cannot be undone.')) return
    const { error } = await supabase.from(col).delete().eq('id', it.id)
    if (error) { setMsg('Could not remove: ' + error.message); return }
    nav('/market')
  }
  async function sendReport() {
    const { error } = await supabase.from('reports').insert({ against: it.user_id, reporter: user.id, reason: repF.r, details: repF.n })
    setRep(false)
    setMsg(error ? 'Could not send the report: ' + error.message : 'Thanks. The OreLink team will review your report.')
  }
  async function toggleBlock() {
    if (blocked) await supabase.from('blocks').delete().eq('blocker', user.id).eq('blocked', it.user_id)
    else { await supabase.from('blocks').insert({ blocker: user.id, blocked: it.user_id }); nav('/market'); return }
    load()
  }
  function startEdit() {
    setEdit(col === 'listings'
      ? { qty: it.qty || '', grade: it.grade || '', price: it.price || '', notes: it.notes || '', district: it.district }
      : { title: it.title || '', price: it.price || '', notes: it.notes || '', district: it.district })
  }
  async function saveEdit() {
    const p = { ...edit }
    if (col === 'listings') p.qty = +p.qty || null
    await upd(p, 'Saved ✓'); setEdit(null)
  }

  return (
    <div className="lst">
      {back}
      <div className="lst-main">
        <img className="ph lst-img" src={imgOf(it, col)} alt="" />
        <div style={{ marginTop: 12 }}>
          <div className="big" style={{ fontSize: 24 }}>{title}</div>
          <div style={{ fontSize: 20, margin: '4px 0' }}>{it.price || 'Price on request'}
            {col === 'listings' && <span className="sub"> {'·'} {it.qty} {it.unit}</span>}</div>
          <div className="sub">{'📍'} {it.district}, Zimbabwe {'·'} Posted {ago(it.created_at)}{profile ? distTxt(it, profile.district) : ''}</div>
          {it.sold && <div className="note">This listing is marked as sold.</div>}
        </div>

        {!mine && (isV ? (
          <div className="card" style={{ marginTop: 14 }}>
            <b>Start a deal</b>
            <div className="sub" style={{ marginTop: 4 }}>OreLink runs the deal for you: ask set questions, make an offer with + and −, sign the agreement, and OreLink handles the assay, payment and transport. Names and numbers stay private.</div>
            <button className="btn" onClick={message} disabled={sending}>{sending ? 'Opening...' : 'Start a deal'}</button>
          </div>
        ) : <Lock />)}

        <div className="acts">
          <a href={wa} target="_blank" rel="noopener noreferrer"><span>{'↗'}</span>Share</a>
          <button onClick={() => user && setSaved(toggleSaved(user.id, ref))}><span>{isSaved ? '🔖' : '🏷'}</span>{isSaved ? 'Saved' : 'Save'}</button>
        </div>

        <div className="big" style={{ marginTop: 8 }}>Description</div>
        <p style={{ margin: '6px 0 16px' }}>{it.notes || 'No description given.'}</p>
      </div>

      <div className="lst-side">
        <div className="row"><span className="big">{col === 'listings' && it.kind === 'demand' ? 'Buyer' : 'Seller'}</span></div>
        <div className="row" style={{ gap: 12, margin: '10px 0 16px' }}>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 14, minWidth: 0 }}>
            <div className="av">{ini}</div>
            <div style={{ minWidth: 0 }}>
              <button className="lnk" style={{ fontSize: 17, fontWeight: 700, color: 'var(--tx)', padding: 0 }} onClick={() => nav('/seller?id=' + it.user_id)}>{alias(it.user_id, col === 'listings' && it.kind === 'demand' ? 'buyer' : 'seller')}</button>
              <div className="sub">{rs.length
                ? <>{[1, 2, 3, 4, 5].map((n) => <span key={n} style={{ color: n <= Math.round(avg) ? 'var(--ac)' : '#4a505a' }}>{'★'}</span>)} <b>{avg.toFixed(1)}</b> ({rs.length})</>
                : 'No ratings yet'}</div>
              <div style={{ marginTop: 3 }}>{ver ? <span className="tag sealtag"><Seal z={16} />OreLink verified</span> : <span className="kst no">Not verified</span>}</div>
              {o.scope && <div className="sub">Trades: {SCOPE[o.scope]}</div>}
              {jn && <div className="sub">Joined OreLink in {jn}</div>}
            </div>
          </div>
        </div>

        <div className="big">Details</div>
        <div style={{ margin: '6px 0 16px' }}><DetailRows it={it} col={col} /></div>
        {col === 'listings' && (it.fuel ? <FuelLegal /> : /gold/i.test(it.mineral || '') ? <Legal /> : null)}
        {f.length
          ? <div className="warn"><b>{'⚠'} Safety checks</b>
            <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>{f.map((x) => <li key={x}>{x}</li>)}</ul>
            <div style={{ marginTop: 6, color: 'var(--tx)' }}>Never pay in advance to someone you have not met. Check licences, and meet in a safe public place.</div></div>
          : <div className="legal">No warning signs found. Still check everything before you pay.</div>}

        <div className="big" style={{ marginTop: 16 }}>Location</div>
        <MapCard it={it} rating={rs.length ? ratingText(rs) : 'New'} />
        <div className="sub" style={{ margin: '6px 0 14px' }}>{it.district}, Zimbabwe. Location is approximate.</div>

        {msg && <div className="note" style={{ borderColor: 'var(--ac)' }}>{msg}</div>}

        {(mine || isAdmin) && (
          <div className="card">
            <div className="big">Manage</div>
            {edit ? <>
              {col === 'listings'
                ? <><label>Quantity</label><input type="number" value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} />
                  <label>Grade</label><input value={edit.grade} onChange={(e) => setEdit({ ...edit, grade: e.target.value })} /></>
                : <><label>Title</label><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></>}
              <label>Price</label><input value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
              <label>District</label><select value={edit.district} onChange={(e) => setEdit({ ...edit, district: e.target.value })}>{DISTRICTS.map((x) => <option key={x}>{x}</option>)}</select>
              <label>Notes</label><textarea rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="btn s" onClick={saveEdit}>Save</button>
                <button className="btn s g" onClick={() => setEdit(null)}>Cancel</button>
              </div>
            </> : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button className="btn s" onClick={startEdit}>Edit</button>
                {col !== 'services' && <button className="btn s g" onClick={() => upd({ sold: !it.sold }, it.sold ? 'Reopened ✓' : 'Marked as sold. It no longer shows in the marketplace.')}>{it.sold ? 'Reopen' : 'Sold, remove'}</button>}
                <button className="btn s g" onClick={remove}>Remove</button>
              </div>
            )}
          </div>
        )}

        {mine ? <div className="note">This is your own listing.</div> : isV && (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn g" onClick={() => setRep(!rep)}>Report</button>
            <button className="btn g" onClick={toggleBlock}>{blocked ? 'Unblock' : 'Block'}</button>
          </div>
        )}

        {rep && (
          <div className="card" style={{ borderColor: 'var(--ac)' }}>
            <div className="big">Report this member</div>
            <label>Reason</label>
            <select value={repF.r} onChange={(e) => setRepF({ ...repF, r: e.target.value })}>{REASONS.map((x) => <option key={x}>{x}</option>)}</select>
            <label>Details</label>
            <textarea rows={2} value={repF.n} onChange={(e) => setRepF({ ...repF, n: e.target.value })} />
            <button className="btn" onClick={sendReport}>Send report</button>
            <button className="btn g" onClick={() => setRep(false)}>Cancel</button>
          </div>
        )}
      </div>
    </div>
  )
}

