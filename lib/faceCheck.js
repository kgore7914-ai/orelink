'use client'
// Free face checks that run on the member's own phone or laptop.
//  - Liveness: Google MediaPipe Face Landmarker (blink, head turn).
//  - Match: face-api (open source) compares the selfie with the ID photo.
// Nothing here needs an account or a key. The code and models download
// from public CDNs the first time a member uses the check.
// Install once:  pnpm add @mediapipe/tasks-vision@0.10.14 @vladmandic/face-api

const MP_VER = '0.10.14' // keep in step with the installed @mediapipe/tasks-vision
const MP_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + MP_VER + '/wasm'
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const FA_MODELS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model'

let lmP = null
export function loadLandmarker() {
  if (!lmP) {
    lmP = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks(MP_WASM)
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MP_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true,
      })
    })().catch((e) => { lmP = null; throw e })
  }
  return lmP
}

// One video frame -> how many faces, how big and centred, blink and head turn.
export function readFrame(res) {
  const faces = (res && res.faceLandmarks) || []
  if (faces.length !== 1) return { n: faces.length }
  const p = faces[0]
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0
  for (const q of p) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y }
  const L = p[234], R = p[454], N = p[1] // cheek, cheek, nose tip
  const w = Math.abs(R.x - L.x) || 1e-6
  const yaw = (N.x - (L.x + R.x) / 2) / w // about -0.5..0.5; 0 = looking straight
  const cats = (res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories) || []
  const g = (n) => { const c = cats.find((x) => x.categoryName === n); return c ? c.score : 0 }
  return { n: 1, yaw, blink: Math.min(g('eyeBlinkLeft'), g('eyeBlinkRight')), size: x1 - x0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

let faP = null
async function faceApi() {
  if (!faP) {
    faP = (async () => {
      const fa = await import('@vladmandic/face-api')
      await fa.nets.ssdMobilenetv1.loadFromUri(FA_MODELS)
      await fa.nets.faceLandmark68Net.loadFromUri(FA_MODELS)
      await fa.nets.faceRecognitionNet.loadFromUri(FA_MODELS)
      return fa
    })().catch((e) => { faP = null; throw e })
  }
  return faP
}

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.onload = () => res(im)
    im.onerror = () => rej(new Error('Could not open the photo'))
    im.src = src
  })
}

// Compare two photos. score 0-100: 70+ strong, 50-69 possible, below 50 weak.
export async function matchFaces(selfieSrc, idSrc) {
  const fa = await faceApi()
  const [a, b] = await Promise.all([loadImg(selfieSrc), loadImg(idSrc)])
  const opt = new fa.SsdMobilenetv1Options({ minConfidence: 0.4 })
  const da = await fa.detectSingleFace(a, opt).withFaceLandmarks().withFaceDescriptor()
  if (!da) return { ok: false, why: 'No clear face found in the selfie' }
  const db = await fa.detectSingleFace(b, opt).withFaceLandmarks().withFaceDescriptor()
  if (!db) return { ok: false, why: 'No clear face found on the ID photo' }
  const dist = fa.euclideanDistance(da.descriptor, db.descriptor)
  const score = Math.max(0, Math.min(100, Math.round(((0.9 - dist) / 0.5) * 100)))
  return { ok: true, score, dist: Math.round(dist * 1000) / 1000, level: score >= 70 ? 'strong' : score >= 50 ? 'possible' : 'weak' }
}
