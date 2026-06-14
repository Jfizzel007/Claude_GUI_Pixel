// Training-Daten aus ~/.claude/training/ lesen (Schritt 6.3).
// Kein Electron-Import — nur fs/path. Alle Funktionen sind rein/testbar.
import * as fs from 'fs'
import * as path from 'path'
import type { TrainingSpecialist } from '../shared/agent'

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
