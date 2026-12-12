'use client'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { markRead } from '../../lib/chat.js'
import { ago } from '../../lib/market.js'
import {
  alias, buyerOf, code, unitOf, num, fmt, JOURNEY, journeyIndex, DESK, AGREEMENT, AGREEMENT_VERSION, dealRpc,
} from '../../lib/deal.js'
import Badge from '../Badge.jsx'
import Stepper from './Stepper.jsx'
import SignPad from './SignPad.jsx'
import { SectionLoader } from '../Loader.jsx'

const REASONS = ['Scam or fake listing', 'Wrong or misleading information', 'Abusive behaviour', 'Other']
const COLS = { listings: 'id,kind,unit,qty,price,mineral,title,district,user_id', equipment: 'id,title,price,district,user_id', services: 'id,title,price,district,user_id' }

function Shield({ size }) {
  return <svg width={size || 20} height={size || 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
}

// ---------------------------------------------------------------- journey
function Track({ t }) {
  const n = journeyIndex(t)
  return (
    <div className="dr-track" aria-label={'Deal stage: ' + (JOURNEY[Math.min(n, 6)])}>
      <div className="bar" style={{ width: Math.min(86, (n / 6) * 86) + '%' }} />
      {JOURNEY.map((x, i) => (
        <span key={x} className={i < n || n === 7 ? 'done' : i === n ? 'now' : ''}><i>{i < n || n === 7 ? '✓' : ''}</i>{x}</span>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- offers
function OfferPanel({ t, me, unit, item, otherName, reload }) {
  const d = t.deal || {}
  const st = d.st || ''
  const start = () => ({
    q: +d.qn || num(item && item.qty) || 1,
    p: +d.pn || num(item && item.price) || 100,
  })
  const [v, setV] = useState(start)
  const [counter, setCounter] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setV(start()) }, [d.pn, d.qn]) // eslint-disable-line react-hooks/exhaustive-deps

  async function act(a, extra) {
    setErr(''); setBusy(true)
    const e = await dealRpc('deal_action', { t: t.id, act: a, pn: null, qn: null, unit: null, ...(extra || {}) }, t.id)
    setBusy(false)
    if (e) setErr(e); else { setCounter(false); reload() }
  }
  const send = () => act('offer', { pn: v.p, qn: v.q, unit })

  const steppers = <>
    <Stepper label="Quantity" value={v.q} suffix={unit} onChange={(q) => setV({ ...v, q })} />
    <Stepper label={'Price per ' + unit} value={v.p} prefix="$" onChange={(p) => setV({ ...v, p })} />
    <div className="dr-total"><span className="sub" style={{ fontSize: 14 }}>Deal value</span><b>USD {fmt(Math.round(v.q * v.p * 100) / 100)}</b></div>
  </>

  if (st === 'offer') {
    const mine = d.by === me
    return (
      <div className="dr-card gold">
        <div className="row"><span className="dr-eye">{mine ? 'YOUR OFFER' : 'OFFER FROM ' + otherName.toUpperCase()}</span><span className="sub">{ago(d.ts)}</span></div>
        <h3>{d.qty} at {d.price}</h3>
        <div className="sub">Deal value USD {fmt(d.total)}</div>
        {mine ? <>
          <div className="note">Waiting for {otherName} to accept, decline or counter.</div>
          <button className="btn g" disabled={busy} onClick={() => act('cancel')}>Withdraw offer</button>
        </> : <>
          <div className="dr-2">
            <button className="btn okb" disabled={busy} onClick={() => act('accept')}>Accept</button>
            <button className="btn g" disabled={busy} onClick={() => act('decline')}>Decline</button>
          </div>
          {!counter ? <button className="btn o" onClick={() => setCounter(true)}>Make a counter-offer</button> : <>
            <div className="sub" style={{ marginTop: 14 }}>Use + and − to set your counter-offer.</div>
            {steppers}
            <div className="dr-2">
              <button className="btn g" onClick={() => setCounter(false)}>Cancel</button>
              <button className="btn" disabled={busy} onClick={send}>Send counter</button>
            </div>
          </>}
        </>}
        {err && <div className="warn">{err}</div>}
      </div>
    )
  }
  return (
    <div className="dr-card gold">
      <span className="dr-eye">MAKE AN OFFER</span>
      {st === 'declined' && <div className="sub" style={{ marginTop: 4 }}>The last offer was declined or withdrawn. You can make a new one.</div>}
      <div className="sub" style={{ marginTop: 4 }}>Use + and − to set the quantity and price. The other side can accept, decline or counter.</div>
      {steppers}
      <button className="btn" disabled={busy} onClick={send}>Send offer</button>
      {err && <div className="warn">{err}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- agreement
function SignPanel({ t, me, myRole, otherName, sigs, title, reload }) {
  const { profile } = useAuth()
  const d = t.deal || {}
  const [ok, setOk] = useState(false)
  const [nm, setNm] = useState((profile && profile.name) || '')
  const [sig, setSig] = useState('')
  const [full, setFull] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const mineSigned = sigs.some((s) => s.user_id === me)
  const otherSigned = sigs.some((s) => s.user_id !== me)

  async function sign() {
    setErr('')
    if (!ok) return setErr('Tick the box to confirm you have read the agreement.')
    if (nm.trim().length < 2) return setErr('Type your full name.')
    if (!sig) return setErr('Sign in the box first.')
    setBusy(true)
    const e = await dealRpc('sign_deal', { t: t.id, nm: nm.trim(), sig, ver: AGREEMENT_VERSION }, t.id)
    setBusy(false)
    if (e) setErr(e); else reload()
  }
  async function cancel() {
    setBusy(true)
    const e = await dealRpc('deal_action', { t: t.id, act: 'cancel', pn: null, qn: null, unit: null }, t.id)
    setBusy(false)
    if (e) setErr(e); else reload()
  }

  return <>
    <div className="dr-card gold dr-terms">
      <span className="dr-eye">DEAL AGREEMENT · WHAT WAS AGREED</span>
      <div><span>Item</span><span>{title}</span></div>
      <div><span>Quantity</span><span>{d.qty}</span></div>
      <div><span>Price</span><span>{d.price}</span></div>
      <div><span>Grade</span><span>Confirmed by assay</span></div>
      <div><span>Transport</span><span>Arranged by OreLink</span></div>
      <div className="tot"><span>Deal value</span><span>USD {fmt(d.total)}</span></div>
    </div>
    <div className="dr-card dr-agr">
      <span className="dr-eye">HOW ORELINK RUNS IT</span>
      <ol>
        {(full ? AGREEMENT : AGREEMENT.slice(0, 3)).map((a) => <li key={a[0]}><b>{a[0]}.</b> {a[1]}</li>)}
      </ol>
      <button className="lnk" style={{ color: 'var(--ac)', fontWeight: 600, padding: 0 }} onClick={() => setFull(!full)}>{full ? 'Show less' : 'Read the full agreement'}</button>
    </div>
    <div className="dr-card">
      {mineSigned ? <div className="note" style={{ borderColor: 'var(--ok)' }}>You signed the agreement. {otherSigned ? '' : 'Waiting for ' + otherName + ' to sign.'}</div> : <>
        <label className="dr-chk"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />I have read the agreement and confirm I am legally allowed to trade this {(t.item_type === 'listings' ? 'mineral' : 'item')}.</label>
        <label>Your full name</label>
        <input value={nm} onChange={(e) => setNm(e.target.value)} autoComplete="name" />
        <label>Your signature</label>
        <SignPad onChange={setSig} />
        <button className="btn" disabled={busy} onClick={sign}>Sign the agreement</button>
      </>}
      <div className="dr-who">
        <div className={sigs.some((s) => s.role === 'buyer') ? 'y' : ''}><span className="sub">Buyer{myRole === 'buyer' ? ' (you)' : ''}</span><b>{sigs.some((s) => s.role === 'buyer') ? 'Signed' : 'Not signed yet'}</b></div>
        <div className={sigs.some((s) => s.role === 'seller') ? 'y' : ''}><span className="sub">Seller{myRole === 'seller' ? ' (you)' : ''}</span><b>{sigs.some((s) => s.role === 'seller') ? 'Signed' : 'Not signed yet'}</b></div>
      </div>
      <button className="btn g" disabled={busy} onClick={cancel}>Cancel the deal before signing</button>
      {err && <div className="warn">{err}</div>}
    </div>
  </>
}

// ---------------------------------------------------------------- assay
const ASTATUS = { requested: 'Requested', booked: 'Sampler and lab booked', sampled: 'Sample taken and sealed', at_lab: 'At the lab', results: 'Results ready', accepted: 'Result accepted', disputed: 'Result disputed', declined: 'Declined', cancelled: 'Cancelled' }

function AssayPanel({ t, me, myRole, otherName, assay, labs, certUrl, reload }) {
  const [f, setF] = useState({ lab: '', how: 'sampler', pays: 'buyer' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn, args) => {
    setErr(''); setBusy(true)
    const e = await dealRpc(fn, args, t.id)
    setBusy(false)
    if (e) setErr(e); else reload()
  }
  const a = assay
  const open = !a || ['declined', 'cancelled', 'disputed'].includes(a.status)

  if (open) {
    return (
      <div className="dr-card gold">
        <span className="dr-eye">CONFIRM THE GRADE</span>
        <h3>Request an assay</h3>
        {a && a.status === 'disputed' && <div className="note">The last result was disputed. Request a re-test at another lab.</div>}
        <div className="sub">An OreLink sampler seals a sample with both sides' approval, and a partner lab tests it.</div>
        <div className="dr-eye" style={{ marginTop: 14 }}>1 · LAB</div>
        {labs.length ? labs.map((l) => (
          <button key={l.id} className={'opt2' + (f.lab === l.id ? ' on' : '')} onClick={() => setF({ ...f, lab: l.id })}>
            <span className="rd" /><span className="x"><b>{l.name}{l.city ? ' · ' + l.city : ''}</b>
              <small>{[l.tests, l.days ? 'Results in ' + l.days : '', l.fee ? 'Fee ' + l.fee : ''].filter(Boolean).join(' · ')}</small></span>
          </button>
        )) : <div className="note">OreLink is adding partner labs. Check back soon.</div>}
        <div className="dr-eye" style={{ marginTop: 14 }}>2 · HOW THE SAMPLE IS TAKEN</div>
        {[['sampler', 'OreLink sampler (recommended)', 'Taken and sealed in front of an OreLink agent, with photos and GPS.'], ['seller', 'Seller takes it to the lab', 'Cheaper, but less proof the sample is from this stock.']].map((o) => (
          <button key={o[0]} className={'opt2' + (f.how === o[0] ? ' on' : '')} onClick={() => setF({ ...f, how: o[0] })}>
            <span className="rd" /><span className="x"><b>{o[1]}</b><small>{o[2]}</small></span>
          </button>
        ))}
        <div className="dr-eye" style={{ margin: '14px 0 8px' }}>3 · WHO PAYS THE LAB</div>
        <div className="seg">
          {[['buyer', 'Buyer'], ['seller', 'Seller'], ['split', 'Split 50/50']].map((o) => (
            <button key={o[0]} className={f.pays === o[0] ? 'on' : ''} onClick={() => setF({ ...f, pays: o[0] })}>{o[1]}</button>
          ))}
        </div>
        <button className="btn" disabled={busy || !f.lab} onClick={() => run('request_assay', { t: t.id, lab: f.lab, how: f.how, pays: f.pays })}>Send request to {otherName}</button>
        {err && <div className="warn">{err}</div>}
      </div>
    )
  }

  const lab = labs.find((l) => l.id === a.lab_id) || {}
  if (a.status === 'requested') {
    const mine = a.requested_by === me
    return (
      <div className="dr-card gold">
        <span className="dr-eye">ASSAY REQUEST</span>
        <h3>{lab.name || 'Partner lab'}{lab.city ? ' · ' + lab.city : ''}</h3>
        <div className="sub">{a.method === 'sampler' ? 'OreLink sampler' : 'Seller takes it to the lab'} · paid by {a.payer === 'split' ? 'both, 50/50' : a.payer}</div>
        {mine ? <div className="note">Waiting for {otherName} to accept.</div> : <div className="dr-2">
          <button className="btn okb" disabled={busy} onClick={() => run('assay_respond', { a: a.id, yes: true })}>Accept</button>
          <button className="btn g" disabled={busy} onClick={() => run('assay_respond', { a: a.id, yes: false })}>Decline</button>
        </div>}
        {err && <div className="warn">{err}</div>}
      </div>
    )
  }
  if (a.status === 'results' || a.status === 'accepted') {
    const dec = (a.decided || {})[me]
    return (
      <div className={'dr-card ' + (a.status === 'accepted' ? 'ok' : 'gold')}>
        <div className="dr-res">
          <span className="vbadge"><Shield size={13} />LAB-VERIFIED</span>
          <div className="sub" style={{ marginTop: 10 }}>{a.element || 'Grade'}</div>
          <div className="v">{fmt(a.result)}{a.result_unit ? ' ' + a.result_unit : ''}</div>
          <div className="sub">Uploaded by the OreLink team from the lab's certificate</div>
        </div>
        <div className="dr-kv" style={{ marginTop: 10 }}>
          <div><span>Lab</span><span>{lab.name || 'Partner lab'}{lab.city ? ' · ' + lab.city : ''}</span></div>
          {a.method_used && <div><span>Method</span><span>{a.method_used}</span></div>}
          {a.seal_no && <div><span>Seal tag</span><span>{a.seal_no}</span></div>}
          {certUrl && <div><span>Certificate</span><a href={certUrl} target="_blank" rel="noopener noreferrer">Open PDF</a></div>}
        </div>
        {a.status === 'results' && (dec ? <div className="note">You {dec === 'accept' ? 'accepted' : 'disputed'} the result. Waiting for {otherName}.</div> : <>
          <div className="dr-2">
            <button className="btn" disabled={busy} onClick={() => run('assay_decide', { a: a.id, choice: 'accept' })}>Accept result</button>
            <button className="btn g" disabled={busy} onClick={() => run('assay_decide', { a: a.id, choice: 'dispute' })}>Dispute</button>
          </div>
          <div className="sub" style={{ marginTop: 8 }}>A dispute sends a duplicate sealed sample to another lab.</div>
        </>)}
        {err && <div className="warn">{err}</div>}
      </div>
    )
  }
  // booked, sampled, at the lab
  const order = ['booked', 'sampled', 'at_lab', 'results']
  const k = order.indexOf(a.status)
  return (
    <div className="dr-card now">
      <span className="dr-eye">ASSAY · {lab.name || 'Partner lab'}{lab.city ? ' · ' + lab.city : ''}</span>
      <h3>{ASTATUS[a.status]}</h3>
      <div className="dr-tl">
        {[['booked', 'Sampler and lab booked', a.method === 'sampler' ? 'OreLink sampler assigned' : 'Seller takes the sample to the lab'],
          ['sampled', 'Sample taken and sealed', a.seal_no ? 'Seal tag ' + a.seal_no + (a.place ? ' · ' + a.place : '') + (a.sampled_at ? ' · ' + new Date(a.sampled_at).toLocaleString() : '') : 'Sealed in front of an OreLink agent'],
          ['at_lab', 'Received by the lab', 'Seal checked, testing started'],
          ['results', 'Results ready', 'You both get them at the same time']].map((s, i) => (
          <div key={s[0]} className={i < k ? 'done' : i === k ? 'now' : 'todo'}><i>{i < k ? '✓' : ''}</i><b>{s[1]}</b><div className="sub">{s[2]}</div></div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- OreLink running the deal
function DeskPanel({ t, children }) {
  const dk = t.desk || {}
  const steps = dk.steps || {}
  const cur = (t.deal && t.deal.st) === 'done' ? 'end' : dk.step || 'assay'
  const ci = DESK.findIndex((x) => x[0] === cur)
  const now = DESK[ci] || DESK[DESK.length - 1]
  return <>
    {(t.deal || {}).st !== 'done' && (
      <div className="dr-card now">
        <span className="dr-eye">NOW · STEP {ci + 1} OF {DESK.length}</span>
        <h3>{now[3]}</h3>
        <div className="sub">{now[2]}</div>
      </div>
    )}
    {cur === 'assay' && children}
    <div className="dr-card">
      <span className="dr-eye">ORELINK IS RUNNING THIS DEAL</span>
      <div className="dr-tl">
        {DESK.map((s, i) => {
          const done = !!steps[s[0]] || ci === -1
          const cls = done ? 'done' : i === ci ? 'now' : 'todo'
          const st = steps[s[0]] || {}
          return (
            <div key={s[0]} className={cls}>
              <i>{done ? '✓' : ''}</i>
              <b>{s[1]}</b>
              <div className="sub">{st.note ? st.note : s[2]}{st.at ? ' · ' + new Date(st.at).toLocaleDateString() : ''}</div>
            </div>
          )
        })}
      </div>
    </div>
  </>
}

// ---------------------------------------------------------------- rating
const RTAGS = ['Grade as described', 'Weight as described', 'Ready on time', 'Quick to answer', 'Good packaging', 'Would trade again']
function RatePanel({ t, me, other, otherName, rated, reload }) {
  const [s, setS] = useState(0)
  const [tags, setTags] = useState([])
  const [svc, setSvc] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (rated) return <div className="dr-card ok"><span className="dr-eye" style={{ color: 'var(--ok)' }}>DEAL COMPLETE</span><h3>Thanks for rating this deal</h3><div className="sub">Ratings help everyone on OreLink trade with confidence.</div></div>
  async function send() {
    if (!s) return setErr('Tap the stars to rate.')
    setBusy(true); setErr('')
    const { error } = await supabase.from('ratings').insert({ thread_id: t.id, from_user: me, to_user: other, stars: s, tags, service: svc || null })
    setBusy(false)
    if (error) setErr(error.message); else reload()
  }
  return (
    <div className="dr-card ok">
      <span className="dr-eye" style={{ color: 'var(--ok)' }}>DEAL COMPLETE</span>
      <h3>How did it go with {otherName}?</h3>
      <div className="stars">{[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={n <= s ? 'on' : ''} aria-label={n + ' stars'} onClick={() => setS(n)}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
        </button>
      ))}</div>
      <div className="sub" style={{ margin: '14px 0 8px' }}>What stood out? Tap any that apply</div>
      <div className="tagb">{RTAGS.map((x) => (
        <button key={x} className={tags.includes(x) ? 'on' : ''} onClick={() => setTags(tags.includes(x) ? tags.filter((y) => y !== x) : tags.concat(x))}>{x}</button>
      ))}</div>
      <div className="sub" style={{ margin: '14px 0 8px' }}>And OreLink's handling of the deal?</div>
      <div className="seg">{['Smooth', 'Some delays', 'Problems'].map((x) => <button key={x} className={svc === x ? 'on' : ''} onClick={() => setSvc(x)}>{x}</button>)}</div>
      <button className="btn" disabled={busy} onClick={send}>Submit rating</button>
      {err && <div className="warn">{err}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- questions
function Question({ m, me, myRole, otherName, onErr, reload, tid }) {
  const dta = m.data || {}
  const [n, setN] = useState('')
  const [u, setU] = useState((dta.options || [])[0] || '')
  const [dt, setDt] = useState('')
  const [busy, setBusy] = useState(false)
  const fromOl = dta.from === 'orelink'
  const mine = dta.from === me
  const toMe = dta.to === me
  const head = mine ? 'YOU ASKED' : fromOl ? 'ORELINK ASKS' + (toMe ? ' YOU' : '') : otherName.toUpperCase() + ' ASKS'
  async function answer(a) {
    setBusy(true)
    const e = await dealRpc('answer_question', { m: m.id, ans: a }, tid)
    setBusy(false)
    if (e) onErr(e); else reload()
  }
  const who = toMe ? 'You' : fromOl ? (dta.to === me ? 'You' : otherName) : otherName
  return (
    <div className={'dr-q' + (mine ? ' mine' : '') + (fromOl ? ' ol' : '')}>
      <div className="h">{head}</div>
      <div className="qt">{dta.text}</div>
      {dta.answer != null ? <div className="ans">{'✓'} {who}: {dta.type === 'date' ? new Date(dta.answer).toLocaleDateString() : dta.answer}</div>
        : !toMe ? <div className="wait">Waiting for an answer</div>
          : dta.type === 'yesno' ? <div className="opts two">
            <button disabled={busy} onClick={() => answer('Yes')}>Yes</button><button disabled={busy} onClick={() => answer('No')}>No</button>
          </div>
            : dta.type === 'choice' ? <div className="opts">
              {(dta.options || []).map((o) => <button key={o} disabled={busy} onClick={() => answer(o)}>{o}</button>)}
            </div>
              : dta.type === 'number' ? <div className="inl">
                <input inputMode="decimal" placeholder="Number" value={n} onChange={(e) => setN(e.target.value.replace(/[^\d.]/g, ''))} aria-label="Your answer" />
                {(dta.options || []).length > 0 && <div className="seg" style={{ flex: 'none' }}>{dta.options.map((o) => <button key={o} className={u === o ? 'on' : ''} onClick={() => setU(o)}>{o}</button>)}</div>}
                <button className="btn s" disabled={busy || !n} onClick={() => answer(n + ((dta.options || []).length ? ' ' + u : ''))}>Send</button>
              </div>
                : <div className="inl">
                  <input type="date" value={dt} onChange={(e) => setDt(e.target.value)} aria-label="Pick a date" />
                  <button className="btn s" disabled={busy || !dt} onClick={() => answer(dt)}>Send</button>
                </div>}
      <div className="ctime">{ago(m.created_at)}</div>
    </div>
  )
}

function AskBar({ t, me, myRole, qs, ms, otherName, onErr, reload }) {
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = new Set(ms.filter((m) => m.kind === 'question' && (m.data || {}).from === me).map((m) => m.data.q))
  const mine = qs.filter((q) => (q.asker === myRole || q.asker === 'any') && !pending.has(q.id))
  if (!mine.length) return null
  const show = more ? mine : mine.slice(0, 3)
  async function ask(q) {
    setBusy(true)
    const e = await dealRpc('ask_question', { t: t.id, q: q.id, to_user: null }, t.id)
    setBusy(false)
    if (e) onErr(e); else { setMore(false); reload() }
  }
  return (
    <div className="dr-ask">
      <span className="dr-eye mu">ASK {otherName.toUpperCase()}</span>
      <div className="chips2">
        {show.map((q) => <button key={q.id} disabled={busy} onClick={() => ask(q)}>{q.text}</button>)}
        {mine.length > 3 && <button className="more" onClick={() => setMore(!more)}>{more ? 'Fewer questions' : 'More questions'}</button>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- the deal room
export default function DealRoom({ tid, onBack }) {
  const nav = useNavigate()
  const { user } = useAuth()
  const me = user.id
  const [st, setSt] = useState(null)
  const [msg, setMsg] = useState('')
  const [rep, setRep] = useState(false)
  const [repF, setRepF] = useState({ r: REASONS[0], n: '' })

  const load = useCallback(async () => {
    const { data: t } = await supabase.from('threads').select('*').eq('id', tid).maybeSingle()
    if (!t) { setSt({ t: null }); return }
    const oid = t.owner === me ? t.other : t.owner
    const [it, ms, v, r, q, sg, as, lb] = await Promise.all([
      supabase.from(t.item_type).select(COLS[t.item_type] || 'id').eq('id', t.item_id).maybeSingle(),
      supabase.from('messages').select('*').eq('thread_id', tid).order('created_at', { ascending: true }).limit(500),
      supabase.from('verifications').select('user_id').eq('user_id', oid).maybeSingle(),
      supabase.from('ratings').select('thread_id').eq('thread_id', tid).eq('from_user', me).maybeSingle(),
      supabase.from('deal_questions').select('*').eq('active', true).order('sort', { ascending: true }),
      supabase.from('deal_signatures').select('user_id,role,signed_at').eq('thread_id', tid),
      supabase.from('assays').select('*').eq('thread_id', tid).order('created_at', { ascending: false }).limit(1),
      supabase.from('labs').select('*').eq('active', true).order('name'),
    ])
    const assay = (as.data || [])[0] || null
    let certUrl = ''
    if (assay && assay.cert_path) {
      const s = await supabase.storage.from('deals').createSignedUrl(assay.cert_path, 3600)
      certUrl = (s.data && s.data.signedUrl) || ''
    }
    const item = it.data || null
    const buyer = buyerOf(t, item)
    setSt({ t, oid, item, buyer, ver: !!v.data, ms: ms.data || [], rated: !!r.data, qs: q.data || [], sigs: sg.data || [], assay, labs: lb.data || [], certUrl })
    markRead(me, tid)
  }, [tid, me])

  useEffect(() => {
    load()
    const ch = supabase.channel('deal-' + tid + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'thread_id=eq.' + tid }, () => load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'threads', filter: 'id=eq.' + tid }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assays', filter: 'thread_id=eq.' + tid }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [tid, load])

  if (!st) return <SectionLoader text="Opening the deal" />
  if (!st.t) return <><button className="lnk" onClick={onBack}>{'←'} All deals</button><div className="note">This deal is no longer available.</div></>

  const { t, oid, item, buyer, ver, ms, rated, qs, sigs, assay, labs, certUrl } = st
  const myRole = buyer === me ? 'buyer' : 'seller'
  const otherRole = myRole === 'buyer' ? 'seller' : 'buyer'
  const otherName = alias(oid, otherRole)
  const unit = unitOf(t, item)
  const ds = (t.deal && t.deal.st) || ''

  async function sendReport() {
    const { error } = await supabase.from('reports').insert({ against: oid, reporter: me, reason: repF.r, details: ('[Deal #' + code(t.id) + '] ' + repF.n).slice(0, 2000) })
    setRep(false); setMsg(error ? 'Could not send the report: ' + error.message : 'Thanks. The OreLink team will review your report.')
  }

  let main
  if (ds === '' || ds === 'declined' || ds === 'offer') main = <OfferPanel t={t} me={me} unit={unit} item={item} otherName={otherName} reload={load} />
  else if (ds === 'accepted') main = <SignPanel t={t} me={me} myRole={myRole} otherName={otherName} sigs={sigs} title={t.title} reload={load} />
  else if (ds === 'active') main = <DeskPanel t={t}><AssayPanel t={t} me={me} myRole={myRole} otherName={otherName} assay={assay} labs={labs} certUrl={certUrl} reload={load} /></DeskPanel>
  else if (ds === 'done') main = <>
    <RatePanel t={t} me={me} other={oid} otherName={otherName} rated={rated} reload={load} />
    <DeskPanel t={t} />
  </>

  return (
    <>
      <button className="lnk" onClick={onBack}>{'←'} All deals</button>
      <div className="card">
        <div className="dr-head">
          <div className="dr-shield"><Shield /></div>
          <div className="t">
            <div><b>{otherName}</b> <Badge status={ver ? 'verified' : 'unverified'} /></div>
            <div className="sub"><button className="lnk" style={{ padding: 0, fontSize: 'inherit' }} onClick={() => nav('/listing?ref=' + t.item_type + ':' + t.item_id)}>{t.title}</button> {'·'} Deal #OL-{code(t.id)}</div>
          </div>
          <button className="btn s g" onClick={() => setRep(!rep)}>Report</button>
        </div>
        <div style={{ marginTop: 12 }}><Track t={t} /></div>
      </div>
      <div className="dr-priv">OreLink runs this deal from start to finish. Names and contact details stay private, and updates come from OreLink only.</div>
      {rep && (
        <div className="card" style={{ borderColor: 'var(--ac)' }}>
          <div className="big">Report {otherName}</div>
          <label>Reason</label>
          <select value={repF.r} onChange={(e) => setRepF({ ...repF, r: e.target.value })}>{REASONS.map((x) => <option key={x}>{x}</option>)}</select>
          <label>Details</label><textarea rows={2} value={repF.n} onChange={(e) => setRepF({ ...repF, n: e.target.value })} />
          <button className="btn" onClick={sendReport}>Send report</button>
          <button className="btn g" onClick={() => setRep(false)}>Cancel</button>
        </div>
      )}
      {msg && <div className="warn">{msg}</div>}

      {main}

      <div className="dr-feed">
        {ms.map((m) => {
          if (m.kind === 'question') return <Question key={m.id} m={m} me={me} myRole={myRole} otherName={otherName} onErr={setMsg} reload={load} tid={t.id} />
          if (m.kind === 'text') return <div key={m.id} className="card cmsg dr-old" style={{ margin: 0 }}>{m.body}<div className="ctime">Earlier message · {ago(m.created_at)}</div></div>
          return <div key={m.id} className={'dr-sys' + (m.kind === 'offer' ? ' of' : '')}>{m.body}<small>{ago(m.created_at)}</small></div>
        })}
      </div>

      {ds !== 'done' && <AskBar t={t} me={me} myRole={myRole} qs={qs} ms={ms} otherName={otherName} onErr={setMsg} reload={load} />}
    </>
  )
}
