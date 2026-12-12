import { Suspense } from 'react'
import Redirect from '../../components/Redirect.jsx'

export default function Page() {
  return <Suspense fallback={null}><Redirect to="/market?mkt=svc" /></Suspense>
}
