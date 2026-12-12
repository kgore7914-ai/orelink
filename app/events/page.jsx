import { Suspense } from 'react'
import Stories from '../../components/screens/Stories.jsx'

export default function Page() {
  return <Suspense fallback={null}><Stories kind="event" /></Suspense>
}
