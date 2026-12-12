// The 1200 x 630 share picture (approved design "OreLink – WhatsApp channel posts").
// Drawn by Next's picture maker (next/og), which only understands simple flex
// layouts: every box with more than one child says display: 'flex'.
// s = shareInfo(...) from lib/share.js, photo = image address (data: or https:)

const clip = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t }

export default function ShareCard({ s, photo }) {
  const head = (s.word + ' ' + s.rest).length
  const size = head > 22 ? 70 : head > 16 ? 86 : 104
  const green = s.pillTone === 'green'
  return (
    <div style={{ width: 1200, height: 630, display: 'flex', position: 'relative', background: '#07090c', fontFamily: 'Poppins', color: '#fff' }}>
      {photo ? <img src={photo} width={760} height={630} style={{ position: 'absolute', right: 0, top: 0, width: 760, height: 630, objectFit: 'cover' }} /> : null}
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1200, height: 630, display: 'flex',
        backgroundImage: 'linear-gradient(90deg, #07090c 0%, #07090c 38%, rgba(7,9,12,0.78) 55%, rgba(7,9,12,0) 82%)' }} />
      <div style={{ position: 'absolute', left: 68, top: 58, width: 720, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, letterSpacing: 3 }}>
          <span style={{ color: '#ffffff' }}>ORE</span><span style={{ color: '#f0a92b' }}>LINK</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 46, fontFamily: 'Anton', fontSize: size, lineHeight: 1.05, letterSpacing: 1 }}>
          <span style={{ color: '#f0a92b', marginRight: 24 }}>{s.word}</span><span style={{ color: '#ffffff' }}>{s.rest}</span>
        </div>
        <div style={{ display: 'flex', marginTop: 22, fontSize: 34, fontWeight: 500, color: '#eef1f4' }}>{clip(s.sub, 42)}</div>
        {s.line ? <div style={{ display: 'flex', marginTop: 8, fontSize: 27, fontWeight: 500, color: '#b8c1cc' }}>{clip(s.line, 48)}</div> : null}
        <div style={{ display: 'flex', marginTop: 34 }}>
          <div style={{ display: 'flex', background: green ? '#1d6a49' : '#f0a92b', color: green ? '#d9fbe9' : '#1b1405',
            fontSize: 27, fontWeight: 700, padding: '10px 26px', borderRadius: 14 }}>{s.pill}</div>
        </div>
      </div>
      <div style={{ position: 'absolute', right: 26, bottom: 22, display: 'flex', fontSize: 22, fontWeight: 500, color: '#dfe3e8',
        background: 'rgba(0,0,0,0.5)', padding: '5px 14px', borderRadius: 10 }}>orelink.co.zw</div>
    </div>
  )
}
