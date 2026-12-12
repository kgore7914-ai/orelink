'use client'
// The home screen's Map view (design "OreLink – Map", board 5).
// Minerals, equipment and services as pins on a Mapbox map, with the tabs
// and filters floating inside the map and a card for the selected pin.
// Minerals and equipment show an area, never an exact spot; services show
// the location the business shared. Each tab shows examples (marked
// EXAMPLE) until it has a few real items.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useNavigate } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { LIVE_DAYS, loadOwners, ZW } from '../../lib/market.js'
import { TOWNS, COLOR, SAMPLES, SUBS, fromListing, fromEquipment, fromService, pinHtml, iconHtml, photoBg } from '../../lib/mapPins.js'
import { OLMark } from '../Loader.jsx'

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
const STYLE_DARK = process.env.NEXT_PUBLIC_MAPBOX_STYLE || 'mapbox://styles/mapbox/dark-v11'
const STYLE_LIGHT = 'mapbox://styles/mapbox/light-v11'
const ZIM = [[25.2, -22.5], [33.1, -15.5]]
const HEX = 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0 50%)'
const CATS = [['all', 'Everything'], ['min', 'Minerals'], ['eq', 'Equipment'], ['svc', 'Services']]
const NOTE = {
  all: 'Minerals and equipment show the area only. Businesses show their location.',
  min: 'Mineral pins show the area, never the exact site.',
  eq: 'Equipment shows the area it is based in.',
  svc: 'Businesses show the location they shared.',
}

// A ~km circle around a point, for the "somewhere in this area" ring
function circle(lng, lat, km, n = 64) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI
    pts.push([lng + (km / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(a), lat + (km / 110.574) * Math.sin(a)])
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } }] }
}
const EMPTY = { type: 'FeatureCollection', features: [] }
// Each tab keeps its examples until it has this many real items.
const SAMPLES_UNTIL = 5

// Load live listings, equipment and services; add examples to tabs that
// have fewer than SAMPLES_UNTIL real items.
function useMapItems() {
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  useEffect(() => {
    let live = true
    const since = new Date(Date.now() - LIVE_DAYS * 864e5).toISOString()
    const q = (t) => supabase.from(t).select('*').eq('sold', false).gte('created_at', since).order('created_at', { ascending: false }).limit(300)
    Promise.all([q('listings').eq('fuel', false), q('equipment').eq('mine', false), q('services')]).then(async (res) => {
      const [ls, eq, sv] = res.map((r) => (r && r.data) || [])
      const own = await loadOwners(ls.concat(eq, sv).map((x) => x.user_id))
      const bl = user ? await supabase.from('blocks').select('blocked').eq('blocker', user.id) : { data: [] }
      const blocked = new Set(((bl && bl.data) || []).map((x) => x.blocked))
      const ok = (x) => !blocked.has(x.user_id)
      const real = ls.filter(ok).map((x) => fromListing(x, own))
        .concat(eq.filter(ok).map((x) => fromEquipment(x, own)), sv.filter(ok).map((x) => fromService(x, own)))
      const n = { min: 0, eq: 0, svc: 0 }
      real.forEach((x) => { n[x.cat]++ })
      if (live) setItems(real.concat(SAMPLES.filter((s) => n[s.cat] < SAMPLES_UNTIL)))
    }).catch(() => { if (live) setItems(SAMPLES.slice()) })
    return () => { live = false }
  }, [user])
  return items
}

