'use client'
import { useEffect } from 'react'

// Short share links forward to the listing or story. WhatsApp reads the page's
// title, summary and picture first, which is what makes the card in the chat.
export default function ShareGo({ to }) {
  useEffect(() => { window.location.replace(to) }, [to])
  return <main><div className="note">Opening on OreLink… <a href={to}>Tap here if nothing happens</a>.</div></main>
}
