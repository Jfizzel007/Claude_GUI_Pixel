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
