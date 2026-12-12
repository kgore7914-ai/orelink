'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { code, DESK, DEAL_STATE, fmt, flushWhatsApp } from '../../lib/deal.js'
import { ago } from '../../lib/market.js'

// The OreLink team's deal desk: run each deal step by step, record assays,
// ask the parties questions, and manage partner labs.
const FILTERS = [['active', 'OreLink running'], ['accepted', 'Signing'], ['offer', 'Negotiating'], ['done', 'Completed']]

function DealAdmin({ t, P, C, labs, questions, onChange }) {
  const [open, setOpen] = useState(false)
  const [x, setX] = useState(null)
  const [note, setNote] = useState('')
  const [af, setAf] = useState({ seal_no: '', place: '', result: '', unit: '%', element: '', method: '' })
  const [file, setFile] = useState(null)
  const [qq, setQq] = useState({ q: '', to: '' })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const loadMore = useCallback(async () => {
    const [sg, as] = await Promise.all([
      supabase.from('deal_signatures').select('*').eq('thread_id', t.id),
      supabase.from('assays').select('*').eq('thread_id', t.id).order('created_at', { ascending: false }).limit(1),
    ])
    setX({ sigs: sg.data || [], assay: (as.data || [])[0] || null })
  }, [t.id])
  useEffect(() => { if (open) loadMore() }, [open, loadMore])

  async function rpc(fn, args, ok) {
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setMsg(error.message); return false }
    flushWhatsApp(t.id)
    setMsg(ok || 'Done ✓'); loadMore(); onChange()
    return true
  }
  async function step(k) {
    if (await rpc('desk_update', { t: t.id, k, note: note.trim() || null, extra: {} }, 'Step recorded ✓')) setNote('')
  }
  async function assay(st) {
    const a = x && x.assay
    if (!a) return
    const info = { ...af }
    if (st === 'results') {
      if (!af.result) { setMsg('Enter the result.'); return }
      if (file) {
        setBusy(true)
        const path = t.id + '/cert-' + Date.now() + '.' + ((file.name.split('.').pop() || 'pdf').toLowerCase())
        const up = await supabase.storage.from('deals').upload(path, file, { upsert: false })
        setBusy(false)
        if (up.error) { setMsg('Could not upload the certificate: ' + up.error.message); return }
        info.cert_path = path
      }
    }
    rpc('admin_assay', { a: a.id, st, info }, 'Assay updated ✓')
  }

  const d = t.deal || {}
  const dk = t.desk || {}
  const cur = dk.step || ''
  const name = (u) => ((P[u] || {}).name || 'Member') + ' · ' + (((C[u] || {}).phone) || 'no phone')
  const buyer = t.buyer
  const olq = questions.filter((q) => q.asker === 'orelink')
  const a = x && x.assay
  const lab = a ? (labs.find((l) => l.id === a.lab_id) || {}) : {}

  return (
    <div className="card ad-deal" style={{ borderColor: d.st === 'active' ? 'var(--ac)' : undefined }}>
      <button className="lnk" style={{ padding: 0, width: '100%', textAlign: 'left', color: 'var(--tx)' }} onClick={() => setOpen(!open)}>
        <div className="row"><b>{t.title}</b><span className="tag">{DEAL_STATE[d.st] || d.st || 'Enquiry'}</span></div>
        <div className="sub">#OL-{code(t.id)} {'·'} {d.qty ? d.qty + ' at ' + d.price + ' · USD ' + fmt(d.total) : 'No offer yet'} {'·'} {ago(t.updated_at)}</div>
      </button>
      {open && <>
        <div className="sub" style={{ marginTop: 8 }}>Buyer: <b style={{ color: 'var(--tx)' }}>{name(buyer)}</b></div>
        <div className="sub">Seller: <b style={{ color: 'var(--tx)' }}>{name(buyer === t.owner ? t.other : t.owner)}</b></div>
        {x && x.sigs.length > 0 && <div className="row" style={{ justifyContent: 'flex-start', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
          {x.sigs.map((s) => <div key={s.user_id} className="kd" style={{ flex: '1 1 140px' }}>
            <div className="sub">{s.role} · {s.signed_name} · {new Date(s.signed_at).toLocaleString()}</div>
            <img src={s.signature} alt={'Signature of ' + s.signed_name} style={{ width: '100%', maxHeight: 70, objectFit: 'contain', background: '#10161d', borderRadius: 8 }} />
          </div>)}
        </div>}

        {d.st === 'active' && <>
          <div className="big" style={{ marginTop: 12 }}>Steps</div>
          <label>Note for this step (shown to both parties)</label>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Truck ABC 1234 left the site at 14:20" />
          <div className="ad-steps">
            {DESK.map((s) => {
              const done = !!(dk.steps || {})[s[0]]
              return (
                <div key={s[0]} className={'row ' + (done ? 'done' : cur === s[0] ? 'now' : '')}>
                  <span style={{ flex: 1, minWidth: 0 }}><b>{s[1]}</b>{done && <span className="sub"> {'·'} {(dk.steps[s[0]].note || '')} {new Date(dk.steps[s[0]].at).toLocaleDateString()}</span>}</span>
                  {!done && cur === s[0] && s[0] !== 'assay' && <button className="btn s" disabled={busy} onClick={() => step(s[0])}>Mark done</button>}
                  {!done && cur === s[0] && s[0] === 'assay' && <span className="sub">Done when both accept the lab result</span>}
                </div>
              )
            })}
          </div>

          <div className="big" style={{ marginTop: 14 }}>Assay</div>
          {!a ? <div className="note">No assay requested yet. The buyer or seller requests it from the deal room.</div> : <>
            <div className="sub">{lab.name || 'Lab'}{lab.city ? ' · ' + lab.city : ''} {'·'} {a.method === 'sampler' ? 'OreLink sampler' : 'Seller delivers sample'} {'·'} paid by {a.payer} {'·'} <b style={{ color: 'var(--ac)' }}>{a.status}</b></div>
            {a.status === 'results' || a.status === 'accepted' ? <div className="sub">Result: {fmt(a.result)} {a.result_unit} {a.element || ''} {a.seal_no ? '· seal ' + a.seal_no : ''}</div> : null}
            {['booked', 'sampled', 'at_lab'].includes(a.status) && <>
              <div className="ad-grid">
                <div><label>Seal tag</label><input value={af.seal_no} onChange={(e) => setAf({ ...af, seal_no: e.target.value })} placeholder="OL-S-0042" /></div>
                <div><label>Place</label><input value={af.place} onChange={(e) => setAf({ ...af, place: e.target.value })} placeholder="Shurugwi" /></div>
              </div>
              <div className="row" style={{ gap: 6, justifyContent: 'flex-start', marginTop: 8, flexWrap: 'wrap' }}>
                {a.status === 'booked' && <button className="btn s" disabled={busy} onClick={() => assay('sampled')}>Sample sealed</button>}
                {a.status === 'sampled' && <button className="btn s" disabled={busy} onClick={() => assay('at_lab')}>Received by lab</button>}
              </div>
              {a.status === 'at_lab' && <>
                <div className="ad-grid">
                  <div><label>Result</label><input inputMode="decimal" value={af.result} onChange={(e) => setAf({ ...af, result: e.target.value.replace(/[^\d.]/g, '') })} /></div>
                  <div><label>Unit</label><select value={af.unit} onChange={(e) => setAf({ ...af, unit: e.target.value })}><option>%</option><option>g/t</option><option>ppm</option></select></div>
                  <div><label>Element / grade</label><input value={af.element} onChange={(e) => setAf({ ...af, element: e.target.value })} placeholder="Cr2O3, Au, Li2O" /></div>
                  <div><label>Method</label><input value={af.method} onChange={(e) => setAf({ ...af, method: e.target.value })} placeholder="Fire assay, XRF" /></div>
                </div>
                <label>Lab certificate (PDF or photo)</label>
                <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
                <button className="btn s" style={{ marginTop: 8 }} disabled={busy} onClick={() => assay('results')}>Publish results</button>
              </>}
            </>}
            {!['accepted', 'cancelled', 'declined'].includes(a.status) && <button className="btn s g" style={{ marginTop: 8 }} disabled={busy} onClick={() => assay('cancelled')}>Cancel assay</button>}
          </>}
        </>}

        {['offer', 'accepted', 'active'].includes(d.st) && <>
          <div className="big" style={{ marginTop: 14 }}>Ask a party (in the app and on WhatsApp)</div>
          <div className="ad-grid">
            <div><label>Question</label><select value={qq.q} onChange={(e) => setQq({ ...qq, q: e.target.value })}>
              <option value="">Choose</option>{olq.map((q) => <option key={q.id} value={q.id}>{q.text}</option>)}
            </select></div>
            <div><label>Ask</label><select value={qq.to} onChange={(e) => setQq({ ...qq, to: e.target.value })}>
              <option value="">Choose</option><option value={buyer}>Buyer</option><option value={buyer === t.owner ? t.other : t.owner}>Seller</option>
            </select></div>
          </div>
          <button className="btn s" style={{ marginTop: 8 }} disabled={busy || !qq.q || !qq.to} onClick={() => rpc('ask_question', { t: t.id, q: qq.q, to_user: qq.to }, 'Question sent ✓')}>Send question</button>
        </>}

        {['offer', 'accepted', 'active'].includes(d.st) && (
          <button className="btn g" disabled={busy} onClick={() => { if (window.confirm('Cancel this deal for both parties?')) rpc('desk_update', { t: t.id, k: 'cancelled', note: note.trim() || null, extra: {} }, 'Deal cancelled') }}>Cancel this deal</button>
        )}
        {msg && <div className="note" style={{ borderColor: 'var(--ac)' }}>{msg}</div>}
      </>}
    </div>
  )
}

function Labs({ labs, reload }) {
  const [f, setF] = useState({ name: '', city: '', tests: '', fee: '', days: '' })
  const [msg, setMsg] = useState('')
  async function add() {
    if (!f.name.trim()) return setMsg('Enter the lab name.')
    const { error } = await supabase.from('labs').insert({ ...f })
    if (error) setMsg(error.message); else { setF({ name: '', city: '', tests: '', fee: '', days: '' }); setMsg('Lab added ✓'); reload() }
  }
  async function toggle(l) {
    await supabase.from('labs').update({ active: !l.active }).eq('id', l.id); reload()
  }
  return <>
    {labs.map((l) => (
      <div className="card row" key={l.id}>
        <span><b>{l.name}</b>{l.city ? ' · ' + l.city : ''}<span className="sub"> {[l.tests, l.days, l.fee].filter(Boolean).join(' · ')}</span></span>
        <button className="btn s g" onClick={() => toggle(l)}>{l.active ? 'Hide' : 'Show'}</button>
      </div>
    ))}
    <div className="card">
      <b>Add a partner lab</b>
      <div className="ad-grid">
        <div><label>Name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label>City</label><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
        <div><label>Tests</label><input value={f.tests} onChange={(e) => setF({ ...f, tests: e.target.value })} placeholder="Gold, chrome, lithium" /></div>
        <div><label>Turnaround</label><input value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} placeholder="5 working days" /></div>
        <div><label>Fee</label><input value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} placeholder="USD 25 per sample" /></div>
      </div>
      <button className="btn s" style={{ marginTop: 8 }} onClick={add}>Add lab</button>
      {msg && <div className="sub">{msg}</div>}
    </div>
  </>
}

