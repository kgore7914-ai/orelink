import { Suspense } from 'react'
import Listing from '../../components/screens/Listing.jsx'

export default function Page() {
  return <Suspense fallback={null}><Listing /></Suspense>
}
