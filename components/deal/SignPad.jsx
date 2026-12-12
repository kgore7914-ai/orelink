'use client'
import { useEffect, useRef, useState } from 'react'

// Sign with a finger or mouse. onChange gets a PNG data URL, or '' when cleared.
export default function SignPad({ onChange }) {
  const cv = useRef(null)
  const drawing = useRef(false)
  const last = useRef(null)
  const [has, setHas] = useState(false)

  useEffect(() => {
    const c = cv.current
    if (!c) return
    const r = c.getBoundingClientRect()
    c.width = Math.round(r.width * 1.5) || 600
    c.height = Math.round(r.height * 1.5) || 200
    const g = c.getContext('2d')
    g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#f2f4f7'
  }, [])

  function pt(e) {
    const c = cv.current, r = c.getBoundingClientRect()
    return [(e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height)]
  }
  function down(e) {
    e.preventDefault()
    try { cv.current.setPointerCapture(e.pointerId) } catch (x) {}
    drawing.current = true; last.current = pt(e)
  }
  function move(e) {
    if (!drawing.current) return
    const p = pt(e), g = cv.current.getContext('2d'), l = last.current
    g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(p[0], p[1]); g.stroke()
    last.current = p
    if (!has) setHas(true)
  }
  function up() {
    if (!drawing.current) return
    drawing.current = false
    if (has || cv.current) onChange(cv.current.toDataURL('image/png'))
  }
  function clear() {
    const c = cv.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    setHas(false); onChange('')
  }

  return (
    <div className={'sigpad' + (has ? ' has' : '')}>
      <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} aria-label="Signature box" role="img" />
      {!has && <div className="ph2">Sign here with your finger</div>}
      {has && <button type="button" className="clr" onClick={clear}>Clear</button>}
    </div>
  )
}
