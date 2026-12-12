'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFeed, reloadFeed } from '../../lib/feed.js'
import { norm, money } from '../../lib/prices.js'

// Admin: add, change or remove a price. Local prices are the Zimbabwe
// prices and exchange rates; international are world market prices.
const BLANK = { k: 'intl', s: '', n: '', u: '', p: '', c: '', g: '', h: '', l: '', o: '', gr: '', sr: '', im: '' }

export default function QuoteAdmin() {
  const { isAdmin } = useAuth()
  const { quotes } = useFeed()
  const [f, setF] = useState(BLANK)
  const [msg, setMsg] = useState('')
  const box = useRef(null)
  // The Edit button on a price card opens that price here.
  useEffect(() => {
    function onEdit(e) {
      const raw = quotes.find((x) => x.sym === e.detail)
      if (!raw) return
      edit(raw, norm(raw))
      if (box.current) box.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    window.addEventListener('pr-edit', onEdit)
    return () => window.removeEventListener('pr-edit', onEdit)
  })
  if (!isAdmin) return null
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const rows = quotes.map((q) => ({ raw: q, q: norm(q) })).sort((a, b) => (a.q.kind < b.q.kind ? 1 : a.q.kind > b.q.kind ? -1 : a.q.sort - b.q.sort))

  async function save() {
    const sym = f.s.trim().toUpperCase().replace(/\s+/g, '')
    if (!sym || !f.n.trim() || f.p === '' || isNaN(+f.p) || +f.p <= 0) { setMsg('Enter a symbol, a name and a price'); return }
    const old = quotes.find((x) => x.sym === sym)
    const real = old && !old.sample
    const pct = f.c !== '' ? +f.c : real && +old.price ? ((+f.p - +old.price) / +old.price) * 100 : 0
    const chg = f.g !== '' ? +f.g : real ? +f.p - +old.price : 0
    const { error } = await supabase.from('quotes').upsert({
      sym, kind: f.k, name: f.n.trim(), unit: f.u.trim() || null, price: +f.p,
      pct: Math.round(pct * 100) / 100, chg: Math.round(chg * 100) / 100,
      hi: f.h.trim() || null, lo: f.l.trim() || null, sort: f.o === '' ? 100 : +f.o || 0,
      sample: false, updated_at: new Date().toISOString(),
      ...(f.k === 'local' ? { grade: f.gr.trim() || null, src: f.sr.trim() || null, img: f.im.trim() || null } : {}),
    })
    if (error) { setMsg('Could not save: ' + error.message); return }
    setF({ ...BLANK, k: f.k }); setMsg('Saved ✓'); reloadFeed()
  }
  function edit(raw, q) {
    setF({ k: q.kind, s: raw.sym, n: q.name, u: q.unit, p: String(raw.price), c: '', g: '', h: raw.hi || '', l: raw.lo || '', o: String(q.sort), gr: raw.grade || '', sr: raw.src || '', im: raw.img || '' })
    setMsg(raw.sample ? 'This is a sample price. Enter the real figure and save: it then shows as set by the OreLink team.' : 'Change the price and save. Leave % change empty to work it out from the old price.')
  }
  async function del(sym) {
    if (!window.confirm('Remove ' + sym + ' from the Prices page?')) return
    await supabase.from('quotes').delete().eq('sym', sym); reloadFeed()
  }

  return (
    <div className="card pr-admin" ref={box}>
      <div className="big">Prices (admin)</div>
      <div className="sub">Saving a symbol that already exists updates it. Members' price alerts fire when you save.</div>
      {rows.length > 0 && (
        <div className="pr-admin-l">
          {rows.map(({ raw, q }) => (
            <div key={raw.sym}>
              <span><b>{q.name}</b> <span className="sub">{raw.sym} · {q.kind === 'local' ? 'Local' : 'International'}{q.sample ? ' · sample' : ''}</span></span>
              <span>{money(q.price)} <span className="sub">{q.unit}</span></span>
              <button className="lnk" onClick={() => edit(raw, q)}>Edit</button>
              <button className="lnk" onClick={() => del(raw.sym)} aria-label={'Remove ' + raw.sym}>{'✕'}</button>
            </div>
          ))}
        </div>
      )}
      <label>Where it shows</label>
      <select value={f.k} onChange={set('k')}><option value="local">Local prices · Zimbabwe</option><option value="intl">International prices</option></select>
      <label>Symbol (short code)</label><input placeholder={f.k === 'local' ? 'e.g. ZW-GOLD, USDZIG' : 'e.g. XAU'} value={f.s} onChange={set('s')} />
      <label>Name</label><input placeholder={f.k === 'local' ? 'e.g. Gold, licensed buying price' : 'e.g. Gold'} value={f.n} onChange={set('n')} />
      <label>Unit</label><input placeholder={f.k === 'local' ? 'e.g. USD / gram, ZiG per USD 1' : 'e.g. USD / troy ounce'} value={f.u} onChange={set('u')} />
      <label>Price</label><input type="number" step="any" inputMode="decimal" value={f.p} onChange={set('p')} />
      <label>% change today (optional)</label><input type="number" step="any" value={f.c} onChange={set('c')} placeholder="Worked out from the old price if empty" />
      <label>Order on the page (optional)</label><input type="number" value={f.o} onChange={set('o')} placeholder="1 shows first" />
      {f.k === 'local' && <>
        <label>Grade or detail (optional)</label><input value={f.gr} onChange={set('gr')} placeholder="e.g. SG 90% and above" />
        <label>Where the price comes from</label><input value={f.sr} onChange={set('sr')} placeholder="e.g. Fidelity Gold Refinery" />
        <label>Photo link (optional)</label><input value={f.im} onChange={set('im')} placeholder="e.g. /prices/gold.jpg" />
      </>}
      {f.k === 'intl' && <>
        <label>52-week high (optional)</label><input value={f.h} onChange={set('h')} />
        <label>52-week low (optional)</label><input value={f.l} onChange={set('l')} />
      </>}
      {msg && <div className={/^Saved/.test(msg) ? 'note' : 'warn'}>{msg}</div>}
      <button className="btn" onClick={save}>Save price</button>
    </div>
  )
}
