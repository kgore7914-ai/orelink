'use client'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { useFeed, mediaUrl } from '../../lib/feed.js'
import { NW_S, EV_S } from '../../lib/constants.js'
import { scene } from '../../lib/art.js'
import FeedForm, { FeedDelete } from '../feed/FeedForm.jsx'
import NewsHub from '../news/NewsHub.jsx'

// News and Events, from the approved designs (OreLink – News / OreLink – Events):
// the page is one story card after another (photo filling the card, gold label,
// headline, summary, button). Opening one shows its card and full text, with
// other stories on the right on a laptop, or at the bottom on a phone.

const KIND = {
  news: { type: 'news', title: 'News', path: '/news', btn: 'Read full story', other: 'Other news', all: 'All news', empty: 'No news yet.' },
  event: { type: 'event', title: 'Events', path: '/events', btn: 'Get insight', other: 'Other events', all: 'All events', empty: 'No upcoming events yet.' },
}

const day = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
function ago(ts) {
  const s = (Date.now() - ts) / 1000
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'
  if (s < 86400) return Math.round(s / 3600) + ' h ago'
  if (s < 172800) return 'Yesterday'
  return day(new Date(ts))
}
function evDate(w) {
  const a = String(w || '').split('-')
  return a.length === 3 ? new Date(+a[0], +a[1] - 1, +a[2]) : null
}
const mins = (b) => Math.max(1, Math.round(String(b || '').split(/\s+/).length / 200))

// Posts from the OreLink team, shaped for the cards. Samples show until there are real ones.
function build(feed, kind) {
  const rows = feed.filter((x) => x.type === kind.type)
  if (kind.type === 'event') {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0)
    const ev = rows.map((x, i) => {
      const d = evDate(x.event_date) || new Date(x.created_at)
      return {
        id: x.id, raw: x, title: x.title, body: x.body || '', summary: x.summary || '',
        label: (x.label || 'EVENT').toUpperCase(),
        kicker: (day(d) + (x.place ? ' · ' + x.place : '')).toUpperCase(),
        meta: [day(d), x.event_time, x.place].filter(Boolean).join(' · '),
        short: day(d) + (x.place ? ' · ' + x.place : ''),
        img: x.img_path ? mediaUrl(x.img_path) : scene(i % 4), video: x.video_path ? mediaUrl(x.video_path) : '',
        url: x.source_url || '', d, smp: 0,
      }
    }).filter((x) => x.d >= t0).sort((a, b) => a.d - b.d)
    if (rows.length) return ev
    return EV_S.map((a, i) => {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + [12, 27, 41, 58, 73, 95, 120][i])
      return { id: 's' + i, title: a[0], body: a[2], summary: a[2], label: 'SAMPLE EVENT', kicker: (day(d) + ' · ' + a[1]).toUpperCase(), meta: day(d) + ' · ' + a[1], short: day(d) + ' · ' + a[1], img: scene(i % 4), video: '', url: '', d, smp: 1 }
    })
  }
  if (rows.length) {
    return rows.map((x, i) => {
      const ts = new Date(x.created_at).getTime()
      return {
        id: x.id, raw: x, title: x.title, body: x.body || '', summary: x.summary || '',
        label: (x.label || 'NEWS').toUpperCase(), kicker: (x.kicker || '').toUpperCase(),
        meta: [x.source || 'OreLink team', ago(ts)].join(' · '),
        short: ago(ts), read: mins(x.body) + ' min read',
        img: x.img_path ? mediaUrl(x.img_path) : scene(i % 4), video: x.video_path ? mediaUrl(x.video_path) : '',
        url: x.source_url || '', smp: 0,
      }
    })
  }
  return NW_S.map((a, i) => ({ id: 's' + i, title: a[0], body: a[1], summary: a[1], label: 'SAMPLE NEWS', kicker: '', meta: 'OreLink team · ' + ago(Date.now() - i * 864e5), short: ago(Date.now() - i * 864e5), read: '1 min read', img: scene(i % 4), video: '', url: '', smp: 1 }))
}

// The summary shown on a card: the written summary, or the first paragraph of the text.
const lead = (s) => s.summary || String(s.body || '').split(/\n\s*\n/)[0].slice(0, 220)

function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
}

