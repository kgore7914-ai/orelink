'use client'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { DISTRICTS, RSN } from '../../lib/constants.js'
import { cleanPh } from '../../lib/util.js'
import { Logo } from '../Header.jsx'
import OtpInput from '../OtpInput.jsx'
import Countdown from '../Countdown.jsx'
import { startTour } from '../Shell.jsx'
import { Busy } from '../Loader.jsx'
const GMAIL_RE = /^[^\s@]+@(gmail|googlemail)\.com$/i

const WaIc = () => <svg viewBox="0 0 24 24" fill="none" stroke="#2fd37a" strokeWidth="1.8"><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z" fill="#2fd37a" stroke="none" /></svg>
const GmIc = () => <svg viewBox="0 0 24 24" fill="none" stroke="var(--ac)" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
const EyeIc = ({ off }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M4 4l16 16" />}</svg>
const showPh = (p) => { const c = cleanPh(p); return '+263 ' + c.slice(0, 2) + ' ' + c.slice(2, 5) + ' ' + c.slice(5) }
const maskMail = (e) => String(e || '').replace(/^(.).*(@.*)$/, '$1•••$2')

// Sign-up wizard, same three steps and wording as the prototype:
// 1 name, 2 Gmail + phone + password, then a code by WhatsApp or Gmail, 3 about you.
export default function Join() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { session, refresh } = useAuth()
  const signedEmail = session && session.user && session.user.email

  const [ob, setOb] = useState(1)
  const [d, setD] = useState({ via: qs.get('via') === 'gmail' ? 'gmail' : 'wa', email: signedEmail || '' })
  const [E, setE] = useState({})
  const [stage, setStage] = useState('')
  const [since, setSince] = useState(0)
  const [codeErr, setCodeErr] = useState('')
  const [rk, setRk] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => { document.body.classList.remove('wel') }, [])
  useEffect(() => { if (signedEmail) setD((x) => ({ ...x, email: signedEmail })) }, [signedEmail])

  const set = (k) => (e) => setD((x) => ({ ...x, [k]: e.target.value }))
  const top = () => window.scrollTo(0, 0)

  // Ask the server for a 6-digit code by WhatsApp ('wa') or Gmail ('gmail').
  async function requestCode(via) {
    setBusy(true); setCodeErr('')
    const { data: ss } = await supabase.auth.getSession()
    const tok = ss && ss.session && ss.session.access_token
    let j = {}
    try {
      const r = await fetch('/api/signup/code', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ via, phone: '+263' + cleanPh(d.phone) }) })
      j = await r.json().catch(() => ({}))
    } catch (e) { j = { error: 'No connection. Check your internet and try again.' } }
    setBusy(false)
    if (j.verified) { setStage(''); setOb(5); top(); return }
    if (j.error) { if (stage === 'code') setCodeErr(j.error); else setE({ x: j.error }); return }
    setD((x) => ({ ...x, via })); setStage('code'); setSince(Date.now()); setRk((x) => x + 1)
  }

  async function checkCode(code) {
    setCodeErr('')
    const { data: ss } = await supabase.auth.getSession()
    const tok = ss && ss.session && ss.session.access_token
    let j = {}
    try {
      const r = await fetch('/api/signup/verify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ via: d.via, code }) })
      j = await r.json().catch(() => ({}))
    } catch (e) { j = { error: 'No connection. Check your internet and try again.' } }
    if (!j.verified) { setCodeErr(j.error || 'That code is not right. Try again.'); setRk((x) => x + 1); return }
    setStage(''); setOb(5); top()
  }

  // Gmail + password account. Returns true when signed in.
  async function createAccount() {
    const email = d.email.trim().toLowerCase()
    setBusy(true)
    let { data, error } = await supabase.auth.signUp({ email, password: d.pw })
    if (error && /already registered|already exists/i.test(error.message || '')) {
      // Account exists (e.g. sign-up was interrupted): try signing in with the same password.
      const r = await supabase.auth.signInWithPassword({ email, password: d.pw })
      error = r.error; data = r.data
      if (error) error = { message: 'This email already has an account. Go back and choose Sign in.' }
    }
    setBusy(false)
    if (error) {
      const m = String(error.message || error)
      setE({ x: /rate limit|security purposes|seconds/i.test(m) ? 'Too many tries. Wait a minute and try again.' : m })
      return false
    }
    if (!data || !data.session) {
      setE({ x: 'Account created, but Supabase wants the email confirmed first. In Supabase turn off Authentication > Sign In / Providers > Email > Confirm email, then sign in.' })
      return false
    }
    return true
  }

  async function next() {
    const e = {}
    if (ob === 1) {
      if (!(d.first || '').trim()) e.first = 'First name is required'
      if (!(d.last || '').trim()) e.last = 'Last name is required'
    } else if (ob === 2) {
      if (!GMAIL_RE.test((d.email || '').trim())) e.email = 'Enter a valid Gmail address, like name@gmail.com'
      const ph = cleanPh(d.phone)
      if (!ph.length) e.phone = 'Enter your phone number'
      else if (ph.length < 9) e.phone = 'Enter a valid phone number'
      if (!signedEmail && (d.pw || '').length < 8) e.pw = 'Use at least 8 characters'
    } else if (ob === 5) {
      if (!d.reason) e.reason = 'Choose one option'
      else if (!d.scope) e.scope = 'Choose where you trade'
      if (!d.district || d.district === 'Select district') e.district = 'Select your district'
    }
    setE(e)
    if (Object.keys(e).length) return
    if (ob === 2) {
      // Already signed in with this Gmail (e.g. came back later): just send the code.
      const same = signedEmail && signedEmail.toLowerCase() === d.email.trim().toLowerCase()
      if (!same && !(await createAccount())) return
      await requestCode(d.via); return
    }
    setOb(ob === 1 ? 2 : ob + 1); top()
  }

  function back() {
    setE({})
    if (ob === 2 && stage === 'code') setStage('')
    else if (ob === 5) setOb(2)
    else setOb(ob - 1)
  }

  async function accept() {
    if (!d.agree) { setE({ agree: 'Please tick the box to continue' }); return }
    const uid = session && session.user && session.user.id
    if (!uid) { setE({ x: 'Your session has ended. Go back and confirm your email again.' }); return }
    setBusy(true)
    const rs = RSN.find((x) => x[0] === d.reason) || RSN[4]
    const ph = cleanPh(d.phone) ? '+263' + cleanPh(d.phone) : null
    const { error } = await supabase.from('profiles').insert({
      id: uid, name: ((d.first || '') + ' ' + (d.last || '')).trim(), first_name: d.first, last_name: d.last,
      role: rs[2], plan: rs[3] || 'Member', district: d.district, reason: d.reason,
      scope: d.scope || 'local', via: d.via === 'gmail' ? 'gmail' : 'wa',
    })
    if (error) { setBusy(false); setE({ x: 'Could not save your profile (' + error.message + ').' }); return }
    await supabase.from('contacts').upsert({ user_id: uid, phone: ph })
    // Welcome on WhatsApp with the OreLink channel link (does nothing until OreLink's WhatsApp number is set up).
    if (session.access_token) fetch('/api/wa/welcome', { method: 'POST', headers: { authorization: 'Bearer ' + session.access_token } }).catch(() => {})
    await refresh()
    setBusy(false)
    nav('/', { replace: true }); top(); startTour()
  }

  const fld = (k, label, type) => (
    <>
      <label>{label}</label>
      <input type={type || 'text'} placeholder={label} value={d[k] || ''} onChange={set(k)} style={E[k] ? { borderColor: '#e5534b' } : undefined} />
      {E[k] && <div className="err">{E[k]}</div>}
    </>
  )

  const step = ob === 5 ? 3 : ob
  const gm = d.via === 'gmail'
  const bad = (k) => (E[k] ? { borderColor: '#e5534b' } : undefined)
  const contactRows = (
    <>
      <label>Gmail address <span className="su-rq">*</span></label>
      <input type="email" inputMode="email" autoComplete="email" placeholder="name@gmail.com" value={d.email || ''}
        onChange={set('email')} disabled={!!signedEmail} style={bad('email')} />
      {E.email && <div className="err">{E.email}</div>}
      <label>Phone number (WhatsApp) <span className="su-rq">*</span></label>
      <div className="row"><span className="tag" style={{ padding: 12 }}>+263</span>
        <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="77 123 4567" value={d.phone || ''} onChange={set('phone')} style={bad('phone')} /></div>
      {E.phone && <div className="err">{E.phone}</div>}
      {!signedEmail && <>
        <label>Create a password <span className="su-rq">*</span></label>
        <div className="su-pw">
          <input type={d.showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={d.pw || ''} onChange={set('pw')} style={bad('pw')} />
          <button type="button" aria-label={d.showPw ? 'Hide password' : 'Show password'} onClick={() => setD((x) => ({ ...x, showPw: !x.showPw }))}><EyeIc off={d.showPw} /></button>
        </div>
        {E.pw && <div className="err">{E.pw}</div>}
      </>}
    </>
  )

  let body
  if (ob === 1) {
    body = <>
      <h2>Create your profile</h2>
      <div className="sub">It takes about a minute. You can browse the marketplace straight away.</div>
      {fld('first', 'First name')}{fld('last', 'Last name')}
      <button className="btn nx" onClick={next}>Next</button>
    </>
  } else if (ob === 2 && stage === 'code') {
    body = <>
      <h2>Enter your code</h2>
      <div className="sub">We sent a 6-digit code to your {gm ? 'Gmail' : 'WhatsApp'}.</div>
      <div className="su-to">
        {gm ? <GmIc /> : <WaIc />}
        <div><b>{gm ? maskMail(d.email) : showPh(d.phone)}</b><span>{gm ? 'Gmail' : 'WhatsApp'}</span></div>
        <button className="su-ed" onClick={() => { setStage(''); setCodeErr('') }}>Edit</button>
      </div>
      <OtpInput onComplete={checkCode} resetKey={rk} />
      {codeErr && <div className="err">{codeErr}</div>}
      <div className="sub" style={{ textAlign: 'center', margin: '14px 0' }}>
        {gm ? 'Check your spam folder too. ' : 'Didn’t get it? '}<Countdown since={since} onResend={() => requestCode(d.via)} />.
      </div>
      <button className="btn o" onClick={() => requestCode(gm ? 'wa' : 'gmail')} disabled={busy}>
        <Busy on={busy} text="Sending code…">{gm ? 'Send it to my WhatsApp instead' : 'Send it to my Gmail instead'}</Busy></button>
    </>
  } else if (ob === 2) {
    const ph = cleanPh(d.phone)
    body = <>
      <h2>Your contact details</h2>
      <div className="sub">We use these to keep your account safe and send you deal updates.</div>
      {contactRows}
      <h3 className="su-h3">Send my code by</h3>
      <div className="su-ch">
        <button className={'su-op' + (gm ? '' : ' on')} onClick={() => setD({ ...d, via: 'wa' })} aria-pressed={!gm}>
          <i className="su-rd" /><WaIc /><b>WhatsApp</b><span>{ph.length >= 9 ? 'To ' + showPh(d.phone) : 'Add your number first'}</span></button>
        <button className={'su-op' + (gm ? ' on' : '')} onClick={() => setD({ ...d, via: 'gmail' })} aria-pressed={gm}>
          <i className="su-rd" /><GmIc /><b>Gmail</b><span>To your inbox</span></button>
      </div>
      <div className="su-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        Other members never see your number or email. OreLink runs every deal.</div>
      <button className="btn nx" onClick={next} disabled={busy}><Busy on={busy} text="Sending code…">Send code</Busy></button>
    </>
  } else {
    body = <>
      <h2>About you</h2>
      <div className="sub">Tell us why you are joining so we can show you the right things.</div>
      {RSN.map((x) => <button key={x[0]} className={'opt' + (d.reason === x[0] ? ' on' : '')} onClick={() => setD({ ...d, reason: x[0] })}>{x[1]}</button>)}
      {E.reason && <div className="err">{E.reason}</div>}
      {d.reason && <>
        <h3 style={{ margin: '18px 0 6px' }}>Where do you trade?</h3>
        {[['local', 'Local', 'Within Zimbabwe'], ['intl', 'International', 'Export or import'], ['both', 'Both', 'Local and international']].map((x) => (
          <button key={x[0]} className={'opt' + (d.scope === x[0] ? ' on' : '')} onClick={() => setD({ ...d, scope: x[0] })}><b>{x[1]}</b><div className="sub">{x[2]}</div></button>
        ))}
        {E.scope && <div className="err">{E.scope}</div>}
        {(d.scope === 'intl' || d.scope === 'both') && <div className="legal">International trade needs an export or import permit. We will ask you for it when you verify your account.</div>}
      </>}
      <label>Main district</label>
      <select value={d.district || 'Select district'} onChange={set('district')}>
        {['Select district'].concat(DISTRICTS).map((x) => <option key={x}>{x}</option>)}
      </select>
      {E.district && <div className="err">{E.district}</div>}
      <div className="legal su-terms">
        <b>Before you join.</b> You must be 18 or older. Your phone number is never shown to other members, and you talk and trade inside OreLink. Once a deal is signed, OreLink runs it: the assay, the held payment and the delivery. Trade only what you{'’'}re licensed to trade.
        <div style={{ marginTop: 6 }}><a className="lnk" href="/terms" target="_blank" rel="noopener">Read the Terms of use</a> {'·'} <a className="lnk" href="/privacy" target="_blank" rel="noopener">Privacy policy</a></div>
      </div>
      <button className={'opt' + (d.agree ? ' on' : '')} style={{ marginTop: 8 }} onClick={() => setD({ ...d, agree: !d.agree })}>
        {d.agree ? '✓ ' : ''}I am 18 or older and I agree to the Terms of use and Privacy policy</button>
      {E.agree && <div className="err">{E.agree}</div>}
      <button className="btn nx" onClick={accept} disabled={busy}><Busy on={busy} text="Creating…">Create my profile</Busy></button>
    </>
  }

  return (
    <>
      <div className="top"><header><div className="brand"><Logo /></div><div className="hr" /></header></div>
      <main>
        <div className="wz">
          <div className="wz-top">
            {ob > 1 ? <button className="wz-bk" onClick={back}>{'←'}</button>
              : <button className="wz-bk" onClick={() => nav('/welcome')}>{'←'}</button>}
            <div className="wz-bar"><i style={{ width: Math.round(step / 3 * 100) + '%' }} /></div>
            <span className="sub">{step}/3</span>
          </div>
          {E.x && <div className="note" style={{ borderColor: '#e5534b', color: '#e5534b' }}>{E.x}</div>}
          {body}
        </div>
      </main>
    </>
  )
}
