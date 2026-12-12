'use client'
import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFeed, reloadFeed, mediaUrl } from '../../lib/feed.js'
import { pm } from '../../lib/util.js'
import Ticker from '../Ticker.jsx'
import FeedForm, { FeedDelete } from '../feed/FeedForm.jsx'

// News item (prototype nItem): photo or video, title, date, text.
export function NewsItem({ x }) {
  return (
    <div className="card">
      {x.img_path && <img className="ph" style={{ height: 'auto', maxHeight: 360, aspectRatio: '16/9' }} src={mediaUrl(x.img_path)} alt="" />}
      {x.video_path && <video src={mediaUrl(x.video_path)} controls playsInline style={{ width: '100%', borderRadius: 12, marginBottom: 8 }} />}
      <div className="row"><span className="big">{x.title}</span><span className="sub">{new Date(x.created_at).toLocaleDateString()}</span></div>
      {x.body && <div style={{ whiteSpace: 'pre-wrap' }}>{x.body}</div>}
      <FeedDelete id={x.id} />
    </div>
  )
}

// Commodity table (prototype quoteTable).
function QuoteTable({ quotes, admin }) {
  const rows = quotes.slice().sort((a, b) => (a.sym < b.sym ? -1 : 1))
  const avg = rows.reduce((t, x) => t + (+x.pct || 0), 0) / rows.length
  async function del(sym) { await supabase.from('quotes').delete().eq('sym', sym); reloadFeed() }
  return <>
    <div className="qhead"><span>OreLink commodity basket</span><b className={avg >= 0 ? 'up' : 'dn'}>{(avg >= 0 ? '▲ +' : '▼ ') + avg.toFixed(2)}%</b></div>
    <div className="qw"><table className="qt"><tbody>
      <tr><th>Commodity</th><th>Price</th><th>% Change</th><th>Change</th><th>Volume</th><th>52W High</th><th>52W Low</th>{admin && <th />}</tr>
      {rows.map((x) => {
        const up = (+x.pct) >= 0, c = up ? 'up' : 'dn'
        return (
          <tr key={x.sym}>
            <td><b>{x.sym}</b><div className="sub">{x.name}</div></td>
            <td className={c}>{(up ? '▲ ' : '▼ ') + pm(x.price)}</td>
            <td className={c}>{(up ? '+' : '') + (+x.pct).toFixed(2)}%</td>
            <td className={c}>{pm(x.chg)}</td>
            <td>{x.vol || '-'}</td><td>{x.hi || '-'}</td><td>{x.lo || '-'}</td>
            {admin && <td><button className="lnk" onClick={() => del(x.sym)} aria-label={'Remove ' + x.sym}>{'✕'}</button></td>}
          </tr>
        )
      })}
    </tbody></table></div>
  </>
}

// Admin price form (prototype qForm). Saving a symbol that exists replaces it.
function QuoteForm() {
  const [f, setF] = useState({ s: '', n: '', p: '', c: '', g: '', v: '', h: '', l: '' })
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save() {
    if (!f.s.trim() || f.p === '' || isNaN(+f.p)) { setMsg('Enter a symbol and a price'); return }
    const { error } = await supabase.from('quotes').upsert({
      sym: f.s.trim().toUpperCase(), name: f.n.trim() || f.s.trim().toUpperCase(), price: +f.p, pct: +f.c || 0, chg: +f.g || 0,
      vol: f.v.trim() || null, hi: f.h.trim() || null, lo: f.l.trim() || null, sample: false, updated_at: new Date().toISOString(),
    })
    if (error) { setMsg('Could not save: ' + error.message); return }
    setF({ s: '', n: '', p: '', c: '', g: '', v: '', h: '', l: '' }); setMsg('Saved ✓'); reloadFeed()
  }
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="big">Update a price (admin)</div>
      <div className="sub">Saving a symbol that already exists replaces it.</div>
      <label>Symbol</label><input placeholder="e.g. XAU" value={f.s} onChange={set('s')} />
      <label>Name and unit</label><input placeholder="e.g. Gold, USD per oz" value={f.n} onChange={set('n')} />
      <label>Price</label><input type="number" step="any" value={f.p} onChange={set('p')} />
      <label>% change</label><input type="number" step="any" value={f.c} onChange={set('c')} />
      <label>Change</label><input type="number" step="any" value={f.g} onChange={set('g')} />
      <label>Volume (optional)</label><input value={f.v} onChange={set('v')} />
      <label>52-week high</label><input value={f.h} onChange={set('h')} />
      <label>52-week low</label><input value={f.l} onChange={set('l')} />
      {msg && <div className={/^Saved/.test(msg) ? 'note' : 'warn'}>{msg}</div>}
      <button className="btn" onClick={save}>Save price</button>
    </div>
  )
}

// Feed page (prototype feedPage): price tape, commodity table, admin price form, latest news.
export default function Feed() {
  const { feed, quotes } = useFeed()
  const { isAdmin } = useAuth()
  const n = feed.filter((x) => x.type === 'news')
  const notes = feed.filter((x) => x.type === 'price')
  return (
    <div className="pgw">
      <h2 style={{ margin: '10px 0' }}>Feed</h2>
      <div className="feed-tape"><Ticker /></div>
      {quotes.length ? <>
        <QuoteTable quotes={quotes} admin={isAdmin} />
        <div className="sub" style={{ marginTop: 6 }}>{quotes.some((x) => x.sample && (x.kind || 'intl') === 'intl') ? 'Sample values for testing. Not live prices.' : quotes.some((x) => x.source === 'metalcharts') ? <>International prices update every 4 hours. Metal prices by <a href="https://metalcharts.org" target="_blank" rel="noopener noreferrer">MetalCharts</a>. Local prices are set by the OreLink team.</> : 'Reference prices updated by the OreLink team. Not a live exchange feed.'}</div>
      </> : <div className="note">No prices posted yet.</div>}
      {isAdmin && <QuoteForm />}
      {notes.length > 0 && <>
        <div className="big" style={{ margin: '20px 0 6px' }}>Price notes</div>
        {notes.slice(0, 5).map((x) => <NewsItem key={x.id} x={x} />)}
      </>}
      <div className="big" style={{ margin: '20px 0 6px' }}>Latest news</div>
      {n.length ? n.slice(0, 5).map((x) => <NewsItem key={x.id} x={x} />) : <div className="note">No news yet.</div>}
      {isAdmin && <FeedForm type="news" />}
    </div>
  )
}
