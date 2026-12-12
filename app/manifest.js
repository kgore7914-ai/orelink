// Web app manifest: lets people add OreLink to their home screen.
// iPhones only allow push notifications for apps added to the home screen this way.
export default function manifest() {
  return {
    name: 'OreLink',
    short_name: 'OreLink',
    description: 'Zimbabwe\'s mining marketplace',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#090d12',
    theme_color: '#090d12',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
