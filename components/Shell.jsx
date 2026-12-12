'use client'
import { useEffect, useState } from 'react'
import Header from './Header.jsx'
import BottomNav from './BottomNav.jsx'
import Drawer from './Drawer.jsx'
import Tour from './Tour.jsx'
import Sidebar from './Sidebar.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useUnread } from '../lib/chat.js'
import { useNoticeCount, registerSW } from '../lib/push.js'
import { useLocation } from '../lib/nav.js'

// The signed-in app frame: sidebar (laptops), header + price tape, page,
// bottom bar (phones), menu.
export default function Shell({ children }) {
  const [drw, setDrw] = useState(false)
  const [tour, setTour] = useState(false)
  const { user, isV, restored, isAdmin } = useAuth()
  const { pathname } = useLocation()
  // The admin area has its own full-screen frame (approved design "OreLink – Admin dashboard").
  const adm = isAdmin && pathname.startsWith('/admin')
  const [hideRst, setHideRst] = useState(false)
  useEffect(() => { if (restored) { const t = setTimeout(() => setHideRst(true), 8000); return () => clearTimeout(t) } }, [restored])
  const { total } = useUnread(isV && user ? user.id : null)
  const notices = useNoticeCount(user ? user.id : null)
  // Keep the push service worker running, so alerts already switched on keep arriving.
  useEffect(() => { if (user && typeof Notification !== 'undefined' && Notification.permission === 'granted') registerSW() }, [user])

  useEffect(() => {
    document.body.classList.remove('wel')
    document.body.classList.add('app')
    const t = () => setTour(true)
    window.addEventListener('ol:tour', t)
    return () => { window.removeEventListener('ol:tour', t); document.body.classList.remove('app') }
  }, [])

  useEffect(() => {
    document.body.classList.toggle('admb', adm)
    document.body.classList.toggle('app', !adm)
  }, [adm])

  if (adm) return <div className="admx-root">{children}</div>

  return (
    <>
      <Sidebar onTour={() => setTour(true)} unread={total} />
      <Header onMenu={() => setDrw(true)} notifCount={notices} />
      <BottomNav unread={total} />
      {restored && !hideRst && <div className="rst-t" role="status">{'✓'} Welcome back. Your account is restored.<button aria-label="Close" onClick={() => setHideRst(true)}>×</button></div>}
      <main>
        {children}
        <Drawer open={drw} onClose={() => setDrw(false)} onTour={() => setTour(true)} unread={total} />
      </main>
      {tour && <Tour onClose={() => setTour(false)} />}
    </>
  )
}

export function startTour() {
  setTimeout(() => window.dispatchEvent(new Event('ol:tour')), 250)
}
