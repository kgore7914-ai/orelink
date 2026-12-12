import { Suspense } from 'react'
import Market from '../../components/screens/Market.jsx'

export default function Page() {
  return <Suspense fallback={null}><Market /></Suspense>
}
