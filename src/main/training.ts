// Training-Daten aus ~/.claude/training/ lesen (Schritt 6.3/6.4).
// Kein Electron-Import — nur fs/path. Alle Funktionen sind rein/testbar.
import * as fs from 'fs'
import * as path from 'path'
import type { TrainingProgress, TrainingRequest, TrainingSpecialist } from '../shared/agent'
import type { PixfluxSpec } from './pixellab' // nur Typ — zieht kein https ins Testumfeld

/**
 * Parst den Inhalt einer progress.json-Datei.
 * Niemals werfen — bei Fehler oder ungültigem Inhalt null zurückgeben.
 */
export function parseProgress(json: string): TrainingProgress | null {
  try {
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    if (typeof obj['running'] !== 'boolean') {
      return null
    }
    const num = (key: string): number => {
      const v = obj[key]
      return typeof v === 'number' && Number.isFinite(v) ? v : 0
    }
    return {
      running: obj['running'],
      current: num('current'),
      total: num('total'),
      label: typeof obj['label'] === 'string' ? obj['label'] : '',
      startedAtMs: num('startedAtMs'),
      avgRunMs: num('avgRunMs')
    }
  } catch {
    return null
  }
}

/**
 * Liest progress.json aus einem Spezialisten-Verzeichnis.
 * Datei fehlt oder Fehler → null.
 */
export function readProgress(specialistDir: string): TrainingProgress | null {
  try {
    const progressPath = path.join(specialistDir, 'progress.json')
    const json = fs.readFileSync(progressPath, 'utf8')
    return parseProgress(json)
  } catch {
    return null
  }
}

/**
 * Parst den Inhalt einer stats.json-Datei.
 * Niemals werfen — bei Fehler/fehlendem Feld Defaults zurückgeben.
 */
export function parseStats(json: string): { domain: string; scores: number[] } {
  try {
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null) {
      return { domain: '', scores: [] }
    }
    const obj = parsed as Record<string, unknown>
    const domain = typeof obj['domain'] === 'string' ? obj['domain'] : ''
    const runs = Array.isArray(obj['runs']) ? obj['runs'] : []
    const scores = (runs as unknown[])
      .filter(
        (r): r is Record<string, unknown> =>
          typeof r === 'object' && r !== null && typeof (r as Record<string, unknown>)['score'] === 'number'
      )
      .map((r) => (r['score'] as number))
    return { domain, scores }
  } catch {
    return { domain: '', scores: [] }
  }
}

/**
 * Parst den Inhalt einer request.json-Datei.
 * Niemals werfen — bei Fehler oder ungültigem Inhalt null zurückgeben.
 * Defensiv: reference/judge/status als Strings, runs 1..20 (sonst 5),
 * inspiration als String-Array, requestedAtMs als Zahl.
 */
export function parseRequest(json: string): TrainingRequest | null {
  try {
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    const reference = typeof obj['reference'] === 'string' ? obj['reference'] : ''
    const runsRaw = typeof obj['runs'] === 'number' && Number.isFinite(obj['runs']) ? obj['runs'] : 5
    const runs = runsRaw >= 1 && runsRaw <= 20 ? runsRaw : 5
    const judge = typeof obj['judge'] === 'string' ? obj['judge'] : ''
    const inspirationRaw = Array.isArray(obj['inspiration']) ? obj['inspiration'] : []
    const inspiration = (inspirationRaw as unknown[]).filter((x): x is string => typeof x === 'string')
    const requestedAtMs =
      typeof obj['requestedAtMs'] === 'number' && Number.isFinite(obj['requestedAtMs'])
        ? obj['requestedAtMs']
        : 0
    const status = typeof obj['status'] === 'string' ? obj['status'] : 'queued'
    const dim = (key: string): number | undefined => {
      const v = obj[key]
      return typeof v === 'number' && Number.isFinite(v) && v >= 16 && v <= 400 ? Math.round(v) : undefined
    }
    const width = dim('width')
    const height = dim('height')
    const notes = typeof obj['notes'] === 'string' ? obj['notes'] : undefined
    return { reference, runs, judge, inspiration, requestedAtMs, status, width, height, notes }
  } catch {
    return null
  }
}

/**
 * Liest request.json aus einem Spezialisten-Verzeichnis.
 * Datei fehlt oder Fehler → null.
 */
export function readRequest(specialistDir: string): TrainingRequest | null {
  try {
    const reqPath = path.join(specialistDir, 'request.json')
    const json = fs.readFileSync(reqPath, 'utf8')
    return parseRequest(json)
  } catch {
    return null
  }
}

/**
 * Schreibt einen Trainings-Auftrag als request.json in ein Spezialisten-Verzeichnis.
 * Legt das Verzeichnis an, falls es noch nicht existiert.
 */
export function writeRequest(specialistDir: string, req: TrainingRequest): void {
  fs.mkdirSync(specialistDir, { recursive: true })
  const reqPath = path.join(specialistDir, 'request.json')
  fs.writeFileSync(reqPath, JSON.stringify(req, null, 2), 'utf8')
}

