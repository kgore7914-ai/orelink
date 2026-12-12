'use client'
import { useNavigate, useLocation } from '../lib/nav.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Icon } from './Icons.jsx'
import Ticker from './Ticker.jsx'
import { initials } from '../lib/util.js'

export function Logo({ className, dark }) {
  // dark: the logo sits on the dark frame (sidebar, phone menu), even in the light theme
  const light = !dark && document.documentElement.getAttribute('data-theme') === 'light'
  return <img className={className || 'wm'} src={light ? '/logo-light.png' : '/logo-dark.png'} alt="OreLink" />
}

// Phones: menu, logo, then search, alerts and avatar, then the price tape.
// Laptops (styles/desktop.css): the sidebar on the left, and the header is
// one line: the price tape, then search, alerts and avatar on the right.
// minimal = logo only (used during sign-up), like the prototype.
export default function Header({ minimal, onMenu, notifCount }) {
  const nav = useNavigate()
  const { profile } = useAuth()
  const nb = notifCount || 0
  // On the marketplace the search bar is right there, so the search button is hidden.
  const onMarket = useLocation().pathname === '/market'
  return (
    <div className="top">
      <header>
        {!minimal && (
          <button className="burger" aria-label="Menu" onClick={onMenu}><Icon name="burger" /></button>
        )}
        <div className="brand"><Logo /></div>
        <div className="hr">
          {!minimal && (
            <>
              {!onMarket && <button className="hb srch" aria-label="Search" onClick={() => nav('/market?focus=1')}><Icon name="search" /></button>}
              <button className="hb" aria-label="Alerts" onClick={() => nav('/notifications')}>
                <Icon name="bell" />{nb > 0 && <i className="bd2">{nb > 9 ? '9+' : nb}</i>}
              </button>
              <button className="avh" aria-label="Profile" onClick={() => nav('/me')}>{initials(profile && profile.name)}</button>
            </>
          )}
        </div>
      </header>
      {!minimal && <Ticker />}
      {!minimal && (
        <div className="dico">
          {!onMarket && <button className="dib" aria-label="Search" title="Search" onClick={() => nav('/market?focus=1')}><Icon name="search" /></button>}
          <button className="dib" aria-label="Alerts" title="Alerts" onClick={() => nav('/notifications')}>
            <Icon name="bell" />{nb > 0 && <i className="bd2">{nb > 9 ? '9+' : nb}</i>}
          </button>
          <button className="avh" aria-label="Profile" title="Your profile" onClick={() => nav('/me')}>{initials(profile && profile.name)}</button>
        </div>
      )}
    </div>
  )
}
