'use client'
import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { reloadFeed } from '../../lib/feed.js'
import { shrink } from '../../lib/market.js'
import { Busy } from '../Loader.jsx'

// Admin form to post news, a price note or an event (prototype feedForm). Admins only.
export default function FeedForm({ type }) {
  const { user, isAdmin } = useAuth()
  const blank = { t: type || 'news', h: '', b: '', dt: '', pl: '', lb: '', kk: '', sm: '', src: '', url: '', tm: '' }
  const [f, setF] = useState(blank)
  const [file, setFile] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [fk, setFk] = useState(0)
  const [link, setLink] = useState('')
  const [reading, setReading] = useState(false)
  if (!isAdmin) return null
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  // Events: read the organiser's page and fill the form (name, summary, dates, place, link).
  async function fromLink() {
    const u = link.trim()
    if (!/^https?:\/\//i.test(u)) { setMsg('Paste the full link, starting with https://'); return }
    setReading(true); setMsg('')
    try {
      const { data: ss } = await supabase.auth.getSession()
      const r = await fetch('/api/event-from-link', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (ss.session && ss.session.access_token) }, body: JSON.stringify({ url: u }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || j.error) throw new Error(j.error || 'Could not read that page.')
      setF((x) => ({ ...x, h: j.title || '', sm: j.summary || '', dt: j.start || '', tm: j.when || '', pl: j.place || '', url: j.url || u }))
      setMsg(j.start ? 'Filled from the page ✓ Check the name, date and place before posting.'
        : 'Filled from the page ✓ The page has no date on it: add the date, time and place yourself.')
    } catch (x) { setMsg((x.message || 'Could not read that page.') + ' You can still fill the form by hand.') }
    setReading(false)
  }

  async function post() {
    if (f.t === 'price' ? !f.h.trim() && !f.b.trim() : !f.h.trim()) { setMsg(f.t === 'price' ? 'Write the update' : 'Enter a title'); return }
    if (f.t === 'event' && !f.dt) { setMsg('Choose the event date'); return }
    if (f.url.trim() && !/^https?:\/\//i.test(f.url.trim())) { setMsg('The link must start with http:// or https://'); return }
    setBusy(true); setMsg('')
    try {
      let img_path = null, video_path = null
      if (file) {
        const vid = /^video\//.test(file.type)
        if (vid && file.size > 50e6) throw new Error('That video is larger than 50 MB.')
        const blob = vid ? file : await shrink(file, 1600)
        const ext = vid ? (file.name.split('.').pop() || 'mp4').toLowerCase() : 'jpg'
        const path = user.id + '/feed-' + Date.now() + '.' + ext
        const up = await supabase.storage.from('media').upload(path, blob, { contentType: vid ? file.type : 'image/jpeg' })
        if (up.error) throw new Error(up.error.message)
        if (vid) video_path = path; else img_path = path
      }
      const { error } = await supabase.from('feed').insert({
        type: f.t, title: f.h.trim() || f.b.trim().slice(0, 80), body: f.t === 'price' && !f.h.trim() ? f.b.trim() : f.b.trim() || null,
        event_date: f.t === 'event' ? f.dt : null, place: f.t === 'event' ? f.pl.trim() || null : null,
        img_path, video_path, created_by: user.id,
        ...(f.t === 'price' ? { label: f.lb.trim().toUpperCase() || null } : {
          label: f.lb.trim().toUpperCase() || null, summary: f.sm.trim() || null, source_url: f.url.trim() || null,
          kicker: f.t === 'news' ? f.kk.trim().toUpperCase() || null : null,
          source: f.t === 'news' ? f.src.trim() || null : null,
          event_time: f.t === 'event' ? f.tm.trim() || null : null,
        }),
      })
      if (error) throw new Error(error.message)
      setF({ ...blank, t: f.t }); setFile(null); setFk((x) => x + 1); setLink('')
      setMsg('Posted ✓')
      reloadFeed()
    } catch (x) { setMsg('Could not post: ' + (x.message || x)) }
    setBusy(false)
  }

  return (
    <div className="card">
      <div className="big">{type === 'event' ? 'Post an event' : type === 'news' ? 'Post news' : type === 'price' ? 'Post to the market feed' : 'Post an update'}</div>
      {f.t === 'event' && <div className="ff-link">
        <label>Add from a link (optional)</label>
        <div className="ff-lrow">
          <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fromLink()} placeholder="Paste the organiser's event page, e.g. https://miningindaba.com" inputMode="url" />
          <button type="button" className="btn s" onClick={fromLink} disabled={reading}><Busy on={reading} text="Reading…">Fill from link</Busy></button>
        </div>
        <div className="sub">OreLink reads the page's name, summary, dates and place. Pictures are not copied: add your own photo, or one the organiser allows you to use.</div>
      </div>}
      {!type && <>
        <label>Type</label>
        <select value={f.t} onChange={set('t')}><option value="news">News</option><option value="price">Price</option><option value="event">Event</option></select>
      </>}
      <label>{f.t === 'price' ? 'Tag' : 'Gold label on the card'}</label>
      <input value={f.lb} onChange={set('lb')} placeholder={f.t === 'event' ? 'EXPO, WORKSHOP, TRAINING, MEETUP' : f.t === 'price' ? 'PRICE, GOLD, CHROME, LITHIUM, DEALS, RULES' : 'GOLD, LITHIUM, CHROME, POLICY'} />
      {f.t === 'news' && <>
        <label>Small line above the headline (optional)</label>
        <input value={f.kk} onChange={set('kk')} placeholder="MIDLANDS, POLICY, MARKET" />
      </>}
      <label>{f.t === 'price' ? 'Headline (optional, e.g. Fidelity price updated)' : f.t === 'event' ? 'Event name' : 'Headline'}</label><input value={f.h} onChange={set('h')} />
      {f.t !== 'price' && <>
        <label>Summary (one or two lines on the card)</label>
        <textarea rows={2} value={f.sm} onChange={set('sm')} />
      </>}
      <label>{f.t === 'price' ? 'Update (one or two lines)' : f.t === 'event' ? 'Full details (leave a blank line between paragraphs)' : 'Full story (leave a blank line between paragraphs)'}</label>
      <textarea rows={f.t === 'price' ? 2 : 6} value={f.b} onChange={set('b')} />
      <label>Photo or video (a photo fills the card)</label>
      <input key={fk} type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target.files && e.target.files[0])} />
      {f.t === 'event' && <>
        <label>Date, time and place</label>
        <input type="date" value={f.dt} onChange={set('dt')} />
        <input placeholder="Time, e.g. 09:00 to 16:00" style={{ marginTop: 6 }} value={f.tm} onChange={set('tm')} />
        <input placeholder="Place, e.g. Harare" style={{ marginTop: 6 }} value={f.pl} onChange={set('pl')} />
      </>}
      {f.t === 'news' && <>
        <label>Source (optional)</label>
        <input value={f.src} onChange={set('src')} placeholder="OreLink team, or the publisher's name" />
      </>}
      {f.t !== 'price' && <>
        <label>{f.t === 'event' ? 'Event website (optional)' : 'Link to the original (optional)'}</label>
        <input value={f.url} onChange={set('url')} placeholder="https://" inputMode="url" />
      </>}
      {msg && <div className={/✓/.test(msg) ? 'note' : 'warn'}>{msg}</div>}
      <button className="btn" onClick={post} disabled={busy}><Busy on={busy} text="Posting…">Post</Busy></button>
    </div>
  )
}

// Remove a news item, price note or event (admins only).
export function FeedDelete({ id }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) return null
  async function del() {
    if (!window.confirm('Remove this post?')) return
    await supabase.from('feed').delete().eq('id', id)
    reloadFeed()
  }
  return <button className="lnk" onClick={del} style={{ color: '#e5534b' }}>Remove</button>
}