// ---- Backend-Runner-Helfer (6.x) -------------------------------------------------

/**
 * Producer-Ausgabe → pixflux-Spec. Bevorzugt JSON (```-Fence oder erstes `{…}`); Fallback:
 * ganzer Text als `description`. Niemals werfen.
 */
export function parseSpec(text: string): PixfluxSpec {
  const def: PixfluxSpec = {
    description: text.trim().slice(0, 600) || 'pixel art sprite',
    width: 64,
    height: 64,
    no_background: true
  }
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  let jsonStr: string | null = fence ? fence[1] : null
  if (!jsonStr) {
    const a = text.indexOf('{')
    const b = text.lastIndexOf('}')
    if (a >= 0 && b > a) jsonStr = text.slice(a, b + 1)
  }
  if (!jsonStr) return def
  try {
    const o = JSON.parse(jsonStr) as Record<string, unknown>
    const size = (o.image_size ?? o.size ?? {}) as Record<string, unknown>
    const numOr = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
    const description =
      typeof o.description === 'string' && o.description.trim() ? o.description.trim() : def.description
    return {
      description,
      width: numOr(o.width ?? size.width, 64),
      height: numOr(o.height ?? size.height, 64),
      no_background: typeof o.no_background === 'boolean' ? o.no_background : true
    }
  } catch {
    return def
  }
}

/** Judge-Ausgabe → das LETZTE `SCORE: <0-100>` (autoregressiv: Urteil zuletzt). Keiner/ungültig → null. */
export function parseScore(text: string): number | null {
  const ms = [...text.matchAll(/SCORE:\s*(\d{1,3})/gi)]
  if (ms.length === 0) return null
  const n = parseInt(ms[ms.length - 1][1], 10)
  return n >= 0 && n <= 100 ? n : null
}

/** Lauf an stats.json anhängen (legt `{domain,runs:[]}` an, falls fehlt/kaputt). */
export function appendRun(
  specialistDir: string,
  domain: string,
  run: { task: string; score: number; ts: string; note: string }
): void {
  let data: { domain: string; runs: unknown[] } = { domain, runs: [] }
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(specialistDir, 'stats.json'), 'utf8'))
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.runs)) {
      data = {
        domain: typeof parsed.domain === 'string' && parsed.domain ? parsed.domain : domain,
        runs: parsed.runs
      }
    }
  } catch {
    // neu anlegen
  }
  data.runs.push(run)
  fs.mkdirSync(specialistDir, { recursive: true })
  fs.writeFileSync(path.join(specialistDir, 'stats.json'), JSON.stringify(data, null, 2), 'utf8')
}

/** progress.json schreiben (Live-Tracker im GUI-Tab). */
export function writeProgress(specialistDir: string, p: TrainingProgress): void {
  fs.mkdirSync(specialistDir, { recursive: true })
  fs.writeFileSync(path.join(specialistDir, 'progress.json'), JSON.stringify(p, null, 2), 'utf8')
}

/** Eine Heuristik an brain.md anhängen (Gehirn knapp halten — eine Lektion pro Lauf). */
export function appendBrain(specialistDir: string, text: string): void {
  try {
    fs.appendFileSync(path.join(specialistDir, 'brain.md'), text, 'utf8')
  } catch {
    // nicht-kritisch
  }
}

/** request.json-Status setzen (z. B. 'done'); übrige Felder bleiben. */
export function setRequestStatus(specialistDir: string, status: string): void {
  const req = readRequest(specialistDir)
  if (req) writeRequest(specialistDir, { ...req, status })
}

/**
 * Liest alle Spezialisten-Unterordner aus `trainingDir`.
 * Fehlende Wurzel / Lesefehler → [] (kein Crash).
 * Sortiert nach Name (alphabetisch).
 */
export function listTrainingSpecialists(trainingDir: string): TrainingSpecialist[] {
  try {
    if (!fs.existsSync(trainingDir)) return []
    const entries = fs.readdirSync(trainingDir, { withFileTypes: true })
    const specialists: TrainingSpecialist[] = []

    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const name = entry.name
      const dirPath = path.join(trainingDir, name)

      // stats.json lesen
      let domain = ''
      let scores: number[] = []
      try {
        const statsPath = path.join(dirPath, 'stats.json')
        const statsJson = fs.readFileSync(statsPath, 'utf8')
        const parsed = parseStats(statsJson)
        domain = parsed.domain
        scores = parsed.scores
      } catch {
        // stats.json fehlt oder nicht lesbar — Defaults bleiben.
      }

      // brain.md lesen
      let brain = ''
      try {
        const brainPath = path.join(dirPath, 'brain.md')
        brain = fs.readFileSync(brainPath, 'utf8')
      } catch {
        // brain.md fehlt — leerer String.
      }

      specialists.push({ name, domain, scores, brain })
    }

    specialists.sort((a, b) => a.name.localeCompare(b.name))
    return specialists
  } catch {
    return []
  }
}
