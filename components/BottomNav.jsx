'use client'
import { Suspense } from 'react'
import { useLocation, useNavigate, useSearchParams } from '../lib/nav.js'
import { Icon } from './Icons.jsx'

// Dashboard bottom bar icons (prototype dnavBar).
const DI = {
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  chart: <path d="M4 20h16M7 20v-7M12 20V5M17 20v-10" />,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
}

// On the dashboard the bottom bar switches to dashboard sections, like the prototype.
function DashNav({ un }) {
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const sec = qs.get('sec') || ''
  const b = (to, ic, label, on, cnt) => (
    <button key={label} className={on ? 'on' : ''} onClick={() => nav(to)}>
      <svg viewBox="0 0 24 24">{DI[ic]}</svg><span>{label}</span>
      {cnt > 0 && <i className="bd">{cnt > 9 ? '9+' : cnt}</i>}
    </button>
  )
  return (
    <nav>
      {b('/dash?sec=listings', 'list', 'My Listings', sec === 'listings')}
      {b('/dash?sec=enq', 'mail', 'Enquiries', sec === 'enq')}
      {b('/dash?sec=an', 'chart', 'Analytics', sec === 'an')}
      {b('/chats', 'chat', 'Deals', false, un)}
      {b('/me', 'user', 'Profile', false)}
    </nav>
  )
}

const HOME_PAGES = ['/', '/news', '/feed', '/prices', '/minerals', '/equipment', '/services', '/seller']

// Bottom bar, same order and behaviour as the prototype's navBar().
export default function BottomNav({ unread }) {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const onMarket = pathname.startsWith('/market')
  const un = unread || 0
  if (pathname.startsWith('/dash')) return <Suspense fallback={null}><DashNav un={un} /></Suspense>

  function B({ to, ic, label, cnt, on, plus }) {
    return (
      <button className={(on ? 'on ' : '') + (plus ? 'plus' : '')} onClick={() => nav(to)}>
        <Icon name={ic} />{!plus && <span>{label}</span>}
        {cnt > 0 && <i className="bd">{cnt > 9 ? '9+' : cnt}</i>}
      </button>
    )
  }

  return (
    <nav>
      <B to="/" ic="home" label="Home" on={HOME_PAGES.includes(pathname)} />
      {onMarket ? <B to="/chats" ic="chat" label="Deals" cnt={un} /> : <B to="/market" ic="market" label="Market" />}
      {onMarket ? <B to="/post" ic="plus" label="Post" plus /> : <B to="/chats" ic="chat" label="Deals" cnt={un} on={pathname.startsWith('/chats')} />}
      <B to="/dash" ic="dash" label="Dashboard" on={pathname.startsWith('/dash')} />
      <B to="/events" ic="events" label="Events" on={pathname === '/events'} />
    </nav>
  )
}
