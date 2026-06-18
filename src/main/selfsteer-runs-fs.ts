// 7.27c: electron-freier Reader der Headless-Audit-Summaries (`.selfsteer-runs/<stamp>-<id>.json`), die
// selfsteer-cli.ts pro Lauf schreibt. Liest, parst defensiv (kaputte Dateien überspringen) und sortiert
// neueste zuerst — analog zu brain-fs.ts. Die GUI (ipc.ts) reicht das an den Self-Steering-Tab („Nachtläufe").
import * as fs from 'fs'
import { join } from 'path'
import { normalizeRunSummary, type RunSummary } from '../shared/selfsteer-runs'

export const RUNS_DIR = '.selfsteer-runs'

/**
 * Alle Lauf-Summaries unter `<appRoot>/.selfsteer-runs/*.json` (NICHT die `*.events.jsonl`), neueste zuerst.
 * Best-effort: fehlender Ordner / kaputte oder unvollständige JSONs werden still übersprungen (kein Crash).
 * `limit` kappt die Anzahl (Default 50 — der Tab zeigt die jüngsten Läufe).
 */
export function readSelfsteerRuns(appRoot: string | null, limit = 50): RunSummary[] {
  if (!appRoot) return []
  const dir = join(appRoot, RUNS_DIR)
  let names: string[]
  try {
    names = fs.readdirSync(dir)
  } catch {
    return [] // kein Audit-Ordner → noch keine Läufe
  }
  const out: RunSummary[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue // .events.jsonl auslassen
    try {
      const summary = normalizeRunSummary(JSON.parse(fs.readFileSync(join(dir, name), 'utf8')))
      if (summary) out.push(summary)
    } catch {
      // unlesbare/kaputte Datei → überspringen
    }
  }
  // Neueste zuerst: nach ISO-`when` absteigend (Dateinamen sind ebenfalls zeitstempel-präfixiert).
  out.sort((a, b) => (a.when < b.when ? 1 : a.when > b.when ? -1 : 0))
  return out.slice(0, Math.max(0, limit))
}
