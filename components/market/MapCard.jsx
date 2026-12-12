'use client'
import { useEffect, useRef, useState } from 'react'
import 'mapbox-gl/dist/mapbox-gl.css'
import { DC } from '../../lib/constants.js'
import { locOf, ZW } from '../../lib/market.js'

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN

// The prototype's drawn map of Zimbabwe. Used if Mapbox cannot load (no token, offline).
function proj(lat, lon) { return [(lon - 25) * 44, (-15.4 - lat) * 44] }
function SvgMap({ l, label }) {
  const pp = proj(l.lat, l.lng)
  const poly = ZW.map((q) => { const a = proj(q[1], q[0]); return a[0].toFixed(0) + ',' + a[1].toFixed(0) }).join(' ')
  const bx = Math.min(Math.max(pp[0], 34), 326)
  return (
    <svg viewBox="0 0 360 316">
      <polygon points={poly} fill="#142031" stroke="#2a3a4d" strokeWidth="2" />
      {Object.keys(DC).filter((k) => k !== 'Other').map((k) => {
        const a = proj(DC[k][0], DC[k][1])
        return (
          <g key={k}>
            <circle cx={a[0].toFixed(0)} cy={a[1].toFixed(0)} r="3" fill="#3a4a5d" />
            <text x={(a[0] > 300 ? a[0] - 6 : a[0] + 6).toFixed(0)} y={(a[1] + 4).toFixed(0)} fontSize="10" fill="#7d8a9a" textAnchor={a[0] > 300 ? 'end' : 'start'}>{k}</text>
          </g>
        )
      })}
      <g transform={'translate(' + pp[0].toFixed(0) + ',' + pp[1].toFixed(0) + ')'}>
        <path d="M0 0C-8-10-14-16-14-24a14 14 0 0 1 28 0C14-16 8-10 0 0z" fill="#f0a92b" />
        <circle cy="-24" r="5.5" fill="#1b1405" />
      </g>
      <g transform={'translate(' + (bx - 30).toFixed(0) + ',' + (pp[1] - 72).toFixed(0) + ')'}>
        <rect width="60" height="24" rx="12" fill="#fff" />
        <text x="30" y="16" fontSize="12" fontWeight="700" textAnchor="middle" fill="#1d1b18">{label}</text>
      </g>
    </svg>
  )
}

const PIN = '<svg width="28" height="38" viewBox="-14 -38 28 38" xmlns="http://www.w3.org/2000/svg"><path d="M0 0C-8-10-14-16-14-24a14 14 0 0 1 28 0C14-16 8-10 0 0z" fill="#f0a92b"/><circle cy="-24" r="5.5" fill="#1b1405"/></svg>'

// A circle (as a GeoJSON polygon) around the district centre, so approximate
// locations show an area instead of a precise spot.
function circle(lng, lat, km, n = 64) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI
    pts.push([lng + (km / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(a), lat + (km / 110.574) * Math.sin(a)])
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] } }
}

const STYLES = {
  dark: 'mapbox://styles/mapbox/dark-v11',
  light: 'mapbox://styles/mapbox/light-v11',
  sat: 'mapbox://styles/mapbox/satellite-streets-v12',
}

// Location card on the listing page (prototype mapCard), drawn with Mapbox.
export default function MapCard({ it, rating }) {
  const l = locOf(it)
  const box = useRef(null)
  const mapRef = useRef(null)
  const [failed, setFailed] = useState(!TOKEN)
  const [sat, setSat] = useState(false)

  useEffect(() => {
    if (!TOKEN) return
    let live = true
    import('mapbox-gl').then((mod) => {
      if (!live || !box.current) return
      const mapboxgl = mod.default || mod
      mapboxgl.accessToken = TOKEN
      const light = document.documentElement.getAttribute('data-theme') === 'light'
      const map = new mapboxgl.Map({
        container: box.current,
        style: light ? STYLES.light : STYLES.dark,
        center: [l.lng, l.lat],
        zoom: l.exact ? 11 : 8.5,
        cooperativeGestures: true,
        attributionControl: true,
      })
      mapRef.current = map
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
      map.on('error', (e) => { if (e && e.error && /token|unauthori[sz]ed|401|403/i.test(String(e.error.message || e.error.status))) setFailed(true) })

      const el = document.createElement('div')
      el.innerHTML = PIN
      el.style.lineHeight = '0'
      new mapboxgl.Marker({ element: el, anchor: 'bottom' }).setLngLat([l.lng, l.lat]).addTo(map)

      // Re-draw the approximate area every time the style changes (dark/satellite).
      const addArea = () => {
        if (l.exact || map.getSource('ol-area')) return
        map.addSource('ol-area', { type: 'geojson', data: circle(l.lng, l.lat, 12) })
        map.addLayer({ id: 'ol-area-fill', type: 'fill', source: 'ol-area', paint: { 'fill-color': '#f0a92b', 'fill-opacity': 0.15 } })
        map.addLayer({ id: 'ol-area-line', type: 'line', source: 'ol-area', paint: { 'line-color': '#f0a92b', 'line-width': 2 } })
      }
      map.on('style.load', addArea)
    }).catch(() => { if (live) setFailed(true) })
    return () => { live = false; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null } }
  }, [l.lat, l.lng, l.exact])

  function toggleSat() {
    const m = mapRef.current
    if (!m) return
    const light = document.documentElement.getAttribute('data-theme') === 'light'
    m.setStyle(sat ? (light ? STYLES.light : STYLES.dark) : STYLES.sat)
    setSat(!sat)
  }

  return (
    <div className="mapc">
      {failed ? <SvgMap l={l} label={rating} /> : (
        <div style={{ position: 'relative' }}>
          <div ref={box} className="olmap" />
          <button className="mbsat" onClick={toggleSat}>{sat ? 'Map' : 'Satellite'}</button>
        </div>
      )}
      <div className="mapf">
        <div><b>{it.district}</b><div className="sub">{l.exact ? 'Location shared by the seller' : 'Approximate: district area'}</div></div>
        <a className="btn s" href={'https://www.google.com/maps/search/?api=1&query=' + l.lat + ',' + l.lng} target="_blank" rel="noopener noreferrer">Open in Maps</a>
      </div>
    </div>
  )
}
