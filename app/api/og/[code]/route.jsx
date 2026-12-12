// The share picture WhatsApp shows on top of a channel post: orelink.co.zw/api/og/CODE
// 1200 x 630, drawn from the listing or story (lib/ShareCard.jsx).
import { ImageResponse } from 'next/og'
import { readFile } from 'fs/promises'
import path from 'path'
import { shareLookup, publicMedia } from '../../../../lib/server/share.js'
import { shareInfo, sharePhoto } from '../../../../lib/share.js'
import ShareCard from '../../../../lib/ShareCard.jsx'

export const runtime = 'nodejs'

const pub = (p) => path.join(process.cwd(), 'public', p)
let fonts = null
async function loadFonts() {
  if (fonts) return fonts
  const [anton, medium, bold] = await Promise.all(['Anton-Regular.ttf', 'Poppins-Medium.ttf', 'Poppins-Bold.ttf'].map((f) => readFile(pub('fonts/' + f))))
  fonts = [
    { name: 'Anton', data: anton, weight: 400, style: 'normal' },
    { name: 'Poppins', data: medium, weight: 500, style: 'normal' },
    { name: 'Poppins', data: bold, weight: 700, style: 'normal' },
  ]
  return fonts
}

export async function GET(request, { params }) {
  const { code } = await params
  const x = await shareLookup(code)
  if (!x) return new Response('Not found', { status: 404 })
  const s = shareInfo(x)
  // The member's own photo when it's a JPEG or PNG, otherwise a matching OreLink photo.
  let photo = /\.(jpe?g|png)$/i.test(x.img_path || '') ? publicMedia(x.img_path) : ''
  if (!photo) photo = 'data:image/jpeg;base64,' + (await readFile(pub(sharePhoto(x).slice(1)))).toString('base64')
  return new ImageResponse(<ShareCard s={s} photo={photo} />, {
    width: 1200, height: 630, fonts: await loadFonts(),
    headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' },
  })
}
