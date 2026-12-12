'use client'
import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient.js'

// Mining news pulled in every hour from RSS feeds (database part 22).
// Local = Zimbabwe stories, International = everything else.
let cache = null
let pending = null
const listeners = new Set()

async function fetchNews() {
  const since = new Date(Date.now() - 30 * 864e5).toISOString()
  const [n, s] = await Promise.all([
    supabase.from('news_items').select('id,source_id,scope,title,summary,link,img,published_at').gte('published_at', since).order('published_at', { ascending: false }).limit(400),
    supabase.from('news_sources').select('id,name'),
  ])
  const names = {}
  ;(s.data || []).forEach((x) => { names[x.id] = x.name })
  cache = { items: n.data || [], names, ok: !n.error, t: Date.now() }
  listeners.forEach((fn) => fn(cache))
  return cache
}

export function useNews() {
  const [d, setD] = useState(cache || { items: [], names: {}, ok: true, loading: true })
  useEffect(() => {
    listeners.add(setD)
    if (!cache && !pending) pending = fetchNews()
    else if (cache && Date.now() - cache.t > 15 * 60000) { cache.t = Date.now(); pending = fetchNews() }  // refresh after 15 minutes
    return () => listeners.delete(setD)
  }, [])
  return d
}

// A matching OreLink stock photo when a story has no picture of its own.
const STOCK = [
  [/gold|bullion|fidelity|refiner/i, '/home/feat-gold.webp'],
  [/copper|cathode/i, '/home/feat-copper.webp'],
  [/chrom|ferrochrome|smelter/i, '/home/feat-chrome.webp'],
  [/lithium|spodumene|petalite|battery/i, '/home/feat-lithium.webp'],
  [/excavator|equipment|machine|loader/i, '/home/eq-excavators.webp'],
  [/truck|haul|transport|logistic|rail|port/i, '/home/eq-trucks.webp'],
  [/drill|explor|blast/i, '/home/eq-drills.webp'],
  [/crush|plant|process|mill/i, '/home/eq-crushers.webp'],
  [/survey|geolog|licen|pegg|policy|minister|law|bill/i, '/home/sv-professional.webp'],
]
const ROTATE = ['/home/feat-gold.webp', '/home/eq-excavators.webp', '/home/feat-chrome.webp', '/home/sv-contractors.webp', '/home/feat-lithium.webp', '/home/eq-trucks.webp']
export function stockFor(text, i) {
  const m = STOCK.find(([re]) => re.test(text || ''))
  return m ? m[1] : ROTATE[(i || 0) % ROTATE.length]
}

// Colour of each source's little badge
export const SRC_COLOR = {
  orelink: '#c98a1c', 'mining-zimbabwe': '#1d6a49', 'mining-weekly': '#b4571b', 'mining-weekly-africa': '#b4571b',
  'mining-com': '#2563eb', 'mining-technology': '#7c3aed', 'intl-mining': '#0e7490', 'global-mining-review': '#be185d',
}

export function newsAgo(ts) {
  const s = (Date.now() - ts) / 1000
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'
  if (s < 86400) return Math.round(s / 3600) + ' h ago'
  if (s < 172800) return 'Yesterday'
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
