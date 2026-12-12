'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { DISTRICTS } from '../../lib/constants.js'
import { applyTheme, saveThemeLocal, lsTheme, applyMenu, saveMenuLocal, lsMenu } from '../../lib/theme.js'
import { cleanPh } from '../../lib/util.js'
import Badge from '../Badge.jsx'
import Seal from '../Seal.jsx'
import VerCentre from './VerCentre.jsx'
import DeleteAccount from '../DeleteAccount.jsx'
import { Busy } from '../Loader.jsx'

const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('')
const maskMail = (e) => { if (!e) return ''; const [a, b] = e.split('@'); return a.slice(0, Math.min(4, Math.max(1, a.length - 2))) + '•••@' + b }

// Profile page (prototype me()): verified summary or profile form, verification, settings.
// Line icons for the theme switch (no emoji)
const THEMES = [
  ['dark', 'Dark', <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />],
  ['light', 'Light', <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>],
  ['system', 'Match phone', <path d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18h2" />],
]

export default function Me() {
  const { user, profile, contacts, status, isV, verified, refresh, signOut } = useAuth()
  const [edit, setEdit] = useState(false)
  const [mail, setMail] = useState(null) // null = not changing the email
  const [f, setF] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile) setF({ name: profile.name, phone: contacts && contacts.phone ? '0' + cleanPh(contacts.phone) : '', role: profile.role, district: profile.district })
  }, [profile, contacts])

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function save() {
    if (!(f.name || '').trim()) { setMsg('Name is required'); return }
    const ph = cleanPh(f.phone)
    if (ph && ph.length < 9) { setMsg('Enter a valid phone number or leave it empty'); return }
    setBusy(true); setMsg('')
    const upd = { role: f.role, district: f.district }
    if (!isV) upd.name = f.name.trim()
    const a = await supabase.from('profiles').update(upd).eq('id', user.id)
    const b = await supabase.from('contacts').upsert({ user_id: user.id, phone: ph ? '+263' + ph : null })
    setBusy(false)
    setMsg(a.error || b.error ? 'Could not save: ' + (a.error || b.error).message : 'Saved ✓')
    if (!a.error && !b.error && isV) setEdit(false)
    refresh()
  }

  async function changeEmail() {
    const e = (mail || '').trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { setMsg('Enter a valid email address'); return }
    setBusy(true); setMsg('')
    const r = await supabase.auth.updateUser({ email: e })
    setBusy(false)
    if (r.error) setMsg('Could not change the email: ' + r.error.message)
    else { setMail(null); setMsg('Check both your old and new inbox and click the links to confirm the change.') }
  }

  const theme = (profile && profile.theme) || lsTheme() || 'dark'
  const [menu, setMenu] = useState(() => (typeof window === 'undefined' ? 'logo' : lsMenu()))
  function pickMenu(m) { setMenu(m); saveMenuLocal(m); applyMenu(m) }
  async function setTheme(v) {
    saveThemeLocal(v); applyTheme(v)
    await supabase.from('profiles').update({ theme: v }).eq('id', user.id)
    refresh()
  }

  if (!profile) return null
  return (
    <div className="pg2">
      {isV && !edit ? (
        <div className="card vp">
          <div className="vp-top">
            <span className="vp-av">{initials(profile.name)}<span className="vp-sl"><Seal z={26} /></span></span>
            <span className="vp-tx">
              <b className="vp-nm">{profile.name}<Seal z={20} /></b>
              <span className="sub">{profile.role === 'miner' ? 'Miner / seller' : 'Buyer'}{profile.district ? ' · ' + profile.district : ''}</span>
              <Badge status="verified" long />
            </span>
          </div>
          <div className="vp-r"><span>Phone (WhatsApp)</span><span>{contacts && contacts.phone ? '0' + cleanPh(contacts.phone).slice(0, 2) + ' ••• ' + cleanPh(contacts.phone).slice(-4) : 'Not added'}</span></div>
          <div className="vp-r"><span>Email</span><span>{maskMail(user && user.email)}</span></div>
          {verified && verified.verified_at && <div className="vp-r"><span>Verified since</span><span>{new Date(verified.verified_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>}
          {msg && <div className="sub" style={{ marginTop: 8 }}>{msg}</div>}
          <button className="btn g vp-ed" onClick={() => { setEdit(true); setMsg('') }}>Update details</button>
        </div>
      ) : (
      <div className="card">
        {isV ? <button className="lnk" onClick={() => { setEdit(false); setMail(null); setMsg('') }}>{'‹'} Back to profile</button>
          : <div className="row"><span className="big">{profile.name}</span><Badge status={status} /></div>}
        {isV && <div className="big" style={{ margin: '6px 0 4px' }}>Update details</div>}
        <label>{isV ? 'Verified name' : 'Name or company'}</label>
        <input value={f.name || ''} onChange={set('name')} disabled={isV} />
        {isV && <div className="sub vp-h">This matches your ID. To change it, contact OreLink support.</div>}
        <label>Phone (WhatsApp)</label><input type="tel" value={f.phone || ''} onChange={set('phone')} placeholder="077 123 4567" />
        <label>Email</label>
        {mail === null ? <>
          <input value={(user && user.email) || ''} disabled />
          <div className="sub vp-h">Your sign-in email. <button className="lnk" onClick={() => setMail('')}>Change email</button></div>
        </> : <>
          <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder="New email address" />
          <div className="sub vp-h">We send a confirmation link to the old and the new address. <button className="lnk" onClick={changeEmail} disabled={busy}>Send links</button> · <button className="lnk" onClick={() => setMail(null)}>Cancel</button></div>
        </>}
        <label>I am a</label>
        <select value={f.role || 'buyer'} onChange={set('role')}>
          <option value="miner">Miner / seller</option><option value="buyer">Buyer</option>
        </select>
        <label>Main district</label>
        <select value={f.district || DISTRICTS[0]} onChange={set('district')}>{DISTRICTS.map((x) => <option key={x}>{x}</option>)}</select>
        {msg && <div className="sub" style={{ marginTop: 8 }}>{msg}</div>}
        <button className="btn" onClick={save} disabled={busy}><Busy on={busy} text="Saving…">{isV ? 'Save changes' : 'Save profile'}</Busy></button>
      </div>
      )}

      {isV ? (
        <div className="card vcard">
          <div className="big" style={{ fontSize: 16 }}>What verified lets you do</div>
          <div className="vp-ok">
            <span>{'✓'} Post listings and buyer requests</span>
            <span>{'✓'} Make offers and sign OreLink deals</span>
            <span>{'✓'} Your seal shows on every listing and chat</span>
          </div>
        </div>
      ) : (
        <VerCentre />
      )}

      <div className="card">
        <div className="big">Settings</div>
        <div className="sub" style={{ marginTop: 2 }}>Appearance</div>
        <div className="thm">
          {THEMES.map((x) => (
            <button key={x[0]} type="button" aria-pressed={theme === x[0]} className={theme === x[0] ? 'on' : ''} onClick={() => setTheme(x[0])}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{x[2]}</svg>{x[1]}
            </button>
          ))}
        </div>
        <div className="thm-n">{theme === 'system' ? 'Follows your phone or laptop setting.' : 'Dark is the default.'}</div>
        {theme !== 'dark' && (
          <>
            <div className="sub" style={{ marginTop: 14 }}>Menu in light mode</div>
            <div className="thm thm2">
              {[['logo', 'Dark logo'], ['light', 'All light']].map((x) => (
                <button key={x[0]} type="button" aria-pressed={menu === x[0]} className={menu === x[0] ? 'on' : ''} onClick={() => pickMenu(x[0])}>
                  <i className={'mnu mnu-' + x[0]} aria-hidden="true"><b /><span /><span /><span /></i>{x[1]}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="big">Account</div>
        <div className="sub">Signed in as {maskMail(user && user.email)}</div>
        <button className="btn g" onClick={signOut}>Sign out</button>
      </div>

      {user && <DeleteAccount uid={user.id} />}
    </div>
  )
}
