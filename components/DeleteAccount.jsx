'use client'
import { useEffect, useState } from 'react'
import { useNavigate } from '../lib/nav.js'
import { activeDeals, deleteAccount, LEAVE_REASONS } from '../lib/account.js'
import { Busy } from './Loader.jsx'

// Delete account (design "OreLink – Account"): the red box on the profile
// page, the confirm screen, and the "finish your deals first" screen.
export default function DeleteAccount({ uid }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [deals, setDeals] = useState(null)
  const [why, setWhy] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!open) return
    setDeals(null); setErr(''); setTyped('')
    activeDeals(uid).then(setDeals).catch(() => setDeals([]))
  }, [open, uid])

  async function go() {
    setBusy(true); setErr('')
    try {
      await deleteAccount(uid, why)
      nav('/welcome')
    } catch (x) {
      if (x.message === 'ACTIVE_DEALS') activeDeals(uid).then(setDeals)
      else setErr('Something went wrong. Please try again. (' + x.message + ')')
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className="card dacc">
        <div className="big">Delete account</div>
        <div className="sub">Close your OreLink account and remove your profile, listings and documents.</div>
        <button className="btn dacc-b" onClick={() => setOpen(true)}>Delete my account</button>
      </div>
    )
  }

  return (
    <div className="dacc-pg" role="dialog" aria-label="Delete your account">
      <div className="dacc-in">
        <button className="dacc-back" onClick={() => setOpen(false)}>{'‹'} Back to profile</button>
        {deals === null ? <div className="sub">Checking your deals…</div>
          : deals.length ? (
            <div className="card dacc-blk">
              <div className="big">Finish your deals first</div>
              <div className="sub">You can delete your account once nothing is in progress, so the other side is not left waiting.</div>
              {deals.map((d) => (
                <div key={d.id} className="dacc-deal">
                  <span><b>{d.title || 'Deal'}</b><small>{(d.deal || {}).st === 'active' ? 'Deal in progress' : 'Agreed, waiting for signatures'}</small></span>
                  <button onClick={() => nav('/chats?t=' + d.id)}>Open</button>
                </div>
              ))}
              <div className="sub" style={{ marginTop: 10 }}>Need help? <button className="lnk" onClick={() => nav('/help')}>Contact OreLink support</button>.</div>
            </div>
          ) : <>
            <h2>Delete your account?</h2>
            <div className="sub">Your account is closed straight away. You have <b>30 days</b> to change your mind: just sign in again. After that it is deleted for good.</div>
            <div className="card dacc-l">
              <span className="dacc-h">WHAT WE DELETE</span>
              {['Your profile, name and contact details', 'Your listings, photos and saved searches', 'Your ID, selfie and business documents', 'Your alerts and notification settings'].map((t) => <div key={t} className="dacc-i x"><i>×</i>{t}</div>)}
            </div>
            <div className="card dacc-l">
              <span className="dacc-h">WHAT WE KEEP</span>
              {['Records of finished deals and payments, without your name, for the period the law requires', 'Ratings you gave others, shown as “Former member”', 'Any paid subscription ends, with no refund for unused time'].map((t) => <div key={t} className="dacc-i"><i>•</i>{t}</div>)}
            </div>
            <label>Why are you leaving? (optional)</label>
            <select value={why} onChange={(e) => setWhy(e.target.value)}>
              <option value="">Choose a reason</option>
              {LEAVE_REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            <label>Type <b>DELETE</b> to confirm</label>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" />
            {err && <div className="warn">{err}</div>}
            <button className="btn dacc-go" disabled={typed.trim().toUpperCase() !== 'DELETE' || busy} onClick={go}><Busy on={busy} text="Deleting…">Delete my account</Busy></button>
          </>}
      </div>
    </div>
  )
}
