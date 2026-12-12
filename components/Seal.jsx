// OreLink verified seal (design "OreLink – Account", badge option C).
const PTS = (() => {
  const p = []
  for (let i = 0; i < 24; i++) {
    const r = i % 2 === 0 ? 10.6 : 9.0, a = (Math.PI * 2 * i) / 24 - Math.PI / 2
    p.push((12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2))
  }
  return 'M' + p.join(' L') + 'Z'
})()

export default function Seal({ z = 18, title = 'OreLink verified' }) {
  return (
    <svg className="seal" width={z} height={z} viewBox="0 0 24 24" role="img" aria-label={title}>
      <path d={PTS} fill="#2fd37a" />
      <circle cx="12" cy="12" r="6.9" fill="none" stroke="#06210f" strokeOpacity=".3" strokeWidth="1" />
      <path d="M8.2 12.4l2.6 2.6 5-5.4" fill="none" stroke="#06210f" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
