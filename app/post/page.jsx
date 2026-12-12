import { Suspense } from 'react'
import Post from '../../components/screens/Post.jsx'

export default function Page() {
  return <Suspense fallback={null}><Post /></Suspense>
}