function Card({ s, kind, open }) {
  return (
    <article className="sc">
      <img className="sc-img" src={s.img} alt="" loading="lazy" />
      <div className="sc-shade" />
      <span className="sc-pill">{s.label}</span>
      <div className="sc-txt">
        {s.kicker && <span className="sc-kick">{s.kicker}</span>}
        <h2>{s.title}</h2>
        {lead(s) && <p>{lead(s)}</p>}
        <div className="sc-row">
          <button className="sc-btn" onClick={() => open(s)}>{kind.btn}<Arrow /></button>
          <span className="sc-meta">{s.meta}</span>
        </div>
      </div>
    </article>
  )
}

function Mini({ s, open }) {
  return (
    <button className="sc sc-mini" onClick={() => open(s)}>
      <img className="sc-img" src={s.img} alt="" loading="lazy" />
      <div className="sc-shade v" />
      <span className="sc-pill">{s.label}</span>
      <span className="sc-txt"><b>{s.title}</b><span className="sc-meta">{s.short}</span></span>
    </button>
  )
}

function Detail({ s, list, kind, open, back }) {
  const others = list.filter((x) => x.id !== s.id).slice(0, 8)
  const paras = String(s.body || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const x = s.raw || {}
  return (
    <div className="stw sd">
      <button className="lnk" onClick={back}>{'←'} {kind.all}</button>
      <div className="sd-cols">
        <article className="sd-main">
          <div className="sc sc-big">
            <img className="sc-img" src={s.img} alt="" />
            <div className="sc-shade v" />
            <span className="sc-pill">{s.label}</span>
            <div className="sc-txt">
              {s.kicker && <span className="sc-kick">{s.kicker}</span>}
              <h1>{s.title}</h1>
              {s.summary && <p>{s.summary}</p>}
              <span className="sc-meta">{s.meta}{s.read ? ' · ' + s.read : ''}</span>
            </div>
          </div>
          {s.video && <video className="sd-vid" src={s.video} controls playsInline />}
          <div className="sd-body">
            {kind.type === 'event' && (x.event_date || x.place || x.event_time) && (
              <p><b>When and where:</b> {[day(s.d), x.event_time, x.place].filter(Boolean).join(', ')}.</p>
            )}
            {paras.length ? paras.map((p, i) => <p key={i}>{p}</p>) : <p>{lead(s)}</p>}
          </div>
          {s.url && <a className="sd-src" href={s.url} target="_blank" rel="noopener noreferrer">{kind.type === 'news' ? 'Read the original' : 'Event website'} <Arrow /></a>}
          {s.smp ? <div className="note">This is a sample. Real {kind.type === 'news' ? 'news' : 'events'} posted by the OreLink team replace it.</div> : <FeedDelete id={s.id} />}
        </article>
        {others.length > 0 && (
          <aside className="sd-side" aria-label={kind.other}>
            <div className="sd-h">{kind.other.toUpperCase()}</div>
            <div className="sd-list">{others.map((o) => <Mini key={o.id} s={o} open={open} />)}</div>
          </aside>
        )}
      </div>
    </div>
  )
}

export default function Stories({ kind: k }) {
  const kind = KIND[k] || KIND.news
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { feed } = useFeed()
  const list = build(feed, kind)
  const id = qs.get('id') || ''
  const open = (s) => { nav(kind.path + '?id=' + s.id); if (typeof window !== 'undefined') window.scrollTo(0, 0) }
  const back = () => { nav(kind.path); if (typeof window !== 'undefined') window.scrollTo(0, 0) }

  if (id) {
    const s = list.find((x) => String(x.id) === id)
    if (s) return <Detail s={s} list={list} kind={kind} open={open} back={back} />
    if (feed.length) return <div className="stw"><button className="lnk" onClick={back}>{'←'} {kind.all}</button><div className="note">This {kind.type === 'news' ? 'story' : 'event'} is no longer available.</div></div>
  }

  // News list: Local / International from the mining news feeds (approved design). Events keep the story cards.
  if (kind.type === 'news') return <NewsHub open={open} />

  return (
    <div className="stw">
      <h2 className="st-h">{kind.title}</h2>
      <FeedForm type={kind.type} />
      {list.length ? <div className="st-list">{list.map((s) => <Card key={s.id} s={s} kind={kind} open={open} />)}</div>
        : <div className="note">{kind.empty}</div>}
    </div>
  )
}
