import { Suspense } from 'react'
import Dash from '../../components/screens/Dash.jsx'

export default function Page() {
  return <Suspense fallback={null}><Dash /></Suspense>
}
