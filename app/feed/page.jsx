import { Suspense } from 'react'
import Prices from '../../components/screens/Prices.jsx'

// The Prices page. /feed shows all prices; /feed?m=XAU shows one mineral.
export default function Page() {
  return <Suspense fallback={null}><Prices /></Suspense>
}
