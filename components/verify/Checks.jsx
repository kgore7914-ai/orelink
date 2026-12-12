'use client'
// Shows what the automatic checks found on a document (design "OreLink – Verification").
const ICON = { ok: '✓', warn: '!', bad: '×', info: 'i' }

function Row({ s, t, sub }) {
  return <div className={'ck-r ck-' + s}><i aria-hidden="true">{ICON[s] || ''}</i><span><b>{t}</b>{sub && <small>{sub}</small>}</span></div>
}

export default function Checks({ c, admin }) {
  if (!c) return null
  if (c.kind === 'face') {
    const m = c.match
    return (
      <div className="ck">
        {m && m.ok ? <div className="ck-m">
          <div className="ck-mh"><b>Face match</b><b className={'ck-lv ' + m.level}>{m.level === 'strong' ? 'Strong' : m.level === 'possible' ? 'Possible' : 'Weak'}</b></div>
          <div className="ck-bar"><span className={m.level} style={{ width: m.score + '%' }} /></div>
          <small>Score {m.score} of 100. Above 70 is a strong match.{admin ? ' (distance ' + m.dist + ')' : ''}</small>
        </div> : null}
        <Row s={c.live && c.live.blink && c.live.turn ? 'ok' : 'warn'} t={c.live && c.live.blink && c.live.turn ? 'Live person confirmed' : 'No live check'} sub={c.live && c.live.blink && c.live.turn ? 'Blinked and turned head' : 'This selfie was uploaded as a photo'} />
        {m && m.ok && <Row s={m.level === 'strong' ? 'ok' : m.level === 'possible' ? 'warn' : 'bad'} t={m.level === 'strong' ? 'Same person as the ID photo' : m.level === 'possible' ? 'Might be the same person' : 'Does not look like the ID photo'} />}
        {m && !m.ok && <Row s="info" t="Not compared with your ID yet" sub={m.why} />}
        {!m && <Row s="info" t="Not compared with your ID yet" sub="Upload the front of your ID as a photo and we compare them." />}
        {admin && <small className="ck-by">Checked on the member{'’'}s device. You decide.</small>}
      </div>
    )
  }
  if (c.kind === 'doc') {
    if (c.pdf) return <div className="ck"><Row s="info" t="PDF uploaded" sub="The team reads PDFs by eye. A photo lets us check it straight away." /></div>
    return (
      <div className="ck">
        <span className="ck-h">WHAT WE FOUND</span>
        {(c.findings || []).map((f, i) => <Row key={i} {...f} />)}
        {admin && <small className="ck-by">Read on the member{'’'}s device (text confidence {c.conf}%). You decide.</small>}
      </div>
    )
  }
  return null
}
