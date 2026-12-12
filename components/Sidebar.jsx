'use client'
import SideMenu from './SideMenu.jsx'

// Laptop/desktop sidebar (hidden on phones by styles/desktop.css).
// Same items as the phone menu (components/Drawer.jsx).
export default function Sidebar({ onTour, unread }) {
  return (
    <aside className="sb">
      <SideMenu onTour={onTour} unread={unread} />
    </aside>
  )
}
