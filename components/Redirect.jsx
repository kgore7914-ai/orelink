'use client'
import { useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

// Sends an old address to the marketplace section that replaced it.
export default function Redirect({ to }) {
  const r = useRouter()
  const qs = useSearchParams()
  useEffect(() => {
    const extra = qs && qs.toString() ? '&' + qs.toString() : ''
    r.replace(to + extra)
  }, [r, qs, to])
  return null
}
