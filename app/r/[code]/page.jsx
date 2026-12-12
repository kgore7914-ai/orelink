// orelink.co.zw/r/CODE (listings and buyer requests) and /n/CODE (news, same page).
// WhatsApp reads this page's title, summary and picture (/api/og/CODE) to draw the card.
import { headers } from 'next/headers'
import { shareLookup } from '../../../lib/server/share.js'
import { shareInfo } from '../../../lib/share.js'
import ShareGo from '../../../components/ShareGo.jsx'

async function base() {
  const env = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  if (env) return env
  const h = await headers()
  return (h.get('x-forwarded-proto') || 'https') + '://' + (h.get('x-forwarded-host') || h.get('host') || 'orelink.co.zw')
}

export async function generateMetadata({ params }) {
  const { code } = await params
  const x = await shareLookup(code)
  if (!x) return { title: 'OreLink', description: 'Zimbabwe’s mining marketplace.' }
  const s = shareInfo(x)
  const site = await base()
  const img = site + '/api/og/' + code
  return {
    metadataBase: new URL(site),
    title: s.title + ' | OreLink',
    description: s.desc,
    openGraph: { title: s.title, description: s.desc, siteName: 'OreLink', type: 'website', url: site + (x.col === 'feed' ? '/n/' : '/r/') + code,
      images: [{ url: img, width: 1200, height: 630, alt: s.title }] },
    twitter: { card: 'summary_large_image', title: s.title, description: s.desc, images: [img] },
  }
}

export default async function Page({ params }) {
  const { code } = await params
  const x = await shareLookup(code)
  const to = !x ? '/market' : x.col === 'feed' ? '/news?id=' + x.id : '/listing?ref=' + x.col + ':' + x.id
  return <ShareGo to={to} />
}
