// PixelLab-REST im Main-Prozess (Backend-Training-Runner). KEIN Agent-Bash nötig: der Producer-Agent
// liefert nur die Spec, der Main-Prozess macht den Netz-Call. Key liegt NUR in der gitignored .mcp.json
// (mcpServers.pixellab.headers.Authorization = "Bearer <key>") bzw. env PIXELLAB_API_KEY. Key NIE loggen.
import * as fs from 'fs'
import * as https from 'https'
import * as path from 'path'

/** Generierungs-Spec für pixflux (vom Producer-Agent erzeugt, vom Main ausgeführt). */
export interface PixfluxSpec {
  description: string
  width: number
  height: number
  no_background: boolean
}

/** Größe auf den erlaubten pixflux-Bereich begrenzen (16–400). */
export function clampSize(n: number): number {
  if (!Number.isFinite(n)) return 64
  return Math.max(16, Math.min(400, Math.round(n)))
}

/**
 * Liest den PixelLab-Bearer-Key: zuerst `PIXELLAB_API_KEY`, sonst aus `<projectRoot>/.mcp.json`
 * (`mcpServers.pixellab.headers.Authorization`, „Bearer "-Präfix entfernt). Kein Key → null.
 */
export function readPixelLabKey(projectRoot: string): string | null {
  const env = process.env.PIXELLAB_API_KEY
  if (env && env.trim()) return env.trim()
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(projectRoot, '.mcp.json'), 'utf8'))
    const auth = cfg?.mcpServers?.pixellab?.headers?.Authorization
    if (typeof auth === 'string' && auth.trim()) return auth.replace(/^Bearer\s+/i, '').trim()
  } catch {
    // .mcp.json fehlt / nicht parsebar
  }
  return null
}

/**
 * POST /v1/generate-image-pixflux → PNG-Buffer. Synchroner Endpunkt (Antwort enthält `image.base64`
 * als `data:image/png;base64,…` → Präfix abschneiden, dekodieren). Wirft bei HTTP-/Parse-Fehler.
 */
export function generatePixflux(key: string, spec: PixfluxSpec): Promise<Buffer> {
  const body = JSON.stringify({
    description: spec.description,
    image_size: { width: clampSize(spec.width), height: clampSize(spec.height) },
    no_background: spec.no_background
  })
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.pixellab.ai',
        path: '/v1/generate-image-pixflux',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Authorization: `Bearer ${key}`
        }
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`PixelLab HTTP ${res.statusCode}: ${text.slice(0, 300)}`))
            return
          }
          try {
            const json = JSON.parse(text)
            const b64: unknown = json?.image?.base64
            if (typeof b64 !== 'string') {
              reject(new Error('PixelLab: keine image.base64 in der Antwort'))
              return
            }
            const comma = b64.indexOf(',')
            resolve(Buffer.from(comma >= 0 ? b64.slice(comma + 1) : b64, 'base64'))
          } catch (e) {
            reject(new Error('PixelLab: Antwort nicht parsebar — ' + (e instanceof Error ? e.message : String(e))))
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(120000, () => req.destroy(new Error('PixelLab: Timeout (120s)')))
    req.write(body)
    req.end()
  })
}

/**
 * 7.30b: GET /v1/balance → Guthaben in USD. Antwort-Form `{"type":"usd","usd":<number>}` (verifiziert).
 * Wirft bei HTTP≥400 / fehlendem `usd` / Timeout (der Aufrufer fängt das → UI zeigt „unbekannt", kein Crash).
 */
export function getBalance(key: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.pixellab.ai',
        path: '/v1/balance',
        method: 'GET',
        headers: { Authorization: `Bearer ${key}` }
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`PixelLab HTTP ${res.statusCode} (/v1/balance): ${text.slice(0, 200)}`))
            return
          }
          try {
            const usd: unknown = (JSON.parse(text) as Record<string, unknown>)?.usd
            if (typeof usd !== 'number' || !Number.isFinite(usd)) {
              reject(new Error('PixelLab: kein gültiges `usd` in /v1/balance'))
              return
            }
            resolve(usd)
          } catch (e) {
            reject(new Error('PixelLab: /v1/balance nicht parsebar — ' + (e instanceof Error ? e.message : String(e))))
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(20000, () => req.destroy(new Error('PixelLab: Timeout (/v1/balance)')))
    req.end()
  })
}

// ── Allgemeiner POST + Bild-Helfer (für rotate/animate; Figur-Ausproduktion) ──

/** POST <endpoint> mit JSON-Body → geparste JSON-Antwort. Wirft bei HTTP≥400 (Body im Fehler). */
export function pixellabPost(key: string, endpoint: string, body: unknown): Promise<Record<string, unknown>> {
  const payload = JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.pixellab.ai',
        path: endpoint,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          Authorization: `Bearer ${key}`
        }
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`PixelLab HTTP ${res.statusCode} (${endpoint}): ${text.slice(0, 400)}`))
            return
          }
          try {
            resolve(JSON.parse(text) as Record<string, unknown>)
          } catch (e) {
            reject(new Error('PixelLab: Antwort nicht parsebar — ' + (e instanceof Error ? e.message : String(e))))
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(180000, () => req.destroy(new Error('PixelLab: Timeout (180s)')))
    req.write(payload)
    req.end()
  })
}

