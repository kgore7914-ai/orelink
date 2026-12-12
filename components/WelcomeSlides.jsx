'use client'
import { useEffect, useState } from 'react'
import { SLIDES } from '../lib/welcomeSlides.js'

// The three welcome slides. Each slide plays its own animation once, then the
// next one starts; after slide 3 it goes back to slide 1. Tapping a progress
// bar jumps to that slide.
export default function WelcomeSlides() {
  const [i, setI] = useState(0)
  const [run, setRun] = useState(0)
  useEffect(() => {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => { setI((v) => (v + 1) % SLIDES.length); setRun((r) => r + 1) }, (reduce ? 6 : SLIDES[i].dur) * 1000)
    return () => clearTimeout(t)
  }, [i, run])
  const s = SLIDES[i]
  return (
    <div className="wls">
      <div className="wls-art" key={run}>
        <style dangerouslySetInnerHTML={{ __html: s.css }} />
        <div className="wls-svg" dangerouslySetInnerHTML={{ __html: s.svg }} />
      </div>
      <div className="wls-tx" key={'t' + run}>
        <h1>{s.h}</h1>
        <p>{s.p}</p>
      </div>
      <div className="wls-bars" role="tablist" aria-label="Welcome slides">
        {SLIDES.map((x, k) => (
          <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={'Slide ' + (k + 1)} onClick={() => { setI(k); setRun((r) => r + 1) }}>
            <i style={k === i ? { animationDuration: x.dur + 's' } : undefined} className={k === i ? 'on' : k < i ? 'done' : ''} key={k === i ? run : 'x'} />
          </button>
        ))}
      </div>
    </div>
  )
}
