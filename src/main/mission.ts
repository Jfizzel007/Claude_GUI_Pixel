// Sprint B — Mission-Ledger: persistentes, repo-skopiertes Gedächtnis dessen, was die Autonomie
// über mehrere Sessions hinweg bereits VERIFIZIERT erledigt hat. Heute startet jeder Auto-Lauf bei
// null (`doneTitles=[]`) → Cross-Session-Amnesie. Das Ledger speist `priorDone` in den agentischen
// Loop (der in-Loop-Decider sieht so frühere Erfolge) und hält einen Abschluss-Marker, sobald die
// Autonomie „nichts Offenes/Sicheres mehr" meldet.
// Elektron-frei (wie selfsteer.ts): reine Transitions sind vitest-testbar, fs ist gekapselt.
// Haltung wie das Gehirn: das Ledger ist ein HINWEIS (was schon lief), keine Wahrheit — es vergibt
// nie Rechte und ersetzt keinen Guard (isSafeAutoGoal/PROTECTED_PATHS/Gate/Reviewer bleiben unberührt).
import * as fs from 'fs'
import * as path from 'path'

export interface MissionLedger {
  /** Absoluter Repo-Pfad — der Schlüssel im Ledger (mehrere Projekte teilen eine Datei). */
  repo: string
  /** Kumuliert VERIFIZIERTE Schritt-Titel (chronologisch, älteste zuerst), gekappt. */
  done: string[]
  /** Zeitstempel der letzten „nichts Offenes mehr"-Meldung (Abschluss-Marker); null = offen. */
  completedAt: number | null
  /** Letzte Änderung am Ledger (ms). */
  updatedAt: number | null
  /**
   * Self-Edit-Affordance-Telemetrie: wie oft eine angewandte Selbst-Änderung einen App-Neustart
   * erforderte (Hauptprozess/Build betroffen). REINE Beobachtung — speist NICHT `priorDoneFor` und
   * landet NIE in `done`, sonst läse der Decider „Neustart nötig" als erledigten Schritt (Vergiftung).
   */
  restartNeeded?: number
}

// Karte bleibt schlank — sie speist nur den Decider-Prompt; mehr als ein paar hundert Titel sind
// weder nötig noch hilfreich (Kontext-Hygiene).
const DONE_CAP = 200

/** Frisches, leeres Ledger für ein Repo. */
export function emptyLedger(repo: string): MissionLedger {
  return { repo, done: [], completedAt: null, updatedAt: null }
}

/** Defensiv normalisieren (kaputt/teilweise → sichere Defaults). Rein/testbar. */
export function normalizeLedger(raw: unknown, repo: string): MissionLedger {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const done = Array.isArray(o.done)
    ? o.done
        .filter((x): x is string => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => s !== '')
        .slice(-DONE_CAP)
    : []
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const led: MissionLedger = { repo, done, completedAt: num(o.completedAt), updatedAt: num(o.updatedAt) }
  const rn = num(o.restartNeeded)
  if (rn !== null && rn > 0) led.restartNeeded = rn
  return led
}

/**
 * Neue verifizierte Titel anhängen (dedupe gegen den Bestand, gekappt). `now` injiziert (rein/testbar).
 * Neues Erledigtes hebt einen früheren Abschluss-Marker auf — es gab also doch noch etwas zu tun.
 * Nichts Frisches → unverändertes Ledger (kein leeres Schreiben).
 */
export function recordDone(ledger: MissionLedger, titles: string[], now: number): MissionLedger {
  const seen = new Set(ledger.done.map((t) => t.toLowerCase()))
  const fresh: string[] = []
  for (const t of titles) {
    if (typeof t !== 'string') continue
    const trimmed = t.trim()
    const key = trimmed.toLowerCase()
    if (trimmed === '' || seen.has(key)) continue
    seen.add(key)
    fresh.push(trimmed)
  }
  if (fresh.length === 0) return ledger
  return { ...ledger, done: [...ledger.done, ...fresh].slice(-DONE_CAP), completedAt: null, updatedAt: now }
}

/** Abschluss markieren: die Autonomie fand nichts Offenes/Sicheres mehr. `now` injiziert. Rein/testbar. */
export function markCompleted(ledger: MissionLedger, now: number): MissionLedger {
  return { ...ledger, completedAt: now, updatedAt: now }
}

/**
 * Self-Edit-Affordance: einen „Neustart nötig"-Apply zählen (+1). Rührt `done`/`completedAt` NICHT an —
 * reine Telemetrie, für den Decider unsichtbar. `now` injiziert. Rein/testbar.
 */
export function recordRestartNeeded(ledger: MissionLedger, now: number): MissionLedger {
  return { ...ledger, restartNeeded: (ledger.restartNeeded ?? 0) + 1, updatedAt: now }
}

/** Titel zum Speisen von `priorDone` (chronologisch, auf die jüngsten `max` begrenzt → Prompt bleibt knapp). */
export function priorDoneFor(ledger: MissionLedger, max = 40): string[] {
  return ledger.done.slice(-max)
}

// ── fs-Schicht (gekapselt; Fehler sind nie kritisch — wie selfsteer.appendHistory) ──

/** Repo→Ledger-Karte lesen (eine Datei für alle Projekte). Fehlt/kaputt → {}. */
function readMap(file: string): Record<string, unknown> {
  try {
    const obj = JSON.parse(fs.readFileSync(file, 'utf8'))
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? (obj as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Ledger eines Repos lesen (immer normalisiert). */
export function readLedger(file: string, repo: string): MissionLedger {
  return normalizeLedger(readMap(file)[repo], repo)
}

/** Ledger eines Repos in die Karte mergen + schreiben. Best-effort (Fehler ohne Wirkung). */
export function writeLedger(file: string, ledger: MissionLedger): void {
  try {
    const map = readMap(file)
    map[ledger.repo] = ledger
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(map, null, 2), 'utf8')
  } catch {
    // nicht-kritisch
  }
}
