// 7.27c: electron-freier Reader der Headless-Audit-Summaries (`.selfsteer-runs/<stamp>-<id>.json`), die
// selfsteer-cli.ts pro Lauf schreibt. Liest, parst defensiv (kaputte Dateien überspringen) und sortiert
// neueste zuerst — analog zu brain-fs.ts. Die GUI (ipc.ts) reicht das an den Self-Steering-Tab („Nachtläufe").
import * as fs from 'fs'
import { join } from 'path'
import { normalizeRunSummary, type RunSummary } from '../shared/selfsteer-runs'

export const RUNS_DIR = '.selfsteer-runs'

/** G5.4: ein offener Audit-Schreiber für EINEN Auto-/Scheduler-Lauf (Events-Stream + Abschluss-Summary). */
export interface AutoRunAudit {
  eventsFile: string // Basename der Events-JSONL (= `eventsFile` in der Summary → Recap-Link)
  appendEvent: (e: unknown) => void // ein Event an die JSONL anhängen (best-effort)
  finalize: (summary: Record<string, unknown>) => void // Abschluss-Summary schreiben (best-effort)
}

/**
 * G5.4: einen In-Process-Auto-/Scheduler-Lauf in `<appRoot>/.selfsteer-runs/` protokollieren — analog zur
 * Headless-CLI, damit diese Läufe in der Nachtläufe-Sektion (+ Recap) erscheinen. STRIKT best-effort: jeder
 * FS-Fehler wird verschluckt (ein kaputter Audit darf den autonomen Lauf NIE abbrechen). `appRoot=null` →
 * No-op-Schreiber. Der Ordner ist gitignored → verschmutzt den clean-Guard nicht.
 */
export function openAutoRunAudit(appRoot: string | null, stamp: string, id: string): AutoRunAudit {
  const dir = appRoot ? join(appRoot, RUNS_DIR) : null
  const eventsFile = `${stamp}-${id}.events.jsonl`
  const eventsPath = dir ? join(dir, eventsFile) : null
  const summaryPath = dir ? join(dir, `${stamp}-${id}.json`) : null
  if (dir) {
    try {
      fs.mkdirSync(dir, { recursive: true })
    } catch {
      // best-effort
    }
  }
  return {
    eventsFile,
    appendEvent: (e) => {
      if (!eventsPath) return
      try {
        fs.appendFileSync(eventsPath, JSON.stringify(e) + '\n')
      } catch {
        // best-effort
      }
    },
    finalize: (summary) => {
      if (!summaryPath) return
      try {
        fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2))
      } catch {
        // best-effort
      }
    }
  }
}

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
