'use client'
import { useEffect, useRef, useState } from 'react'
import { loadLandmarker, readFrame } from '../../lib/faceCheck.js'

// Live selfie with a liveness check (design "OreLink – Verification", board 1):
// face in the oval -> blink -> turn your head. Runs on the device.
// onDone({ blob, live: { blink, turn } }) with a straight-on photo; onCancel().
const STEPS = [['face', 'Face found', 'Good light, one face'], ['blink', 'Blink', 'Close both eyes, then open'], ['turn', 'Turn your head left', 'Slowly, then back to the centre']]
const PROMPT = {
  load: 'Getting the camera ready…', face: 'Put your face inside the oval', blink: 'Now blink', turn: 'Now slowly turn your head left',
  two: 'Only one face, please', far: 'Come a little closer', done: 'Done',
}

export default function LiveSelfie({ onDone, onCancel }) {
  const video = useRef(null)
  const [stage, setStage] = useState('load') // load | face | blink | turn | done | error
  const [hint, setHint] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true, raf = 0, stream = null, lm = null
    let st = 'face', shot = null, eyesOpen = false, startAt = Date.now(), lastT = -1
    const cv = document.createElement('canvas')
    const grab = () => {
      const v = video.current
      cv.width = v.videoWidth; cv.height = v.videoHeight
      cv.getContext('2d').drawImage(v, 0, 0)
      return new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9))
    }
    const finish = async () => {
      st = 'done'; setStage('done'); setHint('')
      const blob = shot || (await grab())
      if (alive) onDone({ blob, live: { blink: true, turn: true } })
    }
    const loop = async () => {
      if (!alive) return
      const v = video.current
      if (v && v.readyState >= 2 && v.currentTime !== lastT) {
        lastT = v.currentTime
        const f = readFrame(lm.detectForVideo(v, performance.now()))
        if (f.n > 1) setHint('two')
        else if (f.n === 0) setHint('face')
        else if (f.size < 0.22) setHint('far')
        else {
          setHint('')
          if (st === 'face' && Math.abs(f.cx - 0.5) < 0.2 && Math.abs(f.cy - 0.5) < 0.22) { st = 'blink'; setStage('blink') }
          if ((st === 'blink' || st === 'face') && Math.abs(f.yaw) < 0.06 && f.blink < 0.2 && !shot) { shot = await grab() }
          if (st === 'blink') {
            if (f.blink < 0.2) eyesOpen = true
            else if (eyesOpen && f.blink > 0.5) { st = 'turn'; setStage('turn') }
          } else if (st === 'turn' && Math.abs(f.yaw) > 0.18) { await finish(); return }
        }
      }
      if (Date.now() - startAt > 60000) { setErr('That took too long. Try again in good light, holding the phone at eye level.'); setStage('error'); return }
      raf = requestAnimationFrame(loop)
    }
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        if (!alive) return
        video.current.srcObject = stream
        await video.current.play()
      } catch (e) {
        setErr('We could not open your camera. Allow camera access for OreLink in your browser settings, then try again.'); setStage('error'); return
      }
      try {
        lm = await loadLandmarker()
      } catch (e) {
        setErr('The face check could not load. Check your internet connection and try again.'); setStage('error'); return
      }
      if (!alive) return
      startAt = Date.now(); setStage('face'); raf = requestAnimationFrame(loop)
    })()
    return () => { alive = false; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const at = STEPS.findIndex((s) => s[0] === stage)
  const stepState = (i) => (stage === 'done' || (at > i) ? 'ok' : at === i ? 'now' : 'todo')
  const ring = stage === 'done' ? 1 : Math.max(0, at) / STEPS.length
  const prompt = PROMPT[hint] || PROMPT[stage] || ''

  return (
    <div className="lsf" role="dialog" aria-label="Live selfie">
      <div className="lsf-in">
        <div className="lsf-top"><b>Take a live selfie</b><button className="lsf-x" onClick={onCancel} aria-label="Close">×</button></div>
        <p className="sub">Keep your face inside the oval and follow the prompts. This shows you are a real person, not a photo.</p>
        <div className="lsf-cam">
          <video ref={video} playsInline muted />
          <svg viewBox="0 0 300 300" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
            <ellipse cx="150" cy="140" rx="78" ry="100" fill="none" stroke="var(--ac)" strokeWidth="3" />
            {ring > 0 && <path d="M150 40 A78 100 0 1 1 150 240 A78 100 0 1 1 150 40" fill="none" stroke="var(--ok)" strokeWidth="4" strokeLinecap="round"
              pathLength="100" strokeDasharray={ring * 100 + ' 100'} />}
          </svg>
          {prompt && stage !== 'error' && <span className="lsf-say">{prompt}</span>}
        </div>
        {stage === 'error' ? <>
          <div className="warn">{err}</div>
          <button className="btn g" onClick={onCancel}>Close</button>
        </> : <div className="lsf-list">
          {STEPS.map((s, i) => (
            <div key={s[0]} className={'lsf-it ' + stepState(i)}>
              <i>{stepState(i) === 'ok' ? '✓' : ''}</i>
              <span><b>{s[1]}</b><small>{stepState(i) === 'ok' ? 'Done' : stepState(i) === 'now' ? 'In progress…' : s[2]}</small></span>
            </div>
          ))}
        </div>}
        <p className="sub" style={{ fontSize: 12 }}>The check runs on your device. OreLink saves only the result and one still photo for the team.</p>
      </div>
    </div>
  )
}
