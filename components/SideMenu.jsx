'use client'
import { useLocation, useNavigate } from '../lib/nav.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Icon } from './Icons.jsx'
import Badge from './Badge.jsx'

// The menu items shared by the laptop sidebar and the phone menu (☰),
// so both look and work the same. onGo runs after each tap (the phone
// menu uses it to close itself).
export default function SideMenu({ onTour, unread, onGo }) {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const { profile, status, isAdmin } = useAuth()
  const p = profile || {}
  const go = (to) => { nav(to); if (onGo) onGo() }

  const It = ({ to, ic, t, on, n }) => (
    <button className={'sb-it' + (on ? ' on' : '')} onClick={() => go(to)}><Icon name={ic} />{t}
      {n > 0 && <i className="bd" style={{ position: 'static', marginLeft: 'auto' }}>{n > 9 ? '9+' : n}</i>}</button>
  )

  return (
    <>
      <button className="sb-logo" onClick={() => go('/')} aria-label="Home">
        <img className="sb-wm sb-wm-d" src="/logo-dark.png" alt="OreLink" />
        <img className="sb-wm sb-wm-l" src="/logo-light.png" alt="" aria-hidden="true" />
      </button>
      <It to="/" ic="home" t="Home" on={pathname === '/'} />
      <It to="/market" ic="market" t="Marketplace" on={pathname.startsWith('/market')} />
      <It to="/chats" ic="chat" t="Deals" on={pathname.startsWith('/chats')} n={unread} />
      <It to="/dash" ic="dash" t="Dashboard" on={pathname.startsWith('/dash')} />
      <It to="/events" ic="events" t="Events" on={pathname === '/events'} />

      <div className="sb-sec">Discover</div>
      <It to="/news" ic="news" t="News" on={pathname === '/news'} />
      <It to="/feed" ic="bars" t="Prices and feed" on={pathname === '/feed'} />
      <It to="/services" ic="tools" t="Services" on={pathname === '/services'} />
      <It to="/sub" ic="card" t="Subscription" on={pathname === '/sub'} />

      <div className="sb-sec">More</div>
      <It to="/help" ic="help" t="Help and support" on={pathname === '/help'} />
      <It to="/me" ic="gear" t="Settings and privacy" on={pathname === '/me'} />
      <button className="sb-it" onClick={() => { if (onGo) onGo(); if (onTour) onTour() }}><Icon name="tour" />App tour</button>
      <It to="/about" ic="info" t="About us" on={pathname === '/about'} />
      <It to="/terms" ic="doc" t="Terms of use" on={pathname === '/terms'} />
      <It to="/privacy" ic="doc" t="Privacy policy" on={pathname === '/privacy'} />
      {isAdmin && <It to="/admin" ic="shield" t="Admin review" on={pathname === '/admin'} />}

      <div className="sb-gap" />
      <button className="sb-me" onClick={() => go('/me')}>
        <span className="av">{(p.name || '?').charAt(0).toUpperCase()}</span>
        <span style={{ minWidth: 0 }}><b>{p.name || 'Member'}</b><Badge status={status} /></span>
      </button>
    </>
  )
}