// The drawn map used when Mapbox cannot load (no token, or offline).
// It zooms to the pins on show, like the real map.
const K = 100, ASPECT = 830 / 730
function fbXY(lat, lng) { return [(lng - 25) * K, (-15.3 - lat) * K] }
function viewOf(items) {
  let x0 = 25.2, x1 = 33.1, y0 = -22.5, y1 = -15.5
  if (items.length) {
    x0 = Math.min(...items.map((i) => i.lng)) - 0.45; x1 = Math.max(...items.map((i) => i.lng)) + 0.45
    y0 = Math.min(...items.map((i) => i.lat)) - 0.35; y1 = Math.max(...items.map((i) => i.lat)) + 0.45
  }
  const a = fbXY(y1, x0), b = fbXY(y0, x1)
  let w = b[0] - a[0], h = b[1] - a[1], x = a[0], y = a[1]
  if (w / h < ASPECT) { const nw = h * ASPECT; x -= (nw - w) / 2; w = nw } else { const nh = w / ASPECT; y -= (nh - h) / 2; h = nh }
  return { x, y, w, h }
}
function DrawnMap({ items, sel, pick }) {
  const v = viewOf(items), f = v.w / 830
  const poly = ZW.map((q) => fbXY(q[1], q[0]).map((n) => n.toFixed(1)).join(',')).join(' ')
  return (
    <div className="hmap-fb">
      <div className="hmap-fbi">
        <svg viewBox={v.x + ' ' + v.y + ' ' + v.w + ' ' + v.h} aria-hidden="true">
          <polygon points={poly} fill="#142031" stroke="#2a3a4d" strokeWidth={2 * f} />
          {Object.keys(TOWNS).map((k) => {
            const a = fbXY(TOWNS[k][0], TOWNS[k][1])
            return <g key={k}><circle cx={a[0]} cy={a[1]} r={3 * f} fill="#3a4a5d" /><text x={a[0] + 6 * f} y={a[1] + 14 * f} fontSize={11 * f} fill="#6f7b8a" letterSpacing={f}>{k.toUpperCase()}</text></g>
          })}
        </svg>
        {items.map((it) => {
          const a = fbXY(it.lat, it.lng)
          return (
            <button key={it.id} type="button" className={'mp' + (sel === it.id ? ' on' : '')} aria-label={it.title} aria-pressed={sel === it.id}
              style={{ position: 'absolute', left: ((a[0] - v.x) / v.w * 100) + '%', top: ((a[1] - v.y) / v.h * 100) + '%', zIndex: sel === it.id ? 5 : 2 }}
              onClick={() => pick(it.id)} dangerouslySetInnerHTML={{ __html: pinHtml(it) }} />
          )
        })}
      </div>
    </div>
  )
}

