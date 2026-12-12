import '../styles/orelink.css'
import '../styles/desktop.css'
import '../styles/landing.css'
import '../styles/landing2.css'
import '../styles/deal.css'
import '../styles/news.css'
import '../styles/prices.css'
import '../styles/map.css'
import '../styles/verify.css'
import '../styles/analytics.css'
import '../styles/admin.css'
import '../styles/home.css'
import '../styles/light.css'
import '../styles/loader.css'
import '../styles/bold.css'
import Providers from '../components/Providers.jsx'

export const metadata = {
  title: 'OreLink - Zimbabwe\'s Mining Marketplace',
  description: 'Buy and sell minerals, equipment, fuel and mining services with verified traders in Zimbabwe and the region.',
  icons: { icon: [{ url: '/favicon.ico', sizes: 'any' }, { url: '/icon-512.png', type: 'image/png', sizes: '512x512' }], apple: '/apple-icon.png' },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090d12',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
