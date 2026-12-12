'use client'
import { useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { DISTRICTS, MINERALS, ECAT, SVC } from '../../lib/constants.js'
import { LICT, FUELT, FUELIC, MT_NAMES, uploadPhoto } from '../../lib/market.js'
import { specFor } from '../../lib/mineralSpec.js'
import { Lock } from './Market.jsx'
import { Busy } from '../Loader.jsx'

export function Legal() {
  return <div className="legal"><b>Trade legally.</b> Gold and other regulated minerals must be sold and bought through licensed channels. Check the other side{'’'}s licence or permit with the issuing office before you pay or hand over minerals. OreLink does not check or guarantee any licence.</div>
}
export function FuelLegal() {
  return <div className="legal"><b>Trade legally.</b> Fuel must be bought from and sold by licensed suppliers. Check the other side{'’'}s licence with the issuing office before you pay or accept delivery, and store and move fuel safely. OreLink does not check or guarantee any licence.</div>
}

const TYPES = [['min', 'Trade minerals'], ['eq', 'Equipment'], ['fuel', 'Fuel & energy'], ['mine', 'Mine for sale'], ['svc', 'Service or supplier']]
const BACK = { min: 'min', eq: 'eq', fuel: 'fuel', mine: 'mine', svc: 'svc' }

// Post a listing (prototype post()). Verified members only; the database checks this too.
export default function Post() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { user, profile, isV } = useAuth()
  const t0 = qs.get('type')
  const [type, setType] = useState(TYPES.some((x) => x[0] === t0) ? t0 : 'min')
  const [f, setF] = useState({ d: (profile && profile.district) || DISTRICTS[0] })
  const [file, setFile] = useState(null)
  const [loc, setLoc] = useState(null)
  const [locMsg, setLocMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [svC, setSvC] = useState(0)

  if (!isV) return <div className="pgn"><h2 style={{ margin: '10px 0' }}>Post a listing</h2><Lock /></div>

  const v = (k, d) => (f[k] == null ? (d == null ? '' : d) : f[k])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const opts = (a) => a.map((x, i) => <option key={i}>{x}</option>)

  function getLoc() {
    if (!navigator.geolocation) { setLocMsg('Location is not available on this device or browser.'); return }
    setLocMsg('Getting your location...')
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }); setLocMsg('Location added ✓') },
      () => setLocMsg('Could not get your location. The district will be used.'),
      { timeout: 10000 })
  }

  async function publish() {
    setErr('')
    let table, row
    const base = { user_id: user.id, district: v('d'), lat: loc ? loc.lat : null, lng: loc ? loc.lng : null }
    if (type === 'min') {
      const k = v('k', 'supply'), m = v('m', MINERALS[0])
      const sp = specFor(m, v('fm'), k)
      const lt = sp.lic.includes(v('lt')) ? v('lt') : 'Select'
      const u = sp.units.includes(v('u')) ? v('u') : sp.units[0]
      if (!v('qty') || +v('qty') <= 0) return setErr('Enter a quantity')
      if (k === 'supply') {
        if (!v('pr').trim()) return setErr('Enter the ' + (sp.perWord(u) || sp.price.label).replace(' (USD)', '').toLowerCase() + ' so buyers can compare')
        if (lt === 'Select') return setErr('Choose your licence or permit type')
        if (sp.needsLicence && (lt === LICT[7] || !v('ln').trim())) return setErr(m + ' listings need a licence or permit type and number')
      }
      table = 'listings'
      const priceTxt = /usd|\$/i.test(v('pr')) ? v('pr') : 'USD ' + v('pr').trim() + '/' + ({ g: 'g', kg: 'kg', tonnes: 't', ct: 'ct' }[u] || u)
      row = { ...base, kind: k, fuel: false, mineral: m, qty: +v('qty'), unit: u, grade: v('g'), assay: v('as', 'no'), lic_type: lt, lic_no: v('ln'), price: v('pr').trim() ? priceTxt : '', notes: (sp.form === 'ore' ? '[Gold ore] ' : '') + v('n') }
    } else if (type === 'fuel') {
      const k = v('fu_k', 'supply'), ty = v('fu_t', FUELT[0]), lt = v('fu_l', 'Select')
      if (!v('fu_q') || +v('fu_q') <= 0) return setErr('Enter a quantity')
      if (k === 'supply') {
        if (!v('fu_p').trim()) return setErr('Enter the price per unit')
        if (lt === 'Select') return setErr('Choose your licence or registration type')
        if (/diesel|petrol|paraffin|lpg/i.test(ty) && (lt === FUELIC[6] || !v('fu_ln').trim())) return setErr('Fuel listings need a licence type and number')
      }
      table = 'listings'
      row = { ...base, kind: k, fuel: true, mineral: ty, title: v('fu_n') || ty + (k === 'supply' ? ' for sale' : ' wanted'), qty: +v('fu_q'), unit: v('fu_u', 'litres'), grade: v('fu_g'), lic_type: lt, lic_no: v('fu_ln'), price: v('fu_p'), notes: v('fu_o') }
    } else if (type === 'mine') {
      if (!v('mn_t').trim()) return setErr('Enter the mine name')
      const nt = 'Mineral: ' + v('mn_m', MT_NAMES[0]) + '. Registration: ' + v('mn_r', 'Registered claim') + '.' + (v('mn_a') ? ' Size: ' + v('mn_a') + '.' : '') + (v('mn_n') ? ' ' + v('mn_n') : '')
      table = 'equipment'
      row = { ...base, title: v('mn_t'), cat: 'Mines for sale', mine: true, cond: 'For sale', price: v('mn_p'), notes: nt }
    } else if (type === 'eq') {
      if (!v('et').trim()) return setErr('Enter the item')
      table = 'equipment'
      row = { ...base, title: v('et'), cat: v('ec', ECAT[0]), cond: v('eo', 'Used'), mine: false, price: v('ep'), notes: v('en') }
    } else {
      if (!v('sv_t').trim()) return setErr('Enter a title')
      const sc = SVC[svC]
      table = 'services'
      row = { ...base, cat: sc.c, sub: sc.s ? v('sv_s', sc.s[0]) : '', title: v('sv_t'), price: v('sv_p'), notes: v('sv_n') }
    }
    setBusy(true)
    try {
      row.img_path = await uploadPhoto(user.id, file)
      const { data, error } = await supabase.from(table).insert(row).select('id').single()
      if (error) throw new Error(error.message)
      nav('/listing?ref=' + table + ':' + data.id)
    } catch (x) {
      setErr('Could not publish: ' + (x.message || x))
    }
    setBusy(false)
  }

  const district = <><label>District</label><select value={v('d')} onChange={set('d')}>{opts(DISTRICTS)}</select></>
  const photo = (lbl) => <><label>{lbl || 'Photo (optional)'}</label><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files && e.target.files[0])} /></>
  const submit = (lbl) => <>
    {err && <div className="warn">{err}</div>}
    <button className="btn" onClick={publish} disabled={busy}><Busy on={busy} text="Publishing…">{lbl}</Busy></button>
  </>

  const sp = specFor(v('m', MINERALS[0]), v('fm'), v('k', 'supply'))
  const unit = sp.units.includes(v('u')) ? v('u') : sp.units[0]
  let form
  if (type === 'min') {
    form = <div className="card">
      <label>I want to</label>
      <select value={v('k', 'supply')} onChange={set('k')}><option value="supply">Sell minerals</option><option value="demand">Buy minerals</option></select>
      <label>Mineral</label><select value={v('m', MINERALS[0])} onChange={(e) => setF({ ...f, m: e.target.value, u: '', lt: 'Select', fm: '' })}>{opts(MINERALS)}</select>
      {sp.forms && <><label>Form</label><select value={sp.form} onChange={(e) => setF({ ...f, fm: e.target.value, u: '' })}>{sp.forms.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></>}
      <label>Quantity</label>
      <div className="row"><input type="number" min="0" inputMode="decimal" placeholder={sp.units[0] === 'ct' ? 'e.g. 25' : sp.units[0] === 'tonnes' ? 'e.g. 30' : 'e.g. 350'} value={v('qty')} onChange={set('qty')} />
        {sp.units.length > 1
          ? <select style={{ width: 110 }} value={unit} onChange={set('u')}>{opts(sp.units)}</select>
          : <span className="tag" style={{ padding: 12, minWidth: 80, textAlign: 'center' }}>{unit}</span>}</div>
      <label>{sp.grade.label}</label><input placeholder={sp.grade.ph} value={v('g')} onChange={set('g')} />
      <label>{sp.assay === 'Valuation certificate available' ? 'Valuation' : 'Assay'}</label><select value={v('as', 'no')} onChange={set('as')}><option value="no">{sp.assay === 'Valuation certificate available' ? 'Not valued' : 'Not assayed'}</option><option value="yes">{sp.assay}</option></select>
      {district}
      <label>{sp.perWord(unit) || sp.price.label}</label><input inputMode="decimal" placeholder={sp.price.ph} value={v('pr')} onChange={set('pr')} />
      <label>Licence or permit</label><select value={sp.lic.includes(v('lt')) ? v('lt') : 'Select'} onChange={set('lt')}>{opts(sp.lic)}</select>
      <label>Licence or permit number</label><input placeholder="As shown on your document" value={v('ln')} onChange={set('ln')} />
      <div className="legal"><b>{v('m', MINERALS[0])}:</b> {sp.note}</div>
      <Legal />
      <label>Notes</label><textarea rows={2} value={v('n')} onChange={set('n')} />
      {photo()}
      <div className="sub" style={{ marginTop: 8 }}>Do not enter exact site coordinates here. Share them only with verified parties.</div>
      {submit('Publish listing')}
    </div>
  } else if (type === 'fuel') {
    form = <div className="card">
      <label>I want to</label><select value={v('fu_k', 'supply')} onChange={set('fu_k')}><option value="supply">Sell</option><option value="demand">Buy</option></select>
      <label>Fuel or energy type</label><select value={v('fu_t', FUELT[0])} onChange={set('fu_t')}>{opts(FUELT)}</select>
      <label>Product name (optional)</label><input placeholder="e.g. Diesel 50ppm, 210 litre drums" value={v('fu_n')} onChange={set('fu_n')} />
      <label>Specification</label><input placeholder="e.g. 50ppm sulphur, 48 kg cylinders, 550 W panels" value={v('fu_g')} onChange={set('fu_g')} />
      <label>Quantity</label><input type="number" inputMode="decimal" value={v('fu_q')} onChange={set('fu_q')} />
      <label>Unit</label><select value={v('fu_u', 'litres')} onChange={set('fu_u')}><option>litres</option><option>kg</option><option>tonnes</option><option>units</option></select>
      <label>Price per unit</label><input placeholder="e.g. USD 1.40/litre" value={v('fu_p')} onChange={set('fu_p')} />
      <label>Delivery area</label><select value={v('d')} onChange={set('d')}>{opts(DISTRICTS)}</select>
      <label>Licence or registration</label><select value={v('fu_l', 'Select')} onChange={set('fu_l')}>{opts(FUELIC)}</select>
      <label>Licence or registration number</label><input placeholder="As shown on your document" value={v('fu_ln')} onChange={set('fu_ln')} />
      {photo('Photo')}
      <label>Notes</label><textarea rows={2} placeholder="Delivery times, minimum order, storage" value={v('fu_o')} onChange={set('fu_o')} />
      <FuelLegal />
      {submit('Publish')}
    </div>
  } else if (type === 'mine') {
    form = <div className="card">
      <label>Mine name</label><input placeholder="e.g. Sunrise Gold Mine" value={v('mn_t')} onChange={set('mn_t')} />
      <label>Main mineral</label><select value={v('mn_m', MT_NAMES[0])} onChange={set('mn_m')}>{opts(MT_NAMES)}</select>
      <label>Registration</label><select value={v('mn_r', 'Registered claim')} onChange={set('mn_r')}>{opts(['Registered claim', 'Special grant', 'Mining lease', 'Other'])}</select>
      <label>Size or area (optional)</label><input placeholder="e.g. 24 hectares" value={v('mn_a')} onChange={set('mn_a')} />
      <label>Asking price</label><input placeholder="e.g. USD 150000" value={v('mn_p')} onChange={set('mn_p')} />
      {district}
      {photo('Photo')}
      <label>Notes</label><textarea rows={3} placeholder="Production history, equipment included, access, title documents" value={v('mn_n')} onChange={set('mn_n')} />
      {submit('Publish mine')}
    </div>
  } else if (type === 'eq') {
    form = <div className="card">
      <label>Item</label><input value={v('et')} onChange={set('et')} />
      <label>Category</label><select value={v('ec', ECAT[0])} onChange={set('ec')}>{opts(ECAT)}</select>
      <label>Condition</label><select value={v('eo', 'Used')} onChange={set('eo')}><option>Used</option><option>New</option></select>
      <label>Price</label><input placeholder="e.g. USD 1200" value={v('ep')} onChange={set('ep')} />
      {district}
      {photo('Photo')}
      <label>Notes</label><textarea rows={2} value={v('en')} onChange={set('en')} />
      {submit('Publish')}
    </div>
  } else {
    const c = SVC[svC]
    form = <div className="card">
      <label>Service category</label>
      <select value={svC} onChange={(e) => { setSvC(+e.target.value); setF({ ...f, sv_s: undefined }) }}>{SVC.map((x, i) => <option key={i} value={i}>{x.c}</option>)}</select>
      {c.s && <><label>Type of service</label><select value={v('sv_s', c.s[0])} onChange={set('sv_s')}>{opts(c.s)}</select></>}
      <label>Title</label><input placeholder="e.g. Drilling and blasting, Kadoma" value={v('sv_t')} onChange={set('sv_t')} />
      {district}
      <label>Price (optional)</label><input placeholder="e.g. From USD 50/hour" value={v('sv_p')} onChange={set('sv_p')} />
      {photo()}
      <label>Description</label><textarea rows={3} value={v('sv_n')} onChange={set('sv_n')} />
      {submit('Publish service')}
    </div>
  }

  return (
    <div className="pgn">
      <button className="lnk" onClick={() => nav('/market?mkt=' + BACK[type])}>{'←'} Marketplace</button>
      <h2 style={{ margin: '10px 0' }}>Post a listing</h2>
      <select value={type} onChange={(e) => { setType(e.target.value); setErr('') }} style={{ marginBottom: 8 }}>
        {TYPES.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}
      </select>
      <button className="btn g" onClick={getLoc} style={{ marginTop: 6 }}>{'📍'} Use my current location</button>
      {locMsg && <div className="sub" style={{ margin: '6px 2px' }}>{locMsg}</div>}
      {form}
    </div>
  )
}
