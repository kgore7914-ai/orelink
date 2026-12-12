import { Suspense } from 'react'
import Seller from '../../components/screens/Seller.jsx'

export default function Page() {
  return <Suspense fallback={null}><Seller /></Suspense>
}
