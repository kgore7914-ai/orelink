import { Suspense } from 'react'
import Chats from '../../components/screens/Chats.jsx'

export default function Page() {
  return <Suspense fallback={null}><Chats /></Suspense>
}
