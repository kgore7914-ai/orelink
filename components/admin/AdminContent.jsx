'use client'
import { useNavigate } from '../../lib/nav.js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFeed, reloadFeed, mediaUrl } from '../../lib/feed.js'
import { imgOf, titleOf, shrink } from '../../lib/market.js'
import FeedForm from '../feed/FeedForm.jsx'
import { WA_CHANNEL } from '../../lib/constants.js'
import { shareText, sharePath, shareInfo } from '../../lib/share.js'
import { SkTable } from '../Loader.jsx'

// Admin > Content (approved design "OreLink – Admin dashboard"): news, events and
// every member listing, each with Edit (pencil) and Delete (bin). Edit opens a side
// panel on a laptop and a sheet from the bottom on a phone. Delete always asks first.

const TABS = [['news', 'News'], ['event', 'Events'], ['list', 'Member listings']]
const MKT = { listings: 'Minerals', equipment: 'Equipment', services: 'Services' }
// Posts without a photo show a plain newspaper icon (welcome-slide pictures stay on the welcome screens only).
const NoPic = () => <span className="adc-noimg"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h6M7 13h10M7 16h7" /></svg></span>
const day = (s) => (s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const evDay = (s) => { const a = String(s || '').split('-'); return a.length === 3 ? new Date(+a[0], +a[1] - 1, +a[2]) : null }

// Picture for a post with no photo: the 3D artwork from the welcome slides, on a gold glow (as in the design).

const Pen = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
const Bin = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
const Wa = () => <svg className="wa" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 13.9c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" /></svg>
const X = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>

function mktOf(r) {
  if (r.col === 'listings') return r.fuel ? 'Fuel & energy' : r.kind === 'demand' ? 'Buyer request' : 'Minerals'
  if (r.col === 'equipment') return r.mine ? 'Mines for sale' : 'Equipment'
  return MKT[r.col]
}

export default function AdminContent({ onCounts, stats }) {
  const nav = useNavigate()
  const { user } = useAuth()
  const { feed } = useFeed()
  const [tab, setTab] = useState('news')
  const [q, setQ] = useState('')
  const [lab, setLab] = useState('')
  const [rows, setRows] = useState(null)
  const [names, setNames] = useState({})
  const [ed, setEd] = useState(null) // { kind: 'feed'|'list'|'new', it }
  const [del, setDel] = useState(null)
  const [why, setWhy] = useState('')
  const [toast, setToast] = useState('')
  const [pub, setPub] = useState(null) // { col, it }: the "Publish to WhatsApp" panel
  const [ver, setVer] = useState(new Set()) // members verified by OreLink (for the post's badge)

  const loadList = useCallback(async () => {
    const sel = 'id,user_id,title,district,price,notes,img_path,art,sold,sample,created_at,wa_sent_at'
    const [a, b, c] = await Promise.all([
      supabase.from('listings').select(sel + ',kind,fuel,mineral,qty,unit,grade').order('created_at', { ascending: false }).limit(200),
      supabase.from('equipment').select(sel + ',cat,mine').order('created_at', { ascending: false }).limit(200),
      supabase.from('services').select(sel + ',cat,sub').order('created_at', { ascending: false }).limit(200),
    ])
    const all = [...(a.data || []).map((x) => ({ ...x, col: 'listings' })), ...(b.data || []).map((x) => ({ ...x, col: 'equipment' })), ...(c.data || []).map((x) => ({ ...x, col: 'services' }))]
      .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))
    setRows(all)
    const ids = Array.from(new Set(all.map((x) => x.user_id)))
    if (ids.length) {
      const [{ data }, v] = await Promise.all([
        supabase.from('profiles').select('id,name').in('id', ids),
        supabase.from('verifications').select('user_id').in('user_id', ids),
      ])
      const N = {}; (data || []).forEach((p) => { N[p.id] = p.name }); setNames(N)
      setVer(new Set((v.data || []).map((x) => x.user_id)))
    }
  }, [])
  useEffect(() => { loadList() }, [loadList])

  const news = feed.filter((x) => x.type === 'news')
  const events = feed.filter((x) => x.type === 'event').sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)))
  useEffect(() => { if (onCounts) onCounts({ news: news.length, events: events.length, live: rows ? rows.filter((r) => !r.sold).length : null }) }, [news.length, events.length, rows]) // eslint-disable-line react-hooks/exhaustive-deps

  const say = (t) => { setToast(t); setTimeout(() => setToast(''), 2200) }
  const match = (s) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase())

  const labOf = (x) => (tab === 'list' ? mktOf(x) : (x.label || (tab === 'event' ? 'EVENT' : 'NEWS')).toUpperCase())
  const base = tab === 'news' ? news : tab === 'event' ? events : (rows || [])
  const labels = Array.from(new Set(base.map(labOf))).sort()
  const list = useMemo(() => {
    const okL = (x) => !lab || labOf(x) === lab
    if (tab === 'news') return news.filter((x) => okL(x) && match([x.title, x.kicker, x.label, x.source].join(' ')))
    if (tab === 'event') return events.filter((x) => okL(x) && match([x.title, x.place, x.label].join(' ')))
    return (rows || []).filter((r) => okL(r) && match([titleOf(r, r.col), names[r.user_id], r.district, mktOf(r)].join(' ')))
  }, [tab, q, lab, feed, rows, names]) // eslint-disable-line react-hooks/exhaustive-deps

  async function doDelete() {
    const d = del; setDel(null)
    if (d.kind === 'feed') {
      const { error } = await supabase.from('feed').delete().eq('id', d.it.id)
      if (error) { say('Could not delete: ' + error.message); return }
      reloadFeed(); say('Deleted')
    } else {
      const r = d.it
      const { error } = await supabase.from(r.col).delete().eq('id', r.id)
      if (error) { say('Could not remove: ' + error.message); return }
      if (!r.sample) await supabase.rpc('admin_notice', { u: r.user_id, ttl: 'Your listing was removed', b: '"' + titleOf(r, r.col) + '" was removed by the OreLink team. ' + (why.trim() || 'It did not meet our listing rules.') + ' Reply to OreLink support if you think this is a mistake.' })
      setRows((x) => x.filter((y) => !(y.id === r.id && y.col === r.col))); say('Listing removed')
    }
    setWhy('')
  }

  const head = tab === 'news' ? ['Story', 'Label', 'Source', 'Published'] : tab === 'event' ? ['Event', 'Label', 'Where', 'When'] : ['Listing', 'Market', 'Member', 'Status']

  return (
    <div className="adc">
      <div className="admx-top">
        <div><h1>Content</h1><div className="admx-sub">Post, edit or remove news, events and any member listing.</div></div>
        {tab !== 'list' && <button className="admx-g" onClick={() => setEd({ kind: 'new' })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>{tab === 'event' ? 'New event' : 'New story'}</button>}
        {tab === 'list' && <button className="admx-g" onClick={() => nav('/post')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>New listing</button>}
      </div>
      {stats}
      <div className="admx-tabs" role="tablist">
        {TABS.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setLab('') }}>
            {t}<i>{k === 'news' ? news.length : k === 'event' ? events.length : rows ? rows.length : ''}</i>
          </button>
        ))}
      </div>
      <div className="adc-bar">
        <label className="adc-q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input type="search" placeholder="Search titles, members, places" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="adc-lab" value={lab} onChange={(e) => setLab(e.target.value)} aria-label="Filter">
          <option value="">{tab === 'list' ? 'All markets' : 'All labels'}</option>
          {labels.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>

      <div className="adc-tbl">
        <div className="adc-r adc-h"><span /><span>{head[0]}</span><span>{head[1]}</span><span>{head[2]}</span><span>{head[3]}</span><span /></div>
        {tab === 'list' && !rows && <SkTable n={6} />}
        {list.length === 0 && (tab !== 'list' || rows) && <div className="adc-r"><span /><span className="sub">Nothing here yet.</span></div>}
        {tab !== 'list' && list.map((x, i) => {
          const ev = x.type === 'event', d = evDay(x.event_date)
          return (
            <div className="adc-r" key={x.id}>
              {ev
                ? <div className="adc-th adc-cal"><b>{d ? d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase() : ''}</b><b>{d ? d.getDate() : ''}</b></div>
                : <div className={'adc-th' + (x.img_path ? '' : ' art')}>{x.img_path ? <img src={mediaUrl(x.img_path)} alt="" /> : <NoPic />}</div>}
              <div className="adc-tt"><b>{x.title}</b><span>{[ev ? null : x.kicker, x.summary || String(x.body || '').slice(0, 90)].filter(Boolean).join(' · ')}</span></div>
              <span className="adc-c3"><span className="admx-tag">{(x.label || (ev ? 'EVENT' : 'NEWS')).toUpperCase()}</span></span>
              <span className="sub adc-c4">{ev ? x.place : x.source || 'OreLink team'}</span>
              <span className="sub adc-c5">{ev ? (x.event_time || day(x.event_date)) : day(x.created_at)}</span>
              <div className="adc-acts">
                {!ev && <WaBtn sent={x.wa_sent_at} name={x.title} onClick={() => setPub({ col: 'feed', it: x })} />}
                <button className="adc-ib" aria-label={'Edit ' + x.title} onClick={() => setEd({ kind: 'feed', it: x })}><Pen /></button>
                <button className="adc-ib del" aria-label={'Delete ' + x.title} onClick={() => setDel({ kind: 'feed', it: x })}><Bin /></button>
              </div>
            </div>
          )
        })}
        {tab === 'list' && list.map((r) => (
          <div className="adc-r" key={r.col + r.id}>
            <div className="adc-th"><img src={imgOf(r, r.col)} alt="" /></div>
            <div className="adc-tt"><b>{titleOf(r, r.col)}</b><span>{[names[r.user_id] || 'Member', r.district, day(r.created_at)].filter(Boolean).join(' · ')}</span></div>
            <span className="sub adc-c3">{mktOf(r)}</span>
            <span className="sub adc-c4">{names[r.user_id] || 'Member'}</span>
            <span className="adc-c5"><span className={'admx-tag ' + (r.sample ? '' : r.sold ? 'mu' : 'ok')}>{r.sample ? 'SAMPLE' : r.sold ? 'SOLD' : 'LIVE'}</span></span>
            <div className="adc-acts">
              {!r.sample && !r.sold && <WaBtn sent={r.wa_sent_at} name={titleOf(r, r.col)} onClick={() => setPub({ col: r.col, it: r })} />}
              <button className="adc-ib" aria-label="Edit listing" onClick={() => setEd({ kind: 'list', it: r })}><Pen /></button>
              <button className="adc-ib del" aria-label="Remove listing" onClick={() => setDel({ kind: 'list', it: r })}><Bin /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="admx-foot">{tab === 'list' ? 'Removing or editing a listing sends the member a notice saying why.' : 'Posts show on the News and Events pages straight away.'}</div>

      {(ed || del || pub) && <div className="adc-scrim" onClick={() => { setEd(null); setDel(null); setPub(null) }} />}
      {pub && <WaPanel p={pub} verified={pub.col !== 'feed' && ver.has(pub.it.user_id)} close={() => setPub(null)} say={say}
        done={(t) => {
          if (pub.col === 'feed') reloadFeed()
          else setRows((x) => x.map((y) => (y.id === pub.it.id && y.col === pub.col ? { ...y, wa_sent_at: t } : y)))
          setPub((p) => (p ? { ...p, it: { ...p.it, wa_sent_at: t } } : p))
        }} />}
      {ed && (
        <aside className="adc-dr" role="dialog" aria-label="Edit">
          <div className="adc-drh"><b>{ed.kind === 'new' ? (tab === 'event' ? 'New event' : 'New story') : ed.kind === 'list' ? 'Edit member listing' : ed.it.type === 'event' ? 'Edit event' : 'Edit story'}</b>
            <button className="adc-ib" aria-label="Close" onClick={() => setEd(null)}><X /></button></div>
          {ed.kind === 'new' && <div className="adc-drb"><FeedForm type={tab === 'event' ? 'event' : 'news'} /></div>}
          {ed.kind === 'feed' && <FeedEdit it={ed.it} uid={user.id} done={(t) => { setEd(null); if (t) say(t) }} onDelete={() => { setDel({ kind: 'feed', it: ed.it }); setEd(null) }} />}
          {ed.kind === 'list' && <ListEdit r={ed.it} done={(t, nr) => { setEd(null); if (nr) setRows((x) => x.map((y) => (y.id === nr.id && y.col === nr.col ? { ...y, ...nr } : y))); if (t) say(t) }} onDelete={() => { setDel({ kind: 'list', it: ed.it }); setEd(null) }} />}
        </aside>
      )}
      {del && (
        <div className="adc-md" role="alertdialog" aria-label="Confirm delete">
          <div className="adc-wi"><Bin /></div>
          <h3>{del.kind === 'list' ? 'Remove this listing?' : del.it.type === 'event' ? 'Delete this event?' : 'Delete this story?'}</h3>
          <p><b>{del.kind === 'list' ? titleOf(del.it, del.it.col) : del.it.title}</b><br />
            {del.kind === 'list' ? 'It disappears from the market and ' + (names[del.it.user_id] || 'the member') + ' gets a notice saying why. This can’t be undone.' : 'It disappears from OreLink for everyone. This can’t be undone.'}</p>
          {del.kind === 'list' && <><label>Reason sent to the member</label><input value={why} placeholder="It did not meet our listing rules." onChange={(e) => setWhy(e.target.value)} /></>}
          <div className="adc-mdr"><button className="admx-o" onClick={() => setDel(null)}>Keep it</button><button className="adc-red" onClick={doDelete}>{del.kind === 'list' ? 'Remove' : 'Delete'}</button></div>
        </div>
      )}
      {toast && <div className="adc-toast">{toast}</div>}
    </div>
  )
}

// "Publish to WhatsApp" on a news story or listing. Once sent it shows the date, so nothing goes out twice.
function WaBtn({ sent, name, onClick }) {
  if (sent) {
    const d = new Date(sent)
    return <button className="adc-wa sent" onClick={onClick} aria-label={'Sent to the WhatsApp channel on ' + d.toLocaleString('en-GB') + ': ' + name}>
      <Wa /><span>✓ Sent {d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></button>
  }
  return <button className="adc-wa" onClick={onClick} aria-label={'Publish to WhatsApp channel: ' + name}><Wa /><span>Publish to WhatsApp</span></button>
}

// The publish panel (approved design "OreLink – WhatsApp channel posts"): the share picture,
// the ready-made post, and four steps. WhatsApp doesn't let apps post into channels,
// so the admin pastes and sends; OreLink remembers that it was sent.
function WaPanel({ p, verified, close, say, done }) {
  const x = { ...p.it, col: p.col, verified }
  const site = (process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')
  const url = site + sharePath(p.col, x.id)
  const text = shareText(x, url)
  const s = shareInfo(x)
  const [busy, setBusy] = useState(false)
  const [pic, setPic] = useState(true)
  async function copy() {
    try { await navigator.clipboard.writeText(text); say('Post copied') }
    catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select()
      try { document.execCommand('copy'); say('Post copied') } catch (e2) { say('Select the text and copy it') }
      t.remove()
    }
  }
  async function mark(sent) {
    setBusy(true)
    const { data, error } = await supabase.rpc('mark_wa_sent', { p_col: p.col, p_id: x.id, p_sent: sent })
    setBusy(false)
    if (error) { say('Could not save: ' + error.message); return }
    done(data || null); say(sent ? 'Marked as sent' : 'Marked as not sent')
    if (sent) close()
  }
  return (
    <aside className="adc-dr" role="dialog" aria-label="Publish to WhatsApp channel">
      <div className="adc-drh"><b>Publish to WhatsApp channel</b><button className="adc-ib" aria-label="Close" onClick={close}><X /></button></div>
      <div className="adc-drb wap">
        {x.wa_sent_at && <div className="wap-sent">✓ Sent to the channel on {new Date(x.wa_sent_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Sending again posts it a second time.</div>}
        {pic ? <img className="wap-img" src={'/api/og/' + sharePath(p.col, x.id).split('/').pop()} alt={s.title} onError={() => setPic(false)} />
          : <div className="wap-noimg">The picture appears once this version of OreLink is online (it is drawn by the server).</div>}
        <pre className="wap-txt">{text}</pre>
        <ol className="wap-steps">
          <li><span>Copy the post (text and link together)</span><button className="wap-b gold" onClick={copy}>Copy post</button></li>
          <li><span>Open the OreLink channel in WhatsApp</span><a className="wap-b green" href={WA_CHANNEL} target="_blank" rel="noopener noreferrer">Open channel</a></li>
          <li><span>Paste, wait a second for the picture card to load, then send</span></li>
          <li><span>Come back and mark it as sent</span>
            {x.wa_sent_at ? <button className="wap-b" disabled={busy} onClick={() => mark(false)}>Mark as not sent</button>
              : <button className="wap-b line" disabled={busy} onClick={() => mark(true)}>Mark as sent</button>}</li>
        </ol>
        <p className="wap-note">No names or phone numbers are ever put in a post. People respond on OreLink.</p>
      </div>
    </aside>
  )
}

function Field({ l, v, set, area, type }) {
  return <><label>{l}</label>{area ? <textarea value={v || ''} onChange={(e) => set(e.target.value)} /> : <input type={type || 'text'} value={v || ''} onChange={(e) => set(e.target.value)} />}</>
}

function FeedEdit({ it, uid, done, onDelete }) {
  const ev = it.type === 'event'
  const [f, setF] = useState({ title: it.title, label: it.label, kicker: it.kicker, summary: it.summary, body: it.body, source: it.source, source_url: it.source_url, event_date: it.event_date, event_time: it.event_time, place: it.place })
  const [file, setFile] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const s = (k) => (v) => setF({ ...f, [k]: v })
  const pic = file ? URL.createObjectURL(file) : it.img_path ? mediaUrl(it.img_path) : null
  const art = !file && !it.img_path

  async function save() {
    if (!String(f.title || '').trim()) { setMsg('Enter a title'); return }
    if (ev && !f.event_date) { setMsg('Choose the event date'); return }
    if (f.source_url && !/^https?:\/\//i.test(f.source_url.trim())) { setMsg('The link must start with http:// or https://'); return }
    setBusy(true); setMsg('')
    try {
      const up = {
        title: f.title.trim(), label: (f.label || '').trim().toUpperCase() || null, summary: (f.summary || '').trim() || null,
        body: (f.body || '').trim() || null, source_url: (f.source_url || '').trim() || null,
      }
      if (ev) Object.assign(up, { event_date: f.event_date, event_time: (f.event_time || '').trim() || null, place: (f.place || '').trim() || null })
      else Object.assign(up, { kicker: (f.kicker || '').trim().toUpperCase() || null, source: (f.source || '').trim() || null })
      if (file) {
        const path = uid + '/feed-' + Date.now() + '.jpg'
        const r = await supabase.storage.from('media').upload(path, await shrink(file, 1600), { contentType: 'image/jpeg' })
        if (r.error) throw new Error(r.error.message)
        up.img_path = path
      }
      const { error } = await supabase.from('feed').update(up).eq('id', it.id)
      if (error) throw new Error(error.message)
      reloadFeed(); done('Saved ✓')
    } catch (x) { setMsg('Could not save: ' + (x.message || x)); setBusy(false) }
  }

  return (
    <>
      <div className="adc-drb">
        <label className={'adc-prev' + (art ? ' art' : '')}>{pic ? <img src={pic} alt="" /> : <NoPic />}<span className="admx-tag">{(f.label || (ev ? 'EVENT' : 'NEWS')).toUpperCase()}</span><em>{pic ? 'Change picture' : 'Add a picture'}</em>
          <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files[0] || null)} /></label>
        <Field l={ev ? 'Event name' : 'Headline'} v={f.title} set={s('title')} />
        {ev ? <>
          <div className="adc-two"><div><Field l="Start date" type="date" v={f.event_date} set={s('event_date')} /></div><div><Field l="Label" v={f.label} set={s('label')} /></div></div>
          <Field l="Dates and times shown" v={f.event_time} set={s('event_time')} />
          <Field l="Venue" v={f.place} set={s('place')} />
          <Field l="Short summary" v={f.summary} set={s('summary')} area />
          <Field l="About the event" v={f.body} set={s('body')} area />
          <Field l="Event website" v={f.source_url} set={s('source_url')} />
        </> : <>
          <div className="adc-two"><div><Field l="Label" v={f.label} set={s('label')} /></div><div><Field l="Place / topic line" v={f.kicker} set={s('kicker')} /></div></div>
          <Field l="Summary" v={f.summary} set={s('summary')} area />
          <Field l="Full story" v={f.body} set={s('body')} area />
          <Field l="Source" v={f.source} set={s('source')} />
          <Field l="Link to the original" v={f.source_url} set={s('source_url')} />
        </>}
        {msg && <div className="warn">{msg}</div>}
      </div>
      <div className="adc-drf"><button className="adc-dang" onClick={onDelete}>Delete</button><button className="admx-o" onClick={() => done()}>Cancel</button><button className="admx-g" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save changes'}</button></div>
    </>
  )
}

function ListEdit({ r, done, onDelete }) {
  const [f, setF] = useState({ title: r.title, district: r.district, price: r.price, notes: r.notes, sold: !!r.sold })
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const s = (k) => (v) => setF({ ...f, [k]: v })

  async function save() {
    if (r.col !== 'listings' && !String(f.title || '').trim()) { setMsg('Enter a title'); return }
    setBusy(true); setMsg('')
    const up = { title: (f.title || '').trim() || null, district: (f.district || '').trim() || null, price: (f.price || '').trim() || null, notes: (f.notes || '').trim() || null, sold: f.sold, updated_at: new Date().toISOString() }
    if (r.col !== 'listings') up.title = up.title || r.title
    const { error } = await supabase.from(r.col).update(up).eq('id', r.id)
    if (error) { setMsg('Could not save: ' + error.message); setBusy(false); return }
    if (!r.sample) await supabase.rpc('admin_notice', { u: r.user_id, ttl: 'Your listing was updated', b: 'The OreLink team updated "' + titleOf({ ...r, ...up }, r.col) + '". ' + (note.trim() || 'Open the listing to see the changes.') })
    done('Saved ✓ The member has been told.', { ...up, id: r.id, col: r.col })
  }

  return (
    <>
      <div className="adc-drb">
        <div className="adc-prev"><img src={imgOf(r, r.col)} alt="" /><span className={'admx-tag ' + (f.sold ? 'mu' : 'ok')}>{f.sold ? 'SOLD' : 'LIVE'}</span><em>{mktOf(r)}</em></div>
        <Field l="Title" v={f.title} set={s('title')} />
        <div className="adc-two"><div><Field l="District" v={f.district} set={s('district')} /></div><div><Field l="Price" v={f.price} set={s('price')} /></div></div>
        <label>Status</label>
        <select value={f.sold ? 'sold' : 'live'} onChange={(e) => s('sold')(e.target.value === 'sold')}><option value="live">Live</option><option value="sold">Sold / closed</option></select>
        <Field l="Description" v={f.notes} set={s('notes')} area />
        <Field l="Note to the member (sent with the change)" v={note} set={setNote} area />
        {msg && <div className="warn">{msg}</div>}
      </div>
      <div className="adc-drf"><button className="adc-dang" onClick={onDelete}>Remove</button><button className="admx-o" onClick={() => done()}>Cancel</button><button className="admx-g" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save changes'}</button></div>
    </>
  )
}