/** base64 (mit/ohne `data:`-Prefix) → PNG-Buffer. */
export function b64ToBuffer(b64: string): Buffer {
  const comma = b64.indexOf(',')
  return Buffer.from(comma >= 0 ? b64.slice(comma + 1) : b64, 'base64')
}

/**
 * 7.30c-Sicherheit: Ist `p` ein erzeugtes Sprite (PNG unter einem `pixellab-out/`-Ordner)? Defense-in-Depth gegen
 * Renderer-gelieferte Pfade — KEIN Substring-Test (`foo-pixellab-out` o. Ä.), sondern: `path.resolve` (normalisiert
 * `..` weg → kein Traversal) + **exaktes Pfad-Segment** `pixellab-out` + Endung `.png`. Multi-Projekt-tauglich
 * (Sprites liegen je nach cwd unter verschiedenen Repos). Rein/testbar. Lesson [[vault-viewer-electron-sicherheit]].
 */
export function isPixellabSpritePath(p: unknown): p is string {
  if (typeof p !== 'string' || p.trim() === '') return false
  const rp = path.resolve(p)
  if (!rp.toLowerCase().endsWith('.png')) return false
  return rp.split(/[\\/]/).includes('pixellab-out')
}

/** PNG-Datei → `data:image/png;base64,…` (z. B. für Vorschau). */
export function pngToDataUrl(filePath: string): string {
  return 'data:image/png;base64,' + fs.readFileSync(filePath).toString('base64')
}

/** PNG-Datei → ROHES base64 (ohne `data:`-Prefix) — so will PixelLab das `base64`-Feld. */
export function pngToBase64Raw(filePath: string): string {
  return fs.readFileSync(filePath).toString('base64')
}

/** Entfernt einen evtl. `data:…;base64,`-Prefix → rohes base64 (PixelLab-Input). */
function stripDataUrl(s: string): string {
  const comma = s.indexOf(',')
  return comma >= 0 && s.slice(0, comma).includes('base64') ? s.slice(comma + 1) : s
}

/** PNG-Maße aus dem IHDR lesen (Bytes 16–23, big-endian). Kein PNG → null. */
export function pngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** Erstes Bild-Feld einer Antwort (`image.base64`) → Buffer. */
function imageFieldToBuffer(field: unknown): Buffer {
  const o = field as { base64?: unknown } | undefined
  if (o && typeof o.base64 === 'string') return b64ToBuffer(o.base64)
  if (typeof field === 'string') return b64ToBuffer(field)
  throw new Error('PixelLab: unerwartetes Bildfeld in der Antwort')
}

const DIRECTIONS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** Gültige PixelLab-Richtung oder Fallback. */
export function normDirection(d: string, fallback = 'south'): string {
  const k = d.trim().toLowerCase().replace(/\s+/g, '-')
  return DIRECTIONS.includes(k) ? k : fallback
}

export interface RotateOpts {
  imageDataUrl: string
  fromDirection: string
  toDirection: string
  width: number
  height: number
}
/** POST /v1/rotate — Figur in eine andere Blickrichtung drehen (Konsistenz via from_image). */
export async function rotate(key: string, o: RotateOpts): Promise<Buffer> {
  const json = await pixellabPost(key, '/v1/rotate', {
    image_size: { width: clampSize(o.width), height: clampSize(o.height) },
    from_image: { type: 'base64', base64: stripDataUrl(o.imageDataUrl) },
    from_view: 'side',
    to_view: 'side',
    from_direction: normDirection(o.fromDirection),
    to_direction: normDirection(o.toDirection)
  })
  return imageFieldToBuffer(json.image)
}

export interface AnimateOpts {
  imageDataUrl: string
  description: string
  action: string
  nFrames: number
  direction: string
  width: number
  height: number
}
/** POST /v1/animate-with-text — Figur animieren (4 Frames/Job; Konsistenz via reference_image). */
export async function animateWithText(key: string, o: AnimateOpts): Promise<Buffer[]> {
  const json = await pixellabPost(key, '/v1/animate-with-text', {
    image_size: { width: clampSize(o.width), height: clampSize(o.height) },
    description: o.description,
    action: o.action,
    reference_image: { type: 'base64', base64: stripDataUrl(o.imageDataUrl) },
    n_frames: Math.max(1, Math.min(8, Math.round(o.nFrames || 4))),
    direction: normDirection(o.direction)
  })
  const arr = Array.isArray(json.images) ? json.images : []
  return arr.map((f) => imageFieldToBuffer(f))
}
