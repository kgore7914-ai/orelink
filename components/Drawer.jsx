'use client'
import SideMenu from './SideMenu.jsx'

// Phone menu (☰): the same items and look as the laptop sidebar.
export default function Drawer({ open, onClose, onTour, unread }) {
  if (!open) return null
  return (
    <>
      <div className="dr-ov" onClick={onClose} />
      <aside className="dr sbm" role="dialog" aria-label="Menu">
        <SideMenu onTour={onTour} unread={unread} onGo={onClose} />
      </aside>
    </>
  )
}
