'use client'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { CTRY, PROV } from '../../lib/constants.js'
import { kycReq } from '../../lib/util.js'
import { kycLabel, saveKyc, uploadKycDoc, signedUrls, saveChecks, ID_TYPES } from '../../lib/kyc.js'
import PayBox from '../PayBox.jsx'
import LiveSelfie from '../verify/LiveSelfie.jsx'
import Checks from '../verify/Checks.jsx'
import { Busy } from '../Loader.jsx'

// Documents the free reader checks (mining/trading papers and permits).
const READ_KEYS = ['biz1', 'exp']

export function Kst({ d }) {
  if (!d) return <span className="kst no">Not uploaded</span>
  if (d.status === 'ok') return <span className="kst ok">Verified</span>
  if (d.status === 'rej') return <span className="kst rj">Rejected</span>
  return <span className="kst pe">Pending review</span>
}

export function Kthumb({ d, url }) {
  if (!d || !url) return null
  if (d.content_type === 'application/pdf') {
    return <div className="sub" style={{ marginTop: 8 }}><a href={url} target="_blank" rel="noopener noreferrer">Open uploaded PDF</a></div>
  }
  return <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Uploaded document" /></a>
}

// Member's "Verify your account" card (prototype verCentre).
export default function VerCentre() {
  const { user, profile, kyc, docs, status, refresh } = useAuth()
  const uid = user && user.id
  const k = kyc || {}
  const idt = k.id_type || 'nid'
  const dd = {}
  ;(docs || []).forEach((x) => { dd[x.doc_key] = x })
  const req = kycReq(profile, idt)
  const keys = req.concat(['biz2'])
  const done = req.filter((x) => dd[x]).length
  const rej = keys.filter((x) => dd[x] && dd[x].status === 'rej')
  const pend = status === 'pending'

  const [urls, setUrls] = useState({})
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [vmsg, setVmsg] = useState('')
  const [det, setDet] = useState(k.details || {})
  const [pay, setPay] = useState('')
  const [dc, setDc] = useState(false)
  const [sending, setSending] = useState(false)
  const [cam, setCam] = useState(false)
  const [work, setWork] = useState({}) // doc key -> what the automatic check is doing
  const [found, setFound] = useState({}) // doc key -> checks just worked out (shown even before the SQL is run)
  const working = (key, t) => setWork((w) => ({ ...w, [key]: t }))

  const docKey = (docs || []).map((x) => x.path + x.uploaded_at).join('|')
  useEffect(() => {
    let live = true
    signedUrls((docs || []).map((x) => x.path)).then((u) => { if (live) setUrls(u) })
    return () => { live = false }
  }, [docKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load saved details once; later refreshes (e.g. after an upload) must not wipe what is being typed.
  const inited = useRef(false)
  useEffect(() => {
    if (!inited.current && kyc) { inited.current = true; setDet((d) => ({ ...(kyc.details || {}), ...d })) }
  }, [kyc])

  async function onFile(key, e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    setBusy(key); setMsg('')
    try {
      if (!kyc) await saveKyc(uid, { id_type: idt })
      await uploadKycDoc(uid, key, f)
      await refresh()
    } catch (x) {
      setMsg('Upload failed. Try a smaller photo or a different file. (' + (x.message || x) + ')')
      setBusy(''); return
    }
    setBusy('')
    if (READ_KEYS.includes(key)) readDoc(key, f)
    if (key === 'selfie') keepResult('selfie', { kind: 'face', at: new Date().toISOString(), live: { blink: false, turn: false }, match: null }, true)
    if (key === 'id_front' && f.type !== 'application/pdf' && dd.selfie && dd.selfie.checks) compare(null, URL.createObjectURL(f))
  }

  // Show a result straight away and save it on the document for the OreLink team.
  async function keepResult(key, checks, thenCompare) {
    setFound((x) => ({ ...x, [key]: checks }))
    await saveChecks(uid, key, checks)
    if (thenCompare) compare(checks)
  }

  // Document reader: runs on this device, then saves what it found.
  async function readDoc(key, file) {
    if (file.type === 'application/pdf') { keepResult(key, { kind: 'doc', pdf: true, at: new Date().toISOString() }); return }
    working(key, 'Reading your document… 0%')
    try {
      const { readText, analyse } = await import('../../lib/docCheck.js')
      const r = await readText(file, (p) => working(key, 'Reading your document… ' + Math.round(p * 100) + '%'))
      await keepResult(key, analyse(r.text, r.conf, { name: profile && profile.name }))
    } catch (x) {
      setMsg('We could not read that document automatically. It is uploaded; the team will check it by eye.')
    }
    working(key, '')
  }

  // Face match: compare the live selfie with the front of the ID.
  async function compare(base, idSrcOverride) {
    const cur = base || found.selfie || (dd.selfie && dd.selfie.checks) || { kind: 'face', live: { blink: false, turn: false } }
    let idSrc = idSrcOverride
    if (!idSrc) {
      const idd = dd.id_front
      if (!idd || idd.content_type === 'application/pdf') {
        return keepResult('selfie', { ...cur, match: { ok: false, why: 'Upload the front of your ID as a photo and we compare them.' } })
      }
      idSrc = urls[idd.path] || (await signedUrls([idd.path]))[idd.path]
    }
    const selfiePath = uid + '/selfie.jpg'
    const selfieSrc = (await signedUrls([selfiePath]))[selfiePath]
    if (!idSrc || !selfieSrc) return
    working('selfie', 'Comparing your selfie with your ID…')
    try {
      const { matchFaces } = await import('../../lib/faceCheck.js')
      const m = await matchFaces(selfieSrc, idSrc)
      await keepResult('selfie', { ...cur, at: new Date().toISOString(), match: m })
    } catch (x) {
      await keepResult('selfie', { ...cur, match: { ok: false, why: 'The comparison could not load. The team will compare them by eye.' } })
    }
    working('selfie', '')
  }

  // Live selfie finished: upload the still photo, then compare it with the ID.
  async function onLive({ blob, live }) {
    setCam(false); setBusy('selfie'); setMsg('')
    try {
      if (!kyc) await saveKyc(uid, { id_type: idt })
      await uploadKycDoc(uid, 'selfie', new File([blob], 'selfie.jpg', { type: 'image/jpeg' }))
      await refresh()
    } catch (x) {
      setMsg('Could not save your selfie. (' + (x.message || x) + ')'); setBusy(''); return
    }
    setBusy('')
    await keepResult('selfie', { kind: 'face', at: new Date().toISOString(), live, match: null }, true)
  }

  async function setIdType(v) { await saveKyc(uid, { id_type: v }); refresh() }

  // Selects save straight away; typed fields save when you leave the box.
  function setD(key, v, persist = true) {
    const nx = { ...det, [key]: v }
    setDet(nx)
    if (persist) saveKyc(uid, { details: nx, id_type: idt })
  }
  const keep = () => saveKyc(uid, { details: det, id_type: idt })

  async function submit() {
    if (!req.every((x) => dd[x])) { setVmsg('Upload all the required documents first'); return }
    if (!det.dob || (Date.now() - new Date(det.dob)) / 31557600000 < 18) { setVmsg('Enter your date of birth. You must be 18 or older.'); return }
    if (!(det.adr || '').trim() || !(det.town || '').trim()) { setVmsg('Enter your address and town or city.'); return }
    const payRef = (kyc && kyc.pay_ref) || pay.trim()
    if (!payRef) { setVmsg('Pay the registration fee first (or enter your payment reference)'); return }
    if (!dc) { setVmsg('Please confirm these documents are genuine and belong to you'); return }
    setVmsg(''); setSending(true)
    const full = { cob: 'Zimbabwe', cit: 'Zimbabwe', idc: 'Zimbabwe', ...det }
    const { error } = await saveKyc(uid, { id_type: idt, details: full, pay_ref: pay.trim() || (kyc && kyc.pay_ref) || null, submitted: true, submitted_at: new Date().toISOString() })
    setSending(false)
    if (error) { setVmsg('Could not submit: ' + error.message); return }
    refresh()
  }

  const idDone = dd.id_front && (idt === 'passport' || dd.id_back)
  const steps = [['Identity', idDone], ['Address', dd.addr], ['Selfie', dd.selfie], ['Business', dd.biz1], ['Review', pend || status === 'verified']]
  const bn = rej.length ? 'Needs changes: re-upload the rejected documents.'
    : pend ? 'Submitted. The team is reviewing your documents.'
      : done === req.length ? 'All documents uploaded. Add your payment reference and submit.'
        : 'Step ' + (done + 1) + ' of ' + req.length + ': ' + done + ' of ' + req.length + ' documents uploaded.'

  const opts = (a) => a.map((x, n) => <option key={n}>{x}</option>)

  return (
    <div className="card">
      <div className="big">Verify your account</div>
      <div className="sub">Upload your documents so the OreLink team can confirm who you are. This protects every buyer and seller. Your documents are used only for verification.</div>
      <div className="steps">{steps.map((x) => <i key={x[0]} className={x[1] ? 'on' : ''}>{x[0]}</i>)}</div>
      <div className="note" style={{ borderColor: 'var(--ac)' }}>{bn}</div>
      {msg && <div className="warn">{msg}</div>}

      <label>Identity document type</label>
      <select value={idt} onChange={(e) => setIdType(e.target.value)} disabled={pend}>
        {ID_TYPES.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}
      </select>

      {keys.map((key) => {
        const lb = kycLabel(key, profile), d = dd[key]
        const locked = d && d.status !== 'rej' && (pend || d.status === 'ok')
        const acc = key === 'selfie' ? 'image/*' : 'image/*,application/pdf'
        return (
          <div className="kd" key={key}>
            <div className="row"><b>{lb[0]}</b><Kst d={d} /></div>
            <div className="sub" style={{ marginTop: 4 }}>{lb[1]}</div>
            {d && d.status === 'rej' && <div className="warn">Rejected: {d.reason || 'Please upload it again.'}</div>}
            <Kthumb d={d} url={d && urls[d.path]} />
            {d && <Checks c={found[key] || d.checks} />}
            {work[key] && <div className="ck-busy">{work[key]}</div>}
            {busy === key ? <div className="sub" style={{ marginTop: 8 }}>Uploading...</div>
              : locked ? null : key === 'selfie' ? <>
                <button type="button" className="kup" onClick={() => setCam(true)}>{d ? 'Take the live selfie again' : 'Take a live selfie'}</button>
                <label className="kup alt">Camera not working? Upload a photo instead
                  <input type="file" accept="image/*" capture="user" hidden onChange={(e) => onFile(key, e)} />
                </label>
              </> : (
                <label className="kup">{d ? 'Upload again' : 'Upload'}
                  <input type="file" accept={acc} hidden onChange={(e) => onFile(key, e)} />
                </label>
              )}
          </div>
        )
      })}

      {cam && <LiveSelfie onDone={onLive} onCancel={() => setCam(false)} />}

      {!(pend || status === 'verified') && <>
        <div className="kd">
          <b>Your details</b>
          <div className="sub">These must match your ID.</div>
          <label>Date of birth</label>
          <input type="date" value={det.dob || ''} onChange={(e) => setD('dob', e.target.value)} />
          <label>Country of birth</label>
          <select value={det.cob || 'Zimbabwe'} onChange={(e) => setD('cob', e.target.value)}>{opts(CTRY)}</select>
          <label>Citizenship</label>
          <select value={det.cit || 'Zimbabwe'} onChange={(e) => setD('cit', e.target.value)}>{opts(CTRY)}</select>
          <label>Country where your ID was issued</label>
          <select value={det.idc || 'Zimbabwe'} onChange={(e) => setD('idc', e.target.value)}>{opts(CTRY)}</select>
          <label>Address</label>
          <input value={det.adr || ''} onChange={(e) => setD('adr', e.target.value, false)} onBlur={keep} />
          <label>Town or city</label>
          <input value={det.town || ''} onChange={(e) => setD('town', e.target.value, false)} onBlur={keep} />
          <label>Province (optional)</label>
          <select value={det.prov || 'Select'} onChange={(e) => setD('prov', e.target.value === 'Select' ? '' : e.target.value)}>{opts(['Select'].concat(PROV))}</select>
        </div>
        <PayBox manual={pay} setManual={setPay} />
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: 'var(--tx)' }}>
          <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={dc} onChange={(e) => setDc(e.target.checked)} />
          <span>I confirm these documents are genuine and belong to me</span>
        </label>
        {vmsg && <div className="warn">{vmsg}</div>}
        <button className="btn" onClick={submit} disabled={sending}><Busy on={sending} text="Submitting…">Submit for review</Busy></button>
      </>}
    </div>
  )
}
