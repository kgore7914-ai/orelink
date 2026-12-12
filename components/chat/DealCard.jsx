'use client'
import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { Legal } from '../screens/Post.jsx'

// Deal progress inside a chat (prototype dealCard):
// Enquiry -> Offer -> Accepted -> Done, then both sides rate each other.
export default function DealCard({ t, me, otherName, myRating, onChange, ownerListing }) {
  const d = t.deal || {}
  const st = d.st || ''
  const nm = otherName || 'Member'
  const stage = st === 'done' ? 4 : st === 'accepted' ? 3 : st === 'offer' ? 2 : 1
  const [of, setOf] = useState({ p: '', q: '', n: '' })
  const [counter, setCounter] = useState(false)
  const [rv, setRv] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(a, extra) {
    setErr(''); setBusy(true)
    const { error } = await supabase.rpc('deal_action', { t: t.id, act: a, price: null, qty: null, note: null, ...(extra || {}) })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setCounter(false); setOf({ p: '', q: '', n: '' }); onChange()
  }
  function sendOffer() {
    if (!of.p.trim()) { setErr('Enter the price'); return }
    act('offer', { price: of.p.trim(), qty: of.q.trim(), note: of.n.trim() })
  }
  async function rate(n) {
    setBusy(true)
    const { error } = await supabase.from('ratings').insert({ thread_id: t.id, from_user: me, to_user: t.owner === me ? t.other : t.owner, stars: n, body: rv.trim() || null })
    setBusy(false)
    if (error) setErr(error.message); else onChange()
  }

  const form = (
    <>
      <label>Price</label><input placeholder="e.g. USD 130/g or USD 5000 total" value={of.p} onChange={(e) => setOf({ ...of, p: e.target.value })} />
      <label>Quantity</label><input placeholder="e.g. 5 kg" value={of.q} onChange={(e) => setOf({ ...of, q: e.target.value })} />
      <label>Terms (payment, delivery, inspection)</label>
      <textarea rows={2} placeholder="e.g. Pay on inspection at the mine. Collect in Kadoma." value={of.n} onChange={(e) => setOf({ ...of, n: e.target.value })} />
      <button className="btn" onClick={sendOffer} disabled={busy}>Send offer</button>
    </>
  )
  const terms = <>
    <div className="big">{d.price}{d.qty ? ' · ' + d.qty : ''}</div>
    {d.note && <div className="sub">{d.note}</div>}
  </>

  let body
  if (!st || st === 'declined') {
    body = <>
      {st === 'declined' && <div className="sub">The last offer was declined or the deal was cancelled. You can make a new offer.</div>}
      <div className="sub">Either side can make an offer. The other side can accept or decline.</div>
      {form}<Legal />
    </>
  } else if (st === 'offer') {
    const mine = d.by === me
    body = <>
      <div className="sub">Offer from {mine ? 'you' : nm}:</div>{terms}
      {mine ? <>
        <div className="sub" style={{ marginTop: 8 }}>Waiting for {nm} to respond.</div>
        <button className="btn g" onClick={() => act('cancel')} disabled={busy}>Withdraw offer</button>
      </> : <>
        <div className="row" style={{ gap: 10, marginTop: 8 }}>
          <button className="btn" onClick={() => act('accept')} disabled={busy}>Accept</button>
          <button className="btn g" onClick={() => act('decline')} disabled={busy}>Decline</button>
        </div>
        <button className="btn g" onClick={() => setCounter(!counter)}>Make a counter offer</button>
        {counter && form}
      </>}
    </>
  } else if (st === 'accepted') {
    const dn = d.doneBy || {}
    body = <>
      <div className="sub">Agreed terms:</div>{terms}
      <div className="sub" style={{ marginTop: 8 }}>When the goods and the payment are complete, both sides tap Mark deal done.</div>
      {dn[me] ? <div className="note">You marked it done. Waiting for {nm}.</div>
        : <button className="btn" onClick={() => act('done')} disabled={busy}>Mark deal done</button>}
      <button className="btn g" onClick={() => act('cancel')} disabled={busy}>Cancel deal</button>
    </>
  } else {
    body = <>
      <div className="big">{'✅'} Deal completed</div>
      <div className="sub">{d.price}{d.qty ? ' · ' + d.qty : ''}</div>
      {myRating ? <div className="note">Thanks, you have rated this deal.</div> : <>
        <div className="sub" style={{ marginTop: 10 }}>Rate this deal with {nm}</div>
        <div>{[1, 2, 3, 4, 5].map((n) => <button key={n} className="lnk" style={{ fontSize: 26 }} disabled={busy} onClick={() => rate(n)} aria-label={n + ' stars'}>{'★'}</button>)}</div>
        <textarea rows={2} placeholder="Say how it went (optional). Then tap the stars." value={rv} onChange={(e) => setRv(e.target.value)} />
      </>}
      {ownerListing && <>
        <div className="sub" style={{ marginTop: 10 }}>This trade is done. Remove your listing so nobody else enquires about it.</div>
        <button className="btn g" onClick={ownerListing}>Remove my listing</button>
      </>}
    </>
  }

  return (
    <div className="card">
      <div className="big">Deal progress</div>
      <div className="steps">{['Enquiry', 'Offer', 'Accepted', 'Done'].map((x, i) => <i key={x} className={i < stage ? 'on' : ''}>{x}</i>)}</div>
      {body}
      {err && <div className="warn">{err}</div>}
    </div>
  )
}
