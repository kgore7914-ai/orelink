'use client'
import { useMemo, useState } from 'react'
import { useFeed, mediaUrl } from '../../lib/feed.js'
import { useNews, SRC_COLOR, newsAgo } from '../../lib/news.js'
import FeedForm from '../feed/FeedForm.jsx'
import { SkNews } from '../Loader.jsx'

// News page (approved design "OreLink – News: International and Local"):
// two tabs, source buttons, one big top story, then a list (phone) or a
// side list and cards (laptop). Stories from the feeds open on the source's
// website; OreLink's own posts open their full story inside OreLink.

const WEEK = 7 * 864e5

function Badge({ s }) {
  return <span className="nw-b" style={{ background: SRC_COLOR[s.src] || '#5d6773' }}>{(s.name || '?')[0]}</span>
}
function Meta({ s }) {
  return <div className="nw-m"><Badge s={s} /><b>{s.name}</b><span>· {newsAgo(s.ts)}</span></div>
}
// The story's own picture. Without one (or if it fails to load), a plain tile that says so:
// OreLink's own photos are never used in News.
function Pic({ s, cls }) {
  const [bad, setBad] = useState(false)
  const has = s.img && !bad
  return (
    <span className={'nw-pic ' + (cls || '') + (has ? '' : ' none')}>
      {has
        ? <img src={s.img} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />
        : <span className="nw-nopic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-6 6M3 3l18 18" /></svg><em>No picture{s.own ? '' : <span className="src"> from {s.name}</span>}</em></span>}
      {s.own && <i className="nw-own">OreLink</i>}
    </span>
  )
}

// Opens the story: the source's website in a new tab, or OreLink's own full story.
function Go({ s, open, cls, children }) {
  if (s.own) return <button className={cls} onClick={() => open(s)}>{children}</button>
  return <a className={cls} href={s.link} target="_blank" rel="noopener noreferrer">{children}</a>
}

function Top({ s, open }) {
  return (
    <Go s={s} open={open} cls="nw-top">
      <Pic s={s} cls="wide" />
      <span className="nw-tx">
        <Meta s={s} />
        <span className="nw-h">{s.title}</span>
        {s.summary && <span className="nw-s">{s.summary}</span>}
        <span className="nw-rd">{s.own ? 'Read more' : 'Read on ' + s.name + ' ↗'}</span>
      </span>
    </Go>
  )
}
function Row({ s, open }) {
  return (
    <Go s={s} open={open} cls="nw-it">
      <Pic s={s} />
      <span className="nw-tx"><Meta s={s} /><span className="nw-h">{s.title}</span></span>
    </Go>
  )
}
function Card({ s, open }) {
  return (
    <Go s={s} open={open} cls="nw-cd">
      <Pic s={s} cls="wide" />
      <span className="nw-tx"><Meta s={s} /><span className="nw-h">{s.title}</span>{s.summary && <span className="nw-s">{s.summary}</span>}</span>
    </Go>
  )
}

export default function NewsHub({ open }) {
  const { feed } = useFeed()
  const { items, names, loading } = useNews()
  const [tab, setTab] = useState('local')
  const [src, setSrc] = useState('')

  const all = useMemo(() => {
    const own = feed.filter((x) => x.type === 'news').map((x, i) => {
      const ts = new Date(x.created_at).getTime()
      return { id: x.id, own: true, src: 'orelink', name: 'OreLink', scope: 'local', title: x.title, summary: x.summary || String(x.body || '').split(/\n\s*\n/)[0].slice(0, 220), img: x.img_path ? mediaUrl(x.img_path) : '', ts }
    })
    const rss = items.map((x, i) => ({
      id: x.id, src: x.source_id, name: names[x.source_id] || 'News', scope: x.scope, title: x.title, summary: x.summary || '',
      img: x.img || '', link: x.link, ts: new Date(x.published_at).getTime(),
    }))
    return { own, rss }
  }, [feed, items, names])

  // Local: OreLink posts from the last week first, then everything by date.
  const list = useMemo(() => {
    const rss = all.rss.filter((x) => x.scope === tab)
    if (tab === 'intl') return rss
    const pinned = all.own.filter((x) => Date.now() - x.ts < WEEK)
    const rest = all.own.filter((x) => Date.now() - x.ts >= WEEK).concat(rss).sort((a, b) => b.ts - a.ts)
    return pinned.concat(rest)
  }, [all, tab])

  const count = (t) => all.rss.filter((x) => x.scope === t).length + (t === 'local' ? all.own.length : 0)
  const sources = Array.from(new Set(list.map((x) => x.name)))
  const shown = src ? list.filter((x) => x.name === src) : list
  const pick = (t) => { setTab(t); setSrc('') }
  const [top, ...rest] = shown

  return (
    <div className="stw nw">
      <h2 className="st-h">News</h2>
      <div className="nw-seg" role="tablist">
        {[['local', 'Local'], ['intl', 'International']].map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>{t}<em>{count(k)}</em></button>
        ))}
      </div>
      {sources.length > 1 && (
        <div className="nw-src">
          <button className={!src ? 'on' : ''} onClick={() => setSrc('')}>All sources</button>
          {sources.map((n) => <button key={n} className={src === n ? 'on' : ''} onClick={() => setSrc(src === n ? '' : n)}>{n}</button>)}
        </div>
      )}
      {!top ? (
        loading ? <SkNews /> : <div className="note">{tab === 'local' ? 'No local mining news yet. New stories arrive every hour.' : 'No international mining news yet. New stories arrive every hour.'}</div>
      ) : (
        <>
          <div className="nw-lead">
            <Top s={top} open={open} />
            {rest.length > 0 && <div className="nw-list">{rest.slice(0, 4).map((s) => <Row key={s.id} s={s} open={open} />)}</div>}
          </div>
          {rest.length > 4 && <>
            <div className="nw-more nw-ph">{rest.slice(4).map((s) => <Row key={s.id} s={s} open={open} />)}</div>
            <div className="nw-cards lt">{rest.slice(4).map((s) => <Card key={s.id} s={s} open={open} />)}</div>
          </>}
        </>
      )}
      {/* Admins only: post OreLink's own news (it appears under Local with the gold OreLink badge) */}
      <div className="nw-post"><FeedForm type="news" /></div>
      <p className="nw-fine">Headlines and summaries come from each publisher's public news feed. Full stories open on their websites.</p>
    </div>
  )
}
