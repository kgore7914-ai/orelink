'use client'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { startPayment, checkPayment } from '../lib/pay.js'
import { cleanPh } from '../lib/util.js'
import { FEE, FEE_CO } from '../lib/kyc.js'
import { Busy } from './Loader.jsx'

const METHODS = [['ecocash', 'EcoCash'], ['onemoney', 'OneMoney'], ['web', 'Card or other']]
const FAILED = /cancel|fail|disputed|refund/i

// Pay the registration fee with Paynow (EcoCash / OneMoney PIN prompt, or the Paynow page for cards).
export default function PayBox({ manual, setManual }) {
  const { profile, contacts, kyc, refresh } = useAuth()
  const [method, setMethod] = useState('ecocash')
  const [phone, setPhone] = useState(contacts && contacts.phone ? '0' + cleanPh(contacts.phone) : '')
  const [st, setSt] = useState(null) // { ref, text, waiting, paid, failed }
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [other, setOther] = useState(false)
  const [kind, setKind] = useState('person')
  const amt = kind === 'company' ? FEE_CO : FEE
  const timer = useRef(null)
  const paidRef = kyc && kyc.pay_ref && /^Paynow/.test(kyc.pay_ref) ? kyc.pay_ref : null

  useEffect(() => () => clearTimeout(timer.current), [])

  function watch(ref, started) {
    clearTimeout(timer.current)
    const tick = async () => {
      try {
        const r = await checkPayment(ref)
        if (r.paid) { setSt({ ref, paid: true, text: 'Payment received ✓' }); refresh(); return }
        if (FAILED.test(r.status || '')) { setSt({ ref, failed: true, text: 'The payment was ' + String(r.status).toLowerCase() + '. You can try again.' }); return }
        if (Date.now() - started > 4 * 60 * 1000) { setSt({ ref, failed: true, text: 'We did not get a confirmation yet. If money left your wallet, tap Check again.' }); return }
        setSt((s) => ({ ...(s || {}), ref, waiting: true }))
      } catch (e) { setErr(e.message) }
      timer.current = setTimeout(tick, 5000)
    }
    timer.current = setTimeout(tick, 4000)
  }

  // Coming back from the Paynow page (card payments): check that payment.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('paid')
    if (ref && !paidRef) { setSt({ ref, waiting: true, text: 'Checking your payment...' }); watch(ref, Date.now()) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function pay() {
    setErr(''); setBusy(true)
    try {
      const r = await startPayment(method, phone, kind)
      if (r.redirect) { window.location.href = r.redirect; return }
      setSt({ ref: r.reference, waiting: true, text: r.instructions || 'Check your phone and enter your PIN to approve the payment.' })
      watch(r.reference, Date.now())
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }

  if (paidRef) {
    return <div className="note" style={{ borderColor: '#2ea043' }}>{'✓'} Registration fee paid ({paidRef}).</div>
  }

  return (
    <div className="kd" style={{ borderColor: 'var(--ac)' }}>
      <b>Pay the registration fee</b>
      <div className="sub">{(profile && profile.plan ? profile.plan + ' registration' : 'Registration') + ': paid once through Paynow.'}</div>
      <div className="sub" style={{ marginTop: 10, fontWeight: 700 }}>I am registering as</div>
      <div className="row" style={{ gap: 6, margin: '6px 0 2px' }}>
        {[['person', 'Myself', FEE], ['company', 'A company', FEE_CO]].map((k) => (
          <button key={k[0]} className={'opt' + (kind === k[0] ? ' on' : '')} onClick={() => setKind(k[0])}
            style={{ flex: 1, margin: 0, padding: '10px 6px', textAlign: 'center', fontWeight: 700,
              background: kind === k[0] ? 'var(--ac)' : 'var(--card)', color: kind === k[0] ? 'var(--ac2)' : 'var(--tx)',
              borderColor: kind === k[0] ? 'var(--ac)' : 'var(--bd)' }}>{k[1]}<span style={{ display: 'block', fontWeight: 400, fontSize: 12 }}>{k[2]}</span></button>
        ))}
      </div>
      {kind === 'company' && <div className="sub">Add your company registration in your documents so our team can confirm it.</div>}
      <div className="sub" style={{ marginTop: 10, fontWeight: 700 }}>Pay with</div>
      <div className="row" style={{ gap: 6, margin: '6px 0 4px' }}>
        {METHODS.map((m) => (
          <button key={m[0]} className={'opt' + (method === m[0] ? ' on' : '')} onClick={() => setMethod(m[0])}
            style={{ flex: 1, margin: 0, padding: '10px 6px', textAlign: 'center', fontWeight: 700,
              background: method === m[0] ? 'var(--ac)' : 'var(--card)', color: method === m[0] ? 'var(--ac2)' : 'var(--tx)',
              borderColor: method === m[0] ? 'var(--ac)' : 'var(--bd)' }}>{m[1]}</button>
        ))}
      </div>
      {method !== 'web' ? <>
        <label>{method === 'ecocash' ? 'EcoCash' : 'OneMoney'} number</label>
        <input className="payref" type="tel" inputMode="numeric" placeholder="e.g. 0771234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </> : <div className="sub" style={{ marginTop: 6 }}>You will go to Paynow{'’'}s secure page to pay by Visa, Mastercard, ZimSwitch or another method, then come back here.</div>}

      {st && st.text && <div className={st.failed ? 'warn' : 'note'} style={{ borderColor: st.paid ? '#2ea043' : 'var(--ac)' }}>
        {st.text}{st.waiting && !st.paid && !st.failed && <div className="sub" style={{ marginTop: 4 }}>Waiting for confirmation...</div>}
      </div>}
      {err && <div className="warn">{err}</div>}

      {st && st.failed && st.ref && <button className="btn g" onClick={() => { setSt({ ...st, failed: false, waiting: true, text: 'Checking again...' }); watch(st.ref, Date.now()) }}>Check again</button>}
      {!(st && (st.paid || (st.waiting && !st.failed))) && <button className="btn" onClick={pay} disabled={busy}><Busy on={busy} text="Starting payment…">{'Pay ' + amt}</Busy></button>}

      <button className="lnk" style={{ marginTop: 10 }} onClick={() => setOther(!other)}>Paid another way (cash or bank transfer)?</button>
      {other && <>
        <label>Payment reference</label>
        <input className="payref" placeholder="Type your payment reference here" value={manual} onChange={(e) => setManual(e.target.value)} />
        <div className="sub">The OreLink team will check this reference before approving you.</div>
      </>}
    </div>
  )
}