export default function AdminDeals() {
  const [d, setD] = useState(null)
  const [f, setF] = useState('active')
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [th, lb, q] = await Promise.all([
      supabase.from('threads').select('*').order('updated_at', { ascending: false }).limit(300),
      supabase.from('labs').select('*').order('name'),
      supabase.from('deal_questions').select('*').order('sort'),
    ])
    if (th.error) { setErr(th.error.message); setD({ rows: [], P: {}, C: {}, labs: [], qs: [] }); return }
    const rows = th.data || []
    const lids = rows.filter((t) => t.item_type === 'listings').map((t) => t.item_id)
    const ids = Array.from(new Set(rows.flatMap((t) => [t.owner, t.other])))
    const [ls, p, c] = await Promise.all([
      lids.length ? supabase.from('listings').select('id,kind').in('id', lids) : { data: [] },
      ids.length ? supabase.from('profiles').select('id,name').in('id', ids) : { data: [] },
      ids.length ? supabase.from('contacts').select('user_id,phone').in('user_id', ids) : { data: [] },
    ])
    const dem = new Set((ls.data || []).filter((x) => x.kind === 'demand').map((x) => x.id))
    const P = {}, C = {}
    ;(p.data || []).forEach((x) => { P[x.id] = x })
    ;(c.data || []).forEach((x) => { C[x.user_id] = x })
    setD({ rows: rows.map((t) => ({ ...t, buyer: t.item_type === 'listings' && dem.has(t.item_id) ? t.owner : t.other })), P, C, labs: lb.data || [], qs: q.data || [] })
  }, [])
  useEffect(() => { load() }, [load])

  if (!d) return <div className="note">Loading deals...</div>
  const rows = d.rows.filter((t) => ((t.deal || {}).st || '') === f)
  return <>
    {err && <div className="warn">{err}</div>}
    <div className="chips" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
      {FILTERS.map(([k, l]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l} ({d.rows.filter((t) => ((t.deal || {}).st || '') === k).length})</button>)}
      <button className={f === 'labs' ? 'on' : ''} onClick={() => setF('labs')}>Partner labs ({d.labs.length})</button>
    </div>
    {f === 'labs' ? <Labs labs={d.labs} reload={load} />
      : rows.length ? rows.map((t) => <DealAdmin key={t.id} t={t} P={d.P} C={d.C} labs={d.labs} questions={d.qs} onChange={load} />)
        : <div className="note">No deals here.</div>}
  </>
}
