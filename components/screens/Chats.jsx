'use client'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useUnread } from '../../lib/chat.js'
import { ago } from '../../lib/market.js'
import { alias, code, DEAL_STATE } from '../../lib/deal.js'
import DealRoom from '../deal/DealRoom.jsx'
import { Lock } from './Market.jsx'
import { SkRows } from '../Loader.jsx'

// Deals page: the list of deal rooms, and the open one. On a laptop both show side by side.
// Members never chat freely: OreLink runs each deal (see components/deal/DealRoom.jsx).
export default function Chats() {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const { user, isV } = useAuth()
  const open = qs.get('t') || ''
  const { counts } = useUnread(user && user.id)
  const [list, setList] = useState(null)

  const load = useCallback(async () => {
    if (!user) return
    const me = user.id
    const [th, bl] = await Promise.all([
      supabase.from('threads').select('*').or('owner.eq.' + me + ',other.eq.' + me).order('updated_at', { ascending: false }),
      supabase.from('blocks').select('blocked').eq('blocker', me),
    ])
    const blocked = new Set((bl.data || []).map((x) => x.blocked))
    const rows = (th.data || []).filter((t) => !blocked.has(t.owner === me ? t.other : t.owner))
    const lids = rows.filter((t) => t.item_type === 'listings').map((t) => t.item_id)
    const ls = lids.length ? await supabase.from('listings').select('id,kind').in('id', lids) : { data: [] }
    const demand = new Set((ls.data || []).filter((x) => x.kind === 'demand').map((x) => x.id))
    setList(rows.map((t) => {
      const buyer = t.item_type === 'listings' && demand.has(t.item_id) ? t.owner : t.other
      const oid = t.owner === me ? t.other : t.owner
      return { ...t, oname: alias(oid, oid === buyer ? 'buyer' : 'seller') }
    }))
  }, [user])

  useEffect(() => { load() }, [load, counts])

  if (!isV) return <div className="pgn"><h2 style={{ margin: '10px 0' }}>Deals</h2><Lock /></div>

  const listView = (
    <div className="chl">
      <h2 style={{ margin: '10px 0 2px' }}>Deals</h2>
      <div className="sub" style={{ marginBottom: 6 }}>OreLink runs every deal for you, from offer to delivery.</div>
      {!list ? <SkRows />
        : list.length ? list.map((x) => {
          const n = counts[x.id] || 0
          const s = (x.deal && x.deal.st) || ''
          return (
            <button key={x.id} className={'tile chtile' + (x.id === open ? ' on' : '')} style={{ width: '100%', margin: '8px 0' }} onClick={() => nav('/chats?t=' + x.id)}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <b>{x.title}</b>{n > 0 && <i className="bd" style={{ position: 'static' }}>{n > 9 ? '9+' : n}</i>}
              </span>
              <span>{x.oname} {'·'} #OL-{code(x.id)} {'·'} {ago(x.updated_at)}{s ? ' · ' + (DEAL_STATE[s] || '') : ''}</span>
              {x.last_body && <span className="sub" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: n > 0 ? 700 : 400 }}>{x.last_body}</span>}
            </button>
          )
        }) : <div className="note">No deals yet. Open a listing and tap Start a deal.</div>}
    </div>
  )

  return (
    <div className={'chp' + (open ? ' has-open' : '')}>
      {listView}
      <div className="chv">
        {open ? <DealRoom key={open} tid={open} onBack={() => { nav('/chats'); load() }} />
          : <div className="note chempty">Choose a deal to open it.</div>}
      </div>
    </div>
  )
}
