'use client'
import { fmt, stepFor } from '../../lib/deal.js'

// The + / - control for quantity and price.
export default function Stepper({ label, value, onChange, prefix, suffix, min }) {
  const s = stepFor(value)
  const lo = min == null ? s : min
  const round = (v) => Math.round(v * 1000) / 1000
  return (
    <div className="stp">
      <span>{label}</span>
      <div>
        <button type="button" aria-label={'Less ' + label.toLowerCase()} disabled={value - s < lo} onClick={() => onChange(round(Math.max(lo, value - s)))}>{'−'}</button>
        <b>{prefix || ''}{fmt(value)}{suffix ? ' ' + suffix : ''}</b>
        <button type="button" aria-label={'More ' + label.toLowerCase()} onClick={() => onChange(round(value + s))}>+</button>
      </div>
    </div>
  )
}