export default function HomeMap({ switcher }) {
  const nav = useNavigate()
  const items = useMapItems()
  const [cat, setCat] = useState('all')
  const [sub, setSub] = useState('all')
  const [sel, setSel] = useState(null)
  // Why the full map couldn't load ('' while it's fine). Any failure shows
  // the simple drawn map instead of a blank screen, with the reason on it.
  const [failReason, setFailReason] = useState('')
  const failed = !TOKEN || !!failReason
  const [ready, setReady] = useState(false)
  const [box, setBox] = useState({ top: 0, bottom: 0, left: 0, right: 0 })
  const wrap = useRef(null), mapEl = useRef(null), mapRef = useRef(null), mbRef = useRef(null), markers = useRef({})

  // The map fills the space between the header and the bottom bar (or the
  // sidebar on laptops), and the page itself stops scrolling.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    document.body.classList.add('mapmode')
    function measure() {
      const top = document.querySelector('.top'), nb = document.querySelector('nav'), sb = document.querySelector('.sb')
      // (offsetParent is null for fixed elements, so check the box instead)
      const vis = (el) => el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0
      setBox({
        top: top ? Math.round(top.getBoundingClientRect().bottom) : 0,
        bottom: vis(nb) ? nb.offsetHeight : 0,
        // follow the header's edges: the sidebar on laptops, and the
        // centred 480px phone frame on in-between widths (tablets, narrow
        // browser windows), so the map lines up with the header and bottom bar
        left: top ? Math.max(0, Math.round(top.getBoundingClientRect().left)) : (vis(sb) ? sb.offsetWidth : 0),
        right: top ? Math.max(0, Math.round(window.innerWidth - top.getBoundingClientRect().right)) : 0,
      })
    }
    measure()
    window.addEventListener('resize', measure)
    const t = setTimeout(measure, 300)
    return () => { document.body.classList.remove('mapmode'); window.removeEventListener('resize', measure); clearTimeout(t) }
  }, [])

  const shown = useMemo(() => (items || []).filter((x) => (cat === 'all' || x.cat === cat) && (sub === 'all' || x.tags.indexOf(sub) >= 0)), [items, cat, sub])
  const counts = useMemo(() => {
    const c = { all: 0, min: 0, eq: 0, svc: 0 }
    ;(items || []).forEach((x) => { c.all++; c[x.cat]++ })
    return c
  }, [items])
  const idx = Math.max(0, shown.findIndex((x) => x.id === sel))
  const cur = shown.length ? shown[idx] : null

  // Mapbox, once
  useEffect(() => {
    if (!TOKEN) return
    let live = true, loaded = false, timer = null, ro = null
    function fail(why) {
      if (!live || loaded) return
      live = false
      clearTimeout(timer)
      if (ro) ro.disconnect()
      try { if (mapRef.current) mapRef.current.remove() } catch (e) { /* already gone */ }
      mapRef.current = null
      markers.current = {}
      setFailReason(why)
    }
    function reason(err) {
      const msg = String((err && (err.message || err.statusText)) || err || '')
      const st = err && (err.status || (/\b(401|403)\b/.exec(msg) || [])[1])
      if (String(st) === '401' || /unauthori[sz]ed|access token|invalid token/i.test(msg)) return 'Mapbox says the token is not valid. Check NEXT_PUBLIC_MAPBOX_TOKEN (it must start with pk.).'
      if (String(st) === '403' || /forbidden/i.test(msg)) return 'Mapbox refused this site. In your Mapbox account, add ' + window.location.origin + ' to the token\'s URL restrictions.'
      if (/failed to fetch|networkerror|load failed|network/i.test(msg)) return 'Could not reach Mapbox. Check the internet connection or turn off the ad blocker for this site.'
      if (/webgl/i.test(msg)) return 'This browser can\'t show the full map (WebGL is off).'
      return 'The full map didn\'t load' + (msg ? ': ' + msg : '.')
    }
    timer = setTimeout(() => fail('Mapbox didn\'t answer in time. Check the connection or ad blocker.'), 12000)
    import('mapbox-gl').then((mod) => {
      if (!live || !mapEl.current) return
      const mb = mod.default || mod
      mbRef.current = mb
      mb.accessToken = TOKEN
      const light = document.documentElement.getAttribute('data-theme') === 'light'
      const map = new mb.Map({ container: mapEl.current, style: light ? STYLE_LIGHT : STYLE_DARK, bounds: ZIM, fitBoundsOptions: { padding: 40 }, attributionControl: true })
      mapRef.current = map
      // once the person drags or zooms, stop re-zooming to the pins on resize
      map.on('dragstart', () => { userMoved.current = true })
      map.on('zoomstart', (e) => { if (e && e.originalEvent) userMoved.current = true })
      map.on('load', () => { map.resize(); if (!userMoved.current) fitRef.current(false) })
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => { if (mapRef.current) { map.resize(); if (!userMoved.current) fitRef.current(false) } })
        ro.observe(mapEl.current)
      }
      setReady(true)
      map.addControl(new mb.NavigationControl({ showCompass: false }), 'top-right')
      map.addControl(new mb.GeolocateControl({ trackUserLocation: false, showUserLocation: true }), 'top-right')
      // Before the map's style arrives, any error means a blank map: fall back.
      map.on('error', (e) => { if (!loaded) fail(reason(e && e.error)) })
      map.on('style.load', () => {
        loaded = true
        clearTimeout(timer)
        // OreLink touch: main roads in a muted gold
        try {
          (map.getStyle().layers || []).forEach((l) => {
            if (l.type === 'line' && /road-(motorway|trunk|primary)/.test(l.id) && !/case|casing/.test(l.id)) map.setPaintProperty(l.id, 'line-color', light ? '#f0b44a' : '#5a4a26')
          })
        } catch (err) { /* style without those layers */ }
        if (!map.getSource('ol-area')) {
          map.addSource('ol-area', { type: 'geojson', data: EMPTY })
          map.addLayer({ id: 'ol-area-fill', type: 'fill', source: 'ol-area', paint: { 'fill-color': '#f0a92b', 'fill-opacity': 0.12 } })
          map.addLayer({ id: 'ol-area-line', type: 'line', source: 'ol-area', paint: { 'line-color': '#f0a92b', 'line-width': 1.5, 'line-dasharray': [2, 2] } })
        }
        map.fire('ol-ready')
      })
    }).catch((err) => fail(reason(err)))
    return () => { live = false; clearTimeout(timer); if (ro) ro.disconnect(); if (mapRef.current) { mapRef.current.remove(); mapRef.current = null } markers.current = {} }
  }, [])

  // Zoom to the pins on show. Runs again whenever the map's box changes size,
  // until the person moves the map themselves, so the first view is never
  // worked out from a half-sized box (which left it zoomed out over Africa).
  const fitRef = useRef(() => {})
  const userMoved = useRef(false)
  fitRef.current = (animate) => {
    const map = mapRef.current
    if (!map || failed || !shown.length) return
    const el = map.getContainer(), W = el.clientWidth, H = el.clientHeight
    if (W < 50 || H < 50) return
    const desk = window.matchMedia('(min-width: 1024px)').matches
    const pad = desk ? { top: 60, bottom: 130, left: 60, right: 60 } : { top: 60, bottom: 170, left: 30, right: 30 }
    // never ask for more padding than the box has room for
    if (pad.top + pad.bottom > H - 60) { const k = (H - 60) / (pad.top + pad.bottom); pad.top *= k; pad.bottom *= k }
    if (pad.left + pad.right > W - 60) { const k = (W - 60) / (pad.left + pad.right); pad.left *= k; pad.right *= k }
    const lngs = shown.map((i) => i.lng), lats = shown.map((i) => i.lat)
    try {
      map.fitBounds([[Math.min(...lngs) - 0.15, Math.min(...lats) - 0.15], [Math.max(...lngs) + 0.15, Math.max(...lats) + 0.15]],
        { padding: pad, maxZoom: 10, duration: animate ? 700 : 0 })
    } catch (e) { /* map not ready to fit yet */ }
  }

  // Keep the map sized to its box (and re-zoom to the pins if untouched)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.resize()
    if (!userMoved.current) fitRef.current(false)
  }, [box])

  // Pins: rebuilt when the filter changes
  useEffect(() => {
    const map = mapRef.current, mb = mbRef.current
    if (!map || !mb || failed) return
    Object.values(markers.current).forEach((m) => m.marker.remove())
    markers.current = {}
    shown.forEach((it) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'mp'
      el.setAttribute('aria-label', it.title)
      el.innerHTML = pinHtml(it)
      el.addEventListener('click', (e) => { e.stopPropagation(); setSel(it.id) })
      markers.current[it.id] = { el, marker: new mb.Marker({ element: el, anchor: 'bottom' }).setLngLat([it.lng, it.lat]).addTo(map) }
    })
  }, [shown, failed, ready])

  // Zoom to the pins on first load, and when the tab or filter changes
  const firstFit = useRef(true)
  useEffect(() => {
    if (!mapRef.current || failed || !shown.length) return
    userMoved.current = false
    fitRef.current(!firstFit.current)
    firstFit.current = false
  }, [cat, sub, ready, failed, items])

  // Selection: highlight the pin, draw its area, bring it into view
  useEffect(() => {
    Object.keys(markers.current).forEach((id) => {
      const on = cur && id === cur.id
      const m = markers.current[id]
      m.el.classList.toggle('on', !!on)
      m.el.setAttribute('aria-pressed', on ? 'true' : 'false')
      m.el.style.zIndex = on ? '5' : '2'
    })
    const map = mapRef.current
    if (!map || failed) return
    const draw = () => {
      const src = map.getSource('ol-area')
      if (src) src.setData(cur && cur.area ? circle(cur.lng, cur.lat, 15) : EMPTY)
    }
    if (map.isStyleLoaded && map.isStyleLoaded()) draw(); else map.once('ol-ready', draw)
    if (cur) {
      const b = map.getBounds && map.getBounds()
      if (b && !b.contains([cur.lng, cur.lat])) map.easeTo({ center: [cur.lng, cur.lat], duration: 600 })
    }
  }, [cur, failed, shown, ready])

  function pickCat(c) { setCat(c); setSub('all'); setSel(null) }
  function step(d) { if (shown.length) setSel(shown[(idx + d + shown.length) % shown.length].id) }
  function act(which) {
    if (!cur || cur.sample) return
    if (which === 1 && cur.dir) { window.open(cur.dir, '_blank', 'noopener'); return }
    nav(cur.href)
  }

  return (
    <div className={'hmap' + (cat === 'all' ? ' all' : '')} ref={wrap} style={{ top: box.top, bottom: box.bottom, left: box.left, right: box.right || 0 }}>
      {failed ? (items ? <DrawnMap items={shown} sel={cur && cur.id} pick={setSel} /> : null) : <div ref={mapEl} className="hmap-map" />}

      <div className="hmap-top">
        <div className="hmap-sw-d">{switcher}</div>
        <div className="hmap-tabs" role="tablist" aria-label="What to show">
          {CATS.map((c) => (
            <button key={c[0]} role="tab" aria-selected={cat === c[0]} className={cat === c[0] ? 'on' : ''} onClick={() => pickCat(c[0])}>
              <i className={'hmap-dot ' + c[0]} style={c[0] === 'min' ? { clipPath: HEX } : undefined} />
              <span>{c[1]}</span><em>{counts[c[0]]}</em>
            </button>
          ))}
        </div>
      </div>
      {SUBS[cat].length > 0 && (
        <div className="hmap-subs" role="group" aria-label="Narrow down">
          {SUBS[cat].filter((s) => s[0] === 'all' || s[0] === 'sale' || s[0] === 'want' || s[0] === 'hire' || s[0] === 'buy' || (items || []).some((x) => x.cat === cat && x.tags.indexOf(s[0]) >= 0)).map((s) => (
            <button key={s[0]} className={sub === s[0] ? 'on' : ''} aria-pressed={sub === s[0]} onClick={() => { setSub(s[0]); setSel(null) }}>{s[1]}</button>
          ))}
        </div>
      )}
      <div className={'hmap-note' + (failed ? ' warn' : '')}>{!TOKEN ? 'Simple map: add your Mapbox token for the full map. ' : failReason ? 'Simple map. ' + failReason + ' ' : ''}{NOTE[cat]}</div>
      {!items && <div className="hmap-load"><OLMark w={56} /><span>Loading the map</span></div>}
      {items && !shown.length && <div className="hmap-load">Nothing here yet.</div>}

      <div className="hmap-bot">
        <div className="hmap-sw-m">{switcher}</div>
        {cur && (
          <div className="hmap-card">
            <button className="hmap-nx" aria-label="Previous" onClick={() => step(-1)}>‹</button>
            <div className="hmc">
              <div className="hmc-top">
                <span className="hmc-ph" style={{ background: photoBg(cur) }} dangerouslySetInnerHTML={{ __html: iconHtml(cur, 'lg') }} />
                <span className="hmc-tx">
                  <span className="hmc-tags">
                    <span className="hmc-bd" style={{ background: COLOR[cur.cat] }}>{cur.badge}</span>
                    {cur.sample && <span className="hmc-ex">EXAMPLE</span>}
                  </span>
                  <b>{cur.title}</b>
                  <span className="hmc-l1">{cur.line1}</span>
                  <span className="hmc-l2">
                    {cur.rate ? '★ ' + cur.rate + ' · ' : ''}{cur.line2}
                    {cur.status ? <> · <em className={cur.ok === 1 ? 'up' : cur.ok === 0 ? 'dn' : ''}>{cur.status}</em></> : null}
                  </span>
                  <span className="hmc-pl">{cur.place}</span>
                </span>
              </div>
              {cur.sample ? (
                <div className="hmc-exn">Example only. Real listings appear here as members post them.</div>
              ) : (
                <div className="hmc-b">
                  <button className="hmc-b1" onClick={() => act(1)}>{cur.btn1}</button>
                  <button className="hmc-b2" onClick={() => act(2)}>{cur.btn2}</button>
                </div>
              )}
            </div>
            <button className="hmap-nx" aria-label="Next" onClick={() => step(1)}>›</button>
          </div>
        )}
      </div>
    </div>
  )
}
