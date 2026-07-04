// G5.1 Self-Steering: die App ändert ihren EIGENEN Code in einem isolierten Git-Worktree.
// Ablauf: prepareWorktree → (Agent editiert via runQuery, cwd=Worktree) → commitWorktree → runGate
// → getDiff → User-Freigabe → applyChange (merge→main+push) ODER discard. main bleibt bis zur Freigabe unberührt.
// Reine Helfer (slugify/branchName) sind vitest-testbar; git/spawn-Wrapper kapseln die Seiteneffekte.
// KEIN electron-Import (ipc.ts reicht den Repo-Pfad rein).
import { spawn, spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { linkDir, unlinkDir } from './platform'
import type { LoopResult, RestartImpact, ScheduleConfig, SelfSteerHistoryEntry, SelfSteerStepRecord } from '../shared/agent'
import type { ProjectProfile } from './project-profile'

/** Branch-/Ordner-Slug aus einer Aufgabenbeschreibung (Umlaute → ascii, Rest → kebab). */
export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'task'
  )
}

/** Eindeutiger Branch-Name für einen Self-Steering-Lauf. */
export function branchName(task: string, id: string): string {
  return `self-steer/${slugify(task)}-${id}`
}

/**
 * G5.2: Verdict aus dem Reviewer-Text lesen — das LETZTE `VERDICT: PASS|FAIL` zählt (autoregressiv:
 * Begründungen zuerst, Zahl/Urteil zuletzt). Kein Treffer → 'unknown'. Rein/testbar.
 */
export function parseVerdict(text: string): 'pass' | 'fail' | 'unknown' {
  const matches = [...text.matchAll(/VERDICT:\s*(PASS|FAIL)/gi)]
  if (matches.length === 0) return 'unknown'
  return matches[matches.length - 1][1].toUpperCase() === 'PASS' ? 'pass' : 'fail'
}

/** G5.2: Self-Steering-Verlauf lesen (JSON-Array). Fehler/fehlt → []. */
export function readHistory(file: string): SelfSteerHistoryEntry[] {
  try {
    const arr = JSON.parse(fs.readFileSync(file, 'utf8'))
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

/** G5.2: Eintrag vorne anhängen (neueste zuerst), auf 50 begrenzt. */
export function appendHistory(file: string, entry: SelfSteerHistoryEntry): void {
  const list = [entry, ...readHistory(file)].slice(0, 50)
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8')
  } catch {
    // nicht-kritisch
  }
}

/**
 * G5.3: sicherheitskritische Dateien, die NIE automatisch angewandt werden (Self-Steering-/Build-/
 * Secret-Dateien). Berührt der Diff eine davon, erzwingt der Auto-Modus eine manuelle Freigabe —
 * damit die Autonomie ihre eigenen Leitplanken nicht autonom verändert. Manuelles Anwenden bleibt erlaubt.
 */
export const PROTECTED_PATHS: readonly string[] = [
  'src/main/selfsteer.ts',
  'src/main/selfsteer-agentic.ts', // 7.25b: der autonome Loop selbst
  'src/main/selfsteer-cli.ts', // 7.25b: der Headless-Apply-Eingang
  'src/main/brain-fs.ts', // 7.25b: Gehirn-Kontext-Quelle des Reviewers
  'src/main/ipc.ts',
  'src/main/platform.ts',
  'src/main/agent.ts',
  'package.json',
  'package-lock.json',
  '.mcp.json',
  'electron.vite.config.ts'
]

/** Ein einzelner Datei-Pfad ist geschützt (Schutzliste, `.env`-Substring, `tsconfig*.json`). */
function isProtectedPath(p: string): boolean {
  const f = p.trim().replace(/^['"]|['"]$/g, '')
  if (f.includes('.env')) return true
  if (/(^|\/)tsconfig[^/]*\.json$/.test(f)) return true
  return PROTECTED_PATHS.some((x) => f === x || f.endsWith('/' + x))
}

/**
 * G5.3: Berührt der unified Diff (main..branch) eine Schutzdatei? Parst die `diff --git a/… b/…`-Zeilen
 * (eine pro Datei, auch bei Rename/Delete vorhanden) und prüft beide Seiten. Rein/testbar.
 */
export function touchesProtectedPaths(diff: string): boolean {
  for (const line of diff.split('\n')) {
    const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line)
    if (m && (isProtectedPath(m[1]) || isProtectedPath(m[2]))) return true
  }
  return false
}

// Self-Edit-Affordance: Pfade, deren Änderung erst nach App-Neustart wirkt (Hauptprozess/Preload/Build-
// Konfig laufen NICHT im Renderer → kein HMR). Alles unter src/renderer/ reicht ein Ctrl+R/HMR.
// src/shared/ wird in den Hauptprozess-Bundle kompiliert → Änderung braucht Neustart (nicht nur HMR).
// Untertreibung („Ctrl+R reicht", obwohl der Hauptprozess alt bleibt) ist die schlimmere Fehlklassifikation,
// darum auch patches/ (node-pty-Patch → npm install) + .npmrc. Config-Namen am Ende verankert, damit
// `tsconfig-notes/x.md` o. Ä. nicht fälschlich greift.
const RESTART_PATH_RE = /^(src\/main\/|src\/preload\/|src\/shared\/|patches\/|\.githooks\/|package\.json$|package-lock\.json$|\.npmrc$|electron\.vite\.config\.[cm]?[jt]s$|tsconfig[^/]*\.json$)/
const RELOAD_PATH_RE = /^src\/renderer\//

/**
 * Self-Edit-Affordance: Wirkt eine angewandte Änderung erst nach Neustart? Parst dieselben
 * `diff --git a/… b/…`-Zeilen wie `touchesProtectedPaths`. Härtester Treffer gewinnt sofort:
 * irgendein Hauptprozess/Build-Pfad → 'restart'; sonst nur Renderer → 'reload'; sonst (Docs/Vault/
 * Skripte) → 'none'. Rein/testbar, kein git-Aufruf — arbeitet nur auf dem schon vorliegenden Diff.
 */
export function classifyRestartImpact(diff: string): RestartImpact {
  let reload = false
  for (const line of diff.split('\n')) {
    const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line)
    if (!m) continue
    for (const raw of [m[1], m[2]]) {
      const f = raw.trim()
      if (RESTART_PATH_RE.test(f)) return 'restart'
      if (RELOAD_PATH_RE.test(f)) reload = true
    }
  }
  return reload ? 'reload' : 'none'
}

/** Ein Pfad ist eine Secret-Datei (`.env*` oder `.mcp.json`) — diese werden NIE angewandt. */
function isSecretPath(p: string): boolean {
  const f = p.trim().replace(/^['"]|['"]$/g, '')
  return f.includes('.env') || /(^|\/)\.mcp\.json$/.test(f)
}

/**
 * Berührt der Diff eine Secret-Datei? Schmaler als `touchesProtectedPaths` (nur `.env*`/`.mcp.json`):
 * Secrets dürfen weder automatisch noch per manueller Bestätigung angewandt werden. Rein/testbar.
 */
export function touchesSecrets(diff: string): boolean {
  for (const line of diff.split('\n')) {
    const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line)
    if (m && (isSecretPath(m[1]) || isSecretPath(m[2]))) return true
  }
  return false
}

/**
 * G5.4: Planner-Ausgabe → Schrittliste. Nimmt nummerierte (`1.`/`1)`/`1:`) oder aufgezählte (`-`/`*`/`•`)
 * Zeilen, trimmt, verwirft Leeres, kappt auf `max` (Hard-Cap gegen Ausreißer). Rein/testbar.
 */
export function parsePlan(text: string, max = 5): string[] {
  const steps: string[] = []
  for (const raw of text.split('\n')) {
    const m = /^\s*(?:\d+[.):]|[-*•])\s+(.+?)\s*$/.exec(raw)
    if (m && m[1].trim()) steps.push(m[1].trim())
  }
  return steps.slice(0, max)
}

/**
 * G5.5: Decider-Ausgabe → nächster Schritt oder „fertig". `DONE`/`FERTIG`/`ZIEL ERREICHT` (eigene Zeile)
 * → `{done:true}`. Sonst der erste Listen-/Nicht-Leer-Zeilen-Schritt. Kein Schritt erkennbar → `{done:true}`
 * (sicherer Abbruch statt Endlos). Rein/testbar.
 */
export function parseNextStep(text: string): { done: boolean; step?: string } {
  const lines = text.split('\n').map((l) => l.trim())
  for (const l of lines) {
    if (/^(?:[-*•]\s*)?(?:\*\*)?(done|fertig|ziel erreicht)\b/i.test(l)) return { done: true }
  }
  const fromList = parsePlan(text, 1)
  if (fromList.length > 0) return { done: false, step: fromList[0] }
  const firstLine = lines.find((l) => l.length > 0)
  return firstLine ? { done: false, step: firstLine } : { done: true }
}

/** FP.4: reservierter Pfad für Report-/Diagnose-Notizen (Whitelist — ein Report-Schritt darf NUR hierher schreiben). */
export const REPORT_DIR = '.steer-notes'

/**
 * FP.4: Erkennt einen REPORT-/Diagnose-Schritt am `REPORT:`-Präfix (case-insensitiv) und gibt den bereinigten
 * Schritt-Text zurück. Ein Report-Schritt schreibt nur eine Notiz (kein Code) und durchläuft KEIN Code-Gate.
 * Ohne sinnvollen Inhalt nach dem Präfix → kein Report. Rein/testbar.
 */
export function parseReportStep(step: string): { isReport: boolean; step: string } {
  const m = step.match(/^\s*REPORT\s*:\s*(.+)$/i)
  if (m && m[1].trim()) return { isReport: true, step: m[1].trim() }
  return { isReport: false, step: step.trim() }
}

/**
 * FP.4: Whitelist-Prüfung für Report-Schritte — gibt die geänderten Pfade zurück, die NICHT unter `.steer-notes/`
 * liegen (= Verstoß: ein Report-Schritt hat Code/anderes angefasst). Leeres Ergebnis = sauber. Rein/testbar.
 * Normalisiert Backslashes + führendes `./`, damit Windows-/git-Pfade gleich behandelt werden.
 */
export function reportPathViolations(changedPaths: string[]): string[] {
  return changedPaths.filter((p) => {
    const norm = p.replace(/\\/g, '/').replace(/^\.\//, '').trim()
    return norm !== '' && norm !== REPORT_DIR && !norm.startsWith(REPORT_DIR + '/')
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// 7.14: Loop-/Übergangslogik der Self-Steering-Loops als reine, testbare Funktionen.
// Die IPC-Handler treiben weiterhin die Seiteneffekte (runQuery/git/Events) und fragen
// hier nur die Entscheidungen ab — kein Verhaltenswechsel, nur Logik aus ipc.ts gezogen.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * G5.4: Roh-Schritte (aus IPC) zu einer sauberen Schrittliste normalisieren: nur nicht-leere
 * Strings, auf `max` gekappt. Kein Array → []. Rein/testbar.
 */
export function normalizeLoopSteps(raw: unknown, max = 5): string[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
    .slice(0, max)
}

/** Ergebnis der Auswertung eines Loop-Schritts: bestanden oder mit Begründung gescheitert. */
export interface StepOutcome {
  phase: 'passed' | 'failed'
  reason?: string
}

/** Die in einem Schritt gesammelten Phasenergebnisse (jeweils erst gesetzt, wenn die Phase lief). */
export interface StepResults {
  changed: boolean
  gateOk?: boolean
  verdict?: 'pass' | 'fail' | 'unknown'
}

/**
 * G5.4 (sequentieller Loop): Schritt-Übergang. Reihenfolge der Abbruchgründe wie im imperativen Loop:
 * keine Änderung → Gate rot → Reviewer ≠ PASS → sonst bestanden. Rein/testbar.
 */
export function decideFixedStep(stepNo: number, r: StepResults): StepOutcome {
  if (!r.changed) return { phase: 'failed', reason: `Schritt ${stepNo}: Builder hat nichts geändert.` }
  if (!r.gateOk) return { phase: 'failed', reason: `Schritt ${stepNo}: Gate rot.` }
  if (r.verdict !== 'pass')
    return { phase: 'failed', reason: `Schritt ${stepNo}: Reviewer ${(r.verdict ?? 'unknown').toUpperCase()}.` }
  return { phase: 'passed' }
}

/**
 * G5.5 (autonomer Loop): Was nach einem Builder-Versuch tun? `ok` = bestanden, `retry` = Korrektur
 * versuchen (Gate rot / Reviewer ≠ PASS), `stop` = nicht weiter korrigieren (Builder hat nichts geändert).
 * Rein/testbar.
 */
export function classifyAttempt(r: StepResults): 'ok' | 'retry' | 'stop' {
  if (!r.changed) return 'stop'
  if (!r.gateOk) return 'retry'
  if (r.verdict !== 'pass') return 'retry'
  return 'ok'
}

/** G5.5: erledigte Schritt-Titel als nummerierte Liste für den Decider-Prompt; leer → „(noch nichts)". */
export function formatDoneList(titles: string[]): string {
  return titles.length ? titles.map((t, i) => `${i + 1}. ${t}`).join('\n') : '(noch nichts)'
}

/**
 * 7.25b: Zeitbudget eines Headless-Laufs erschöpft? Wird ZWISCHEN den Schritten geprüft (nie mitten in einem
 * Schritt) → der Lauf bleibt im Fenster, ohne einen laufenden Schritt abzuschneiden. `deadline` = absoluter
 * Zeitstempel (ms); undefined = kein Limit. Rein/testbar (Zeit wird injiziert).
 */
export function budgetExhausted(deadline: number | undefined, now: number): boolean {
  return deadline !== undefined && now >= deadline
}

/**
 * Loop-Abschluss: aus den Zählern das `LoopResult` + die Aufräum-Entscheidung ableiten. `completed === 0`
 * → nichts Verifiziertes (`discard: true`, Status 'stopped' mit `emptyReason` als Default). Sonst 'done'
 * bzw. 'stopped' (wenn der Loop unterwegs hielt). Rein/testbar.
 */
export function finalizeLoop(p: {
  completed: number
  stoppedAt?: number
  reason?: string
  emptyReason: string
}): { discard: boolean; result: LoopResult } {
  if (p.completed === 0) {
    return {
      discard: true,
      result: { status: 'stopped', stoppedAt: p.stoppedAt, reason: p.reason ?? p.emptyReason, completed: 0 }
    }
  }
  return {
    discard: false,
    result: { status: p.stoppedAt ? 'stopped' : 'done', stoppedAt: p.stoppedAt, reason: p.reason, completed: p.completed }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// G5: Reine Steuer-/Sicherheits-Funktionen für den autonomen Auto-Lauf (Decider wählt Ziel → Loop → Branch,
// KEIN Auto-Merge). Handler in ipc.ts treiben die Seiteneffekte; diese Funktionen bleiben rein/testbar.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * G5: Darf der Auto-Loop dieses autonom gewählte Ziel ausführen? Lehnt leere Ziele und solche ab, die auf
 * Schutzpfade/Engine/Permissions/Build/Secrets zielen — dreifaches Netz (Decider-Prompt + DIESER Filter +
 * No-Merge/Apply-Guards). Bewusst eng auf eindeutige Gefahrenbegriffe; renderer-/test-/doc-Ziele bleiben erlaubt.
 */
export function isSafeAutoGoal(goal: unknown): boolean {
  if (typeof goal !== 'string') return false
  const g = goal.toLowerCase().trim()
  if (g === '') return false
  const forbidden = [
    'selfsteer', 'self-steer', 'ipc.ts', 'platform.ts', 'agent.ts', 'brain-fs', 'preload',
    'package.json', 'package-lock', '.mcp.json', '.env', 'electron.vite', 'tsconfig',
    'secret', 'api key', 'api-key', 'apikey', 'permission', 'canusetool', 'bypass',
    'leitplanke', 'guard', 'schutzpfad', 'protected', 'auto-merge', 'auto merge',
    'sdk', 'runquery', 'main-prozess', 'main process', 'hauptprozess'
  ]
  return !forbidden.some((t) => g.includes(t))
}

/** Sprint C: Ausgang eines Auto-Ziels menschenlesbar (für den „bereits probiert"-Block). */
const TRIED_OUTCOME_LABEL: Record<string, string> = {
  applied: 'angewandt',
  'awaiting-review': 'wartet auf Review',
  discarded: 'verworfen',
  gatefail: 'Gate rot'
}

/**
 * Sprint C: bereits versuchte/erledigte Auto-Ziele (aus den Lauf-Records) als Block für den Decider —
 * damit er beim ZIEL-Wählen nicht dasselbe erneut vorschlägt. Pro Ziel der Ausgang; dedupe nach Ziel-Text
 * (der ERSTE Eintrag gewinnt → bei neueste-zuerst-Records der jüngste Ausgang), leer/gekappt. Rein/testbar.
 */
export function formatTriedGoals(entries: { goal: string; outcome: string }[], max = 12): string {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const e of entries) {
    const g = (e.goal ?? '').trim()
    if (g === '') continue
    const key = g.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    lines.push(`- ${g} → ${TRIED_OUTCOME_LABEL[e.outcome] ?? e.outcome}`)
    if (lines.length >= max) break
  }
  return lines.join('\n')
}

/**
 * FP.2: Decider-Prompt für die autonome Ziel-Wahl — ADAPTIV. Auf der GUI selbst die bewährte GUI-Checkliste
 * (src/shared, Renderer, Design-Tokens, npm-Gate); auf Fremd-Projekten generische, stack-passende Ziel-Klassen
 * + ein aus dem Projekt-Profil abgeleiteter Gate-Satz, damit der Decider nicht „am Projekt vorbei" sucht und
 * sofort DONE gibt. Das Sicherheitsnetz (isSafeAutoGoal-Nachfilter + PROTECTED_PATHS + Gate + Reviewer) bleibt
 * davon UNBERÜHRT — dieser Prompt erweitert nur die Ziel-FINDUNG, nicht die Apply-Rechte. Rein/testbar.
 */
export function buildDeciderPrompt(opts: {
  isGui: boolean
  profile: ProjectProfile | null
  status: string
  triedGoals?: string // Sprint C: bereits versuchte Ziele (formatTriedGoals) — nicht erneut wählen
}): string {
  const { isGui, profile, status } = opts
  const head =
    'Du bist BERATER (read-only) und wählst das EINE nächste, AUTONOM ausführbare Verbesserungs-Ziel für ' +
    'dieses Projekt. Lies `PLAN.md`/`Verbesserungen.md` (falls vorhanden), `CLAUDE.md`, das Projekt-Gehirn ' +
    '`vault/` und `git status`. Suche KONKRET nach offenen, sicheren Aufgaben — prüfe per Grep/Read, dass sie ' +
    'WIRKLICH noch offen sind (nicht schon erledigt!) — in dieser Reihenfolge:\n'

  const guiChecklist =
    '1) reine/exportierte Funktionen in src/shared oder src/renderer/src/sprite OHNE Unit-Test → Test ergänzen;\n' +
    '2) exportierte Funktionen/Typen in src/shared oder src/renderer OHNE JSDoc → knappe JSDoc ergänzen;\n' +
    '3) hartkodierte Farben (#hex/rgb) oder Inline-style-Farb-/Abstandswerte im Renderer → Design-Tokens;\n' +
    '4) interaktive Elemente ohne aria-label/title im Renderer → ergänzen;\n' +
    '5) uneinheitliche deutsche UI-Texte (Bindestriche/Anführungszeichen) → vereinheitlichen;\n' +
    '6) rohe Leerzustände in Renderer-Views → freundlich/gestylt (Token-Muster).\n'

  const genericChecklist =
    '1) öffentliche/exportierte Funktionen OHNE Test → einen Test im Test-Framework DIESES Projekts ergänzen;\n' +
    '2) öffentliche Funktionen/Typen OHNE Doku-Kommentar (JSDoc/Docstring je Sprache) → knapp ergänzen;\n' +
    '3) klar + lokal umsetzbare `TODO`/`FIXME`-Kommentare → erledigen (nur wenn eindeutig + sicher);\n' +
    '4) kleine, lokale Stil-/Lint-Verstöße → glätten, OHNE Verhalten zu ändern;\n' +
    '5) offensichtliche Doku-Lücken zu vorhandenem Code (README/Kommentare) → ergänzen.\n' +
    'Nutze die Konventionen DIESES Projekts (Sprache/Framework siehe unten), nicht die einer anderen Codebase.\n'

  const gate = isGui
    ? 'Das Ziel MUSS per Gate (`npm run verify` + `npm run test:ui`) verifizierbar sein. '
    : profile && profile.gateHints.length > 0
      ? `Das Ziel MUSS verifizierbar sein — das Projekt prüft vermutlich mit: ${profile.gateHints.join(' / ')} (bzw. dem gesetzten Custom-Gate-Befehl). `
      : 'Das Ziel sollte verifizierbar sein; existiert kein automatischer Gate, sind Reviewer + sichtbarer Effekt das Netz — wähle nur Ziele mit eindeutig prüfbarem Ergebnis. '

  const forbiddenCommon =
    'VERBOTEN (niemals wählen): Secrets/Credentials (`.env*`, Tokens, API-Keys); Paket-Manifeste + Lockfiles ' +
    '(package.json, Cargo.toml, go.mod, pyproject.toml, *.lock); CI-/Build-/Tooling-Config (`.github`, ' +
    'Dockerfile, tsconfig, electron.vite, Makefile); DB-Migrationen/Schema. '
  const forbiddenGui =
    'Zusätzlich tabu: Self-Steering-/Engine-/IPC-/Permission-/SDK-Code (selfsteer*, ipc.ts, platform.ts, ' +
    'agent.ts, brain-fs, preload). '
  const forbidden =
    forbiddenCommon + (isGui ? forbiddenGui : '') + 'Formuliere das Ziel OHNE diese verbotenen Wörter/Pfade. '

  const tail =
    'Wähle das ERSTE, das nachweislich noch offen ist. Wenn nach echter Prüfung nichts Sicheres + Offenes da ' +
    'ist, gib exakt `DONE` aus (nichts erfinden!). Gib NUR EINE Zeile aus: das Ziel als kurze, konkrete ' +
    'Anweisung, oder `DONE`.'

  const stackLine =
    !isGui && profile && (profile.languages.length > 0 || profile.frameworks.length > 0)
      ? `\n\nProjekt-Stack (heuristisch): ${[...profile.languages, ...profile.frameworks].join(', ')}.`
      : ''

  // Sprint C: was die Autonomie schon probiert hat → nicht erneut wählen (außer nachweislich noch offen).
  const triedBlock =
    opts.triedGoals && opts.triedGoals.trim() !== ''
      ? `\n\nBEREITS PROBIERT (NICHT erneut wählen, außer du belegst per Grep/Read, dass es noch offen ist):\n${opts.triedGoals}\n`
      : ''

  return head + (isGui ? guiChecklist : genericChecklist) + gate + forbidden + triedBlock + tail + `\n\nArbeitsbaum: ${status}` + stackLine
}

/**
 * G5: Was tun mit dem Worktree nach einem Auto-Ziel? `completed > 0` → Branch behalten (zum Review),
 * sonst verwerfen. NIE `'merge'` — der Auto-Loop merged strukturell nie (Leitsatz). Rein/testbar.
 */
export function autoLoopDispositionAfterGoal(o: { completed: number }): 'keep-branch' | 'discard' {
  return o.completed > 0 ? 'keep-branch' : 'discard'
}

/**
 * G5: Soll der Auto-Loop nach einem Ziel weiterlaufen? Stop bei: User-Stop · Zeitbudget erschöpft ·
 * maxGoals erreicht · Decider sagte `DONE`. Zeit injiziert. Rein/testbar.
 */
export function autoLoopContinue(
  s: {
    stopped: boolean
    deadline?: number
    goalsDone: number
    maxGoals: number
    lastGoalWasDone: boolean
    missionComplete?: boolean // Sprint C: Autonomie meldete „nichts Offenes/Sicheres mehr" → sauberer Stop
  },
  now: number
): boolean {
  if (s.stopped) return false
  if (budgetExhausted(s.deadline, now)) return false
  if (s.missionComplete) return false
  if (s.goalsDone >= s.maxGoals) return false
  if (s.lastGoalWasDone) return false
  return true
}

const clampInt = (v: unknown, lo: number, hi: number, def: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : def
  return Math.max(lo, Math.min(hi, n))
}

/** G5: Zeitplan-Konfig defensiv normalisieren (Clamping). Kaputt/teilweise → sichere Defaults. Rein/testbar. */
export function normalizeSchedule(raw: unknown): ScheduleConfig {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    enabled: o.enabled === true,
    intervalMinutes: clampInt(o.intervalMinutes, 5, 1440, 60),
    timeBudgetMinutes: clampInt(o.timeBudgetMinutes, 1, 240, 30),
    maxGoals: clampInt(o.maxGoals, 1, 20, 3),
    lastRun: typeof o.lastRun === 'number' && Number.isFinite(o.lastRun) ? o.lastRun : null
  }
}

/** G5: Ist ein geplanter Auto-Lauf fällig? Nur wenn aktiviert und Intervall seit `lastRun` verstrichen. Rein. */
export function isScheduleDue(cfg: ScheduleConfig, now: number): boolean {
  if (!cfg.enabled) return false
  if (cfg.lastRun === null) return true
  return now - cfg.lastRun >= cfg.intervalMinutes * 60_000
}

// ─────────────────────────────────────────────────────────────────────────────
// 7.15: Expliziter Zustandsautomat des Self-Steering-Lebenszyklus. Ersetzt das ad-hoc
// „selfSteer != null"-Muster durch klare Phasen + ABGELEHNTE ungültige Übergänge — so kann
// ein überlappender Start einen wartenden Lauf nicht überschreiben (Worktree-Leak) und ein
// Apply nicht mitten in einen laufenden Schritt grätschen. Rein/testbar; ipc.ts hält den
// aktuellen Zustand und treibt die Seiteneffekte (Worktree/git/Events).
// Hinweis: die manuellen Sub-Schritte Gate/Review sind im Zustand `awaiting` frei + wiederholbar
// (kein lineares gated→reviewed) — sie gehen awaiting→running→awaiting und ändern den Lauf nicht.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Phasen eines Self-Steering-Laufs. `idle` = kein Lauf; `running` = Lauf oder Sub-Schritt (Gate/Review)
 * aktiv; `awaiting` = Worktree liegt vor und wartet auf Freigabe/Verwerfen; `applying` = Merge läuft.
 * Invariante in ipc.ts: `selfSteer != null  ⟺  phase != 'idle'`.
 */
export type SteerPhase = 'idle' | 'running' | 'awaiting' | 'applying'

/** Erlaubte Ereignisse des Self-Steering-Zustandsautomaten (getriggert aus ipc.ts). */
export type SteerEvent =
  | { type: 'begin' } // neuen Lauf starten (nur aus idle)
  | { type: 'subBegin' } // Gate/Review-Sub-Schritt starten (nur aus awaiting)
  | { type: 'settle'; hasPending: boolean } // Lauf/Sub-Schritt fertig: Änderungen (→awaiting) oder nichts/Abbruch (→idle)
  | { type: 'beginApply' } // Freigabe beginnt (nur aus awaiting)
  | { type: 'finishApply'; ok: boolean } // Merge ok (→idle) oder fehlgeschlagen (→awaiting, Lauf bleibt anwendbar)
  | { type: 'reset' } // Verwerfen/Abbruch/Cleanup → idle (immer erlaubt)

/**
 * Reiner Übergang des Zustandsautomaten. Gibt den Folgezustand zurück — oder `null`, wenn der Übergang
 * im aktuellen Zustand UNGÜLTIG ist (z. B. `begin`/`beginApply` außerhalb der erlaubten Phase =
 * überlappender Start/Apply → vom Aufrufer abzulehnen). Rein/testbar.
 */
export function steerTransition(phase: SteerPhase, ev: SteerEvent): SteerPhase | null {
  switch (ev.type) {
    case 'begin':
      return phase === 'idle' ? 'running' : null
    case 'subBegin':
      return phase === 'awaiting' ? 'running' : null
    case 'settle':
      return phase === 'running' ? (ev.hasPending ? 'awaiting' : 'idle') : null
    case 'beginApply':
      return phase === 'awaiting' ? 'applying' : null
    case 'finishApply':
      return phase === 'applying' ? (ev.ok ? 'idle' : 'awaiting') : null
    case 'reset':
      return 'idle'
  }
}

/** G5.5: Netto-Diff eines Schritts über evtl. Korrektur-Commits hinweg (`ref..HEAD`), für den Reviewer. */
export function getDiffSince(dir: string, ref: string): string {
  return git(dir, ['diff', ref, 'HEAD']).out
}

/** FP.4: geänderte Dateien (name-only) seit `ref` im Worktree — für die Report-Whitelist-Prüfung. */
export function changedFilesSince(dir: string, ref: string): string[] {
  return git(dir, ['diff', '--name-only', ref, 'HEAD']).out
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
}

function git(repo: string, args: string[]): { ok: boolean; out: string; err: string } {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' }
}

/**
 * Sauber für einen Worktree-Lauf? Nur uncommittete Änderungen an **getrackten** Dateien blockieren
 * (die wären im Worktree-Lauf verwirrend/verlierbar). **Untracked** Dateien werden bewusst ignoriert
 * (`--untracked-files=no`): Der Worktree branched von HEAD — untracked Dateien sind nie drin, werden vom
 * Merge/Rollback nie angefasst. Sonst würde z. B. der 7.8-Auto-Write-back-Stub (vault/daily/) jeden
 * Folge-Lauf blockieren; ebenso Build-Artefakte in Fremd-Projekten (Block B).
 */
export function isClean(repo: string): boolean {
  const r = git(repo, ['status', '--porcelain', '--untracked-files=no'])
  return r.ok && r.out.trim() === ''
}

/** 7.23: Git-Wurzel (toplevel) eines Ordners — oder null, wenn er in keinem Git-Repo liegt. */
export function repoToplevel(cwd: string): string | null {
  const r = git(cwd, ['rev-parse', '--show-toplevel'])
  if (!r.ok) return null
  const top = r.out.trim()
  return top ? top.split('/').join(path.sep) : null
}

/** 7.23: aktueller Branch eines Repos (z. B. `main`/`master`) — Basis für Diff/Merge. Fallback `main`. */
export function currentBranch(repo: string): string {
  const r = git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])
  const b = r.out.trim()
  return r.ok && b && b !== 'HEAD' ? b : 'main'
}

/**
 * 7.23/7.24: Gate-Schritte aus dem `package.json` des Ziel-Projekts ableiten — `verify` (falls vorhanden),
 * dann `build` (falls vorhanden), dann **`gate:eval`** (falls vorhanden, 7.24: zusätzliche Eval-Suite, z. B.
 * headless-UI-Checks, die NACH dem Build laufen). Kein Skript → []. So funktioniert das Gate auch für
 * Fremd-Projekte (statt hart `npm run verify`/`build`); jedes Projekt kann per `gate:eval` Extra-Checks opt-in. Rein/testbar.
 */
export function deriveGateSteps(pkgJsonText: string): string[][] {
  let scripts: Record<string, unknown> = {}
  try {
    const o = JSON.parse(pkgJsonText)
    if (o && typeof o === 'object' && o.scripts && typeof o.scripts === 'object') scripts = o.scripts
  } catch {
    return []
  }
  const has = (name: string): boolean => typeof scripts[name] === 'string' && (scripts[name] as string).trim() !== ''
  const steps: string[][] = []
  if (has('verify')) steps.push(['run', 'verify'])
  if (has('build')) steps.push(['run', 'build'])
  if (has('gate:eval')) steps.push(['run', 'gate:eval']) // 7.24: läuft NACH build (braucht out/)
  return steps
}

/** Custom-Gate (Fremd-Projekte): welcher Gate-Pfad gilt — npm-Skripte, ein benutzer-Befehl, oder keiner. */
export type GatePlan =
  | { kind: 'npm'; steps: string[][] }
  | { kind: 'custom'; command: string }
  | { kind: 'none' }

/**
 * Custom-Gate: entscheidet, WIE das Gate läuft. npm-`verify`/`build` (falls vorhanden) hat IMMER Vorrang —
 * ein Custom-Befehl greift NUR als Fallback bei Nicht-npm-Projekten (kein Override des eigenen Netzes).
 * Sonst `none`. Rein/testbar.
 */
export function resolveGate(pkgJsonText: string, customGate: string | null): GatePlan {
  const steps = deriveGateSteps(pkgJsonText)
  if (steps.length > 0) return { kind: 'npm', steps }
  const cmd = (customGate ?? '').trim()
  if (cmd !== '') return { kind: 'custom', command: cmd }
  return { kind: 'none' }
}

/** Custom-Gate-Konfig defensiv normalisieren: nur string→nicht-leer-string-Einträge (repoPfad → Befehl). Rein. */
export function normalizeGateConfig(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k !== '' && typeof v === 'string' && v.trim() !== '') out[k] = v
    }
  }
  return out
}

/** Custom-Gate-Befehl für ein Repo nachschlagen; leer/fehlend → null. Rein. */
export function gateForRepo(cfg: Record<string, string>, repo: string): string | null {
  const v = cfg[repo]
  return typeof v === 'string' && v.trim() !== '' ? v : null
}

/** Referenz auf einen isolierten Git-Worktree-Lauf (Verzeichnis + Branch-Name). */
export interface Worktree {
  dir: string
  branch: string
}

/**
 * Legt einen isolierten Worktree (+ Branch aus dem aktuellen HEAD) an und teilt node_modules per
 * Junction/Symlink (damit das Gate dort läuft). Wirft bei Fehler.
 */
// CG.5: Build-/Cache-Verzeichnisse, die in den Worktree geteilt werden, damit das Gate dort ohne Neuaufbau
// läuft: `node_modules` (npm-Deps) + `.godot` (Godots Import-Cache, sonst scheitern headless-Gates an
// `res://.godot/imported/*.ctex`). Erweiterbar für weitere Engines. Junction → Godot-Schreibzugriffe landen
// im echten (Sandbox-)Cache; das ist regenerierbar + gitignored.
export const WORKTREE_SHARED_DIRS = ['node_modules', '.godot'] as const

export function prepareWorktree(repo: string, task: string, id: string): Worktree {
  const branch = branchName(task, id)
  const dir = path.join(os.tmpdir(), 'cgp-selfsteer', `${slugify(task)}-${id}`)
  // Stale-Rest junction-SICHER löschen: erst evtl. geteilte Junctions trennen, sonst würde das rekursive
  // rmSync der Junction folgen und das ECHTE Zielverzeichnis (node_modules/.godot) löschen.
  for (const name of WORKTREE_SHARED_DIRS) unlinkDir(path.join(dir, name))
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(dir), { recursive: true })
  const add = git(repo, ['worktree', 'add', dir, '-b', branch])
  if (!add.ok) throw new Error('git worktree add fehlgeschlagen: ' + (add.err || add.out))
  // Build-/Cache-Dirs teilen — das Gate (verify/build bzw. Custom-Gate) braucht sie, der Worktree hat sie nicht.
  for (const name of WORKTREE_SHARED_DIRS) {
    try {
      const src = path.join(repo, name)
      if (fs.existsSync(src)) linkDir(src, path.join(dir, name))
    } catch {
      // Linken optional — schlägt es fehl, meldet das Gate später den fehlenden Dep-/Cache-Fehler.
    }
  }
  return { dir, branch }
}

/** Committet alle Änderungen im Worktree. false = nichts zu committen (Agent hat nichts geändert). */
export function commitWorktree(dir: string, msg: string): boolean {
  git(dir, ['add', '-A'])
  const r = git(dir, ['commit', '-m', msg])
  return r.ok
}

/** Unified-Diff der Branch-Änderungen gegen die Basis (default `main`). */
export function getDiff(repo: string, branch: string, baseBranch = 'main'): string {
  return git(repo, ['diff', `${baseBranch}..${branch}`]).out
}

/** Sprint E: existiert der lokale Branch noch? (Review-Queue zeigt nur Läufe, deren Branch nicht schon
 *  angewandt/verworfen wurde — applyChange/discard löschen ihn.) */
export function branchExists(repo: string, branch: string): boolean {
  if (!branch) return false
  return git(repo, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).ok
}

/**
 * Review-Bahn: Dateien, die ein Merge des Branches bringen würde (`base...branch` = seit merge-base,
 * name-only). null = git-Fehler → Risiko unbekannt (die harten Apply-Leitplanken prüfen ohnehin erneut).
 */
export function branchChangedFiles(repo: string, base: string, branch: string): string[] | null {
  const r = git(repo, ['diff', '--name-only', `${base}...${branch}`])
  if (!r.ok) return null
  return r.out
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '')
}

/** Pure: enthält die Datei-Liste einen geschützten Pfad? (Namens-Liste statt Diff-Text — Queue-Annotation.) */
export function anyProtectedPath(files: readonly string[]): boolean {
  return files.some((f) => isProtectedPath(f))
}

/**
 * G5.4: Eigen-Diff des LETZTEN Commits im Worktree (`HEAD~1..HEAD`) — die Änderung genau eines
 * Loop-Schritts (für den per-Schritt-Reviewer). `getDiff` bleibt der kumulative End-Diff.
 */
export function getStepDiff(dir: string): string {
  return git(dir, ['diff', 'HEAD~1', 'HEAD']).out
}

/** Aktueller HEAD-Commit (Hash) im Worktree. Für „letzter verifizierter Stand" im Loop. */
export function revParseHead(dir: string): string {
  return git(dir, ['rev-parse', 'HEAD']).out.trim()
}

/**
 * G5.4: Worktree hart auf `ref` zurücksetzen — wirft den Commit eines fehlgeschlagenen/abgebrochenen
 * Schritts UND uncommittete Reste weg, sodass der Branch nur **verifizierte** Schritte enthält.
 */
export function resetHard(dir: string, ref: string): void {
  git(dir, ['reset', '--hard', ref])
}

/**
 * Worktree-Ordner sicher entfernen: ZUERST die geteilten Junctions (node_modules/.godot) trennen (sonst folgt
 * `git worktree remove`/rmSync der Junction und löscht das ECHTE Zielverzeichnis), dann den Worktree
 * deregistrieren + Ordnerrest löschen.
 */
function removeWorktreeDir(repo: string, dir: string): void {
  for (const name of WORKTREE_SHARED_DIRS) unlinkDir(path.join(dir, name))
  git(repo, ['worktree', 'remove', '--force', dir])
  git(repo, ['worktree', 'prune'])
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {
    // Rest bleibt im Temp — unkritisch.
  }
}

/** Ergebnis eines `applyChange`-Aufrufs: Merge- und Push-Status plus Audit-SHAs für Revert. */
export interface ApplyResult {
  merged: boolean
  pushed: boolean
  err: string
  mergeSha?: string // 7.16: Commit des Apply-Merges auf main (für „Rückgängig")
  preMergeSha?: string // 7.16: main-Stand DIREKT vor dem Merge
}

/**
 * Übernimmt den Branch nach `main` (im Live-Repo), pusht (Backup) und räumt Worktree + Branch auf.
 *
 * 7.16 Härtung: (1) Pre-Merge-SHA von `main` festhalten; (2) den Branch ZUERST im isolierten Worktree
 * gegen den aktuellen `main` aktualisieren — so tauchen Konflikte DORT auf, nicht auf `main`; (3) jeden
 * Merge-Fehler sofort mit `git merge --abort` zurücknehmen, damit `main` NIE halb-gemergt zurückbleibt.
 * Erst nach erfolgreichem Merge: push → worktree remove → branch -d. Gibt `mergeSha`/`preMergeSha` zurück.
 */
export function applyChange(
  repo: string,
  branch: string,
  dir: string,
  msg: string,
  baseBranch = 'main'
): ApplyResult {
  const preMergeSha = git(repo, ['rev-parse', 'HEAD']).out.trim()
  // (2) Branch im Worktree gegen den Basis-Branch aktualisieren. Konflikt → Worktree-Merge abbrechen, Basis unberührt.
  const upd = git(dir, ['merge', '--no-edit', baseBranch])
  if (!upd.ok) {
    git(dir, ['merge', '--abort'])
    return {
      merged: false,
      pushed: false,
      err: `Branch nicht gegen ${baseBranch} aktualisierbar (Konflikt): ` + (upd.err || upd.out),
      preMergeSha
    }
  }
  // (3) Merge nach main. Bei Fehler sofort abbrechen → main bleibt makellos auf preMergeSha.
  const m = git(repo, ['merge', '--no-ff', branch, '-m', msg])
  if (!m.ok) {
    git(repo, ['merge', '--abort'])
    return { merged: false, pushed: false, err: m.err || m.out, preMergeSha }
  }
  const mergeSha = git(repo, ['rev-parse', 'HEAD']).out.trim()
  const p = git(repo, ['push'])
  removeWorktreeDir(repo, dir)
  git(repo, ['branch', '-d', branch])
  return { merged: true, pushed: p.ok, err: p.ok ? '' : p.err, mergeSha, preMergeSha }
}

/**
 * Sprint E: Einen bereits VERIFIZIERTEN, behaltenen Branch (Review-Queue) nach `baseBranch` mergen — OHNE
 * vorhandenen Worktree (keep-branch hat den alten freigegeben). Legt dafür einen frischen Temp-Worktree auf
 * dem Branch an (kein `-b` → existierenden Branch auschecken; Merge braucht keine geteilten Dirs/Deps) und
 * reicht ihn an `applyChange` weiter — damit gilt dieselbe gehärtete Logik (pre-merge-SHA, Branch ZUERST im
 * Worktree gegen die Basis aktualisieren, jeder Fehler → `merge --abort`, `main` bleibt makellos). Räumt den
 * Temp-Worktree auch im Fehlerfall auf (applyChange entfernt ihn nur im Erfolgsfall).
 */
export function applyBranch(repo: string, branch: string, msg: string, baseBranch = 'main'): ApplyResult {
  // Verwaiste Worktree-Registrierungen abräumen (z. B. alter CLI-Lauf, dessen Temp-Ordner schon weg ist) —
  // sonst hält git den Branch fälschlich für „in Benutzung" und `worktree add` scheitert.
  git(repo, ['worktree', 'prune'])
  const dir = path.join(os.tmpdir(), 'cgp-selfsteer-apply', `${slugify(branch)}-${revParseHead(repo).slice(0, 8) || 'x'}`)
  for (const name of WORKTREE_SHARED_DIRS) unlinkDir(path.join(dir, name))
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(dir), { recursive: true })
  const add = git(repo, ['worktree', 'add', dir, branch]) // existierenden Branch auschecken (kein -b)
  if (!add.ok) return { merged: false, pushed: false, err: 'worktree add fehlgeschlagen: ' + (add.err || add.out) }
  const res = applyChange(repo, branch, dir, msg, baseBranch)
  if (!res.merged) {
    try {
      removeWorktreeDir(repo, dir)
    } catch {
      // Temp-Rest bleibt liegen — unkritisch; applyChange hat main bereits makellos gehalten.
    }
  }
  return res
}

/**
 * 7.16: Einen Apply-Merge per `git revert -m 1 --no-edit <mergeSha>` zurücknehmen (kein Force-Push —
 * hinterlässt eine Audit-Spur, danach normaler Push). Vorbedingungen (Repo sauber, Merge = Spitze von
 * main) prüft der Aufrufer via `canRevert`. Konflikt → `git revert --abort` (main unberührt).
 */
// ── FP.7: Optionaler PR-Modus (Branch pushen + Draft-PR statt Merge nach main) ──────────────────────
// Pro-Repo opt-in (Default 'merge'). Im PR-Modus bleibt `main` UNBERÜHRT — nur der verifizierte Branch geht
// raus + ein Draft-PR (Mensch reviewt/merged getrennt). Strikt LESS invasiv als der Merge-Pfad.

export type ApplyMode = 'merge' | 'pr'

/** FP.7: Apply-Modus defensiv normalisieren (nur 'pr' ist abweichend; alles andere → 'merge'). Rein. */
export function normalizeApplyMode(raw: unknown): ApplyMode {
  return raw === 'pr' ? 'pr' : 'merge'
}

/** FP.7: Apply-Modus-Konfig (repoPfad → 'pr') defensiv normalisieren — nur echte 'pr'-Einträge behalten. Rein. */
export function normalizeApplyModes(raw: unknown): Record<string, 'pr'> {
  const out: Record<string, 'pr'> = {}
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k !== '' && v === 'pr') out[k] = 'pr'
    }
  }
  return out
}

/** FP.7: Apply-Modus für ein Repo nachschlagen (Default 'merge'). Rein. */
export function applyModeForRepo(cfg: Record<string, 'pr'>, repo: string): ApplyMode {
  return cfg[repo] === 'pr' ? 'pr' : 'merge'
}

/** FP.7: PR-Beschreibung (Markdown) aus dem Lauf bauen — Aufgabe, Reviewer-Verdikt, Schritte, Diff-Stat. Rein. */
export function buildPrBody(o: {
  task: string
  verdict?: 'pass' | 'fail' | 'unknown'
  steps?: number
  perStep?: SelfSteerStepRecord[]
  diffStat?: string
}): string {
  const lines: string[] = [
    '## Self-Steering-Änderung (Draft)',
    '',
    `**Aufgabe:** ${o.task}`,
    `**Reviewer-Verdikt:** ${(o.verdict ?? 'unknown').toUpperCase()} (adversarialer Reviewer, Doer≠Judge)`,
    `**Gate:** verifiziert (grün) vor dem Push.`
  ]
  if (o.perStep && o.perStep.length > 0) {
    lines.push('', '### Schritte', ...o.perStep.map((s) => `- ${s.outcome === 'passed' ? '✓' : '✗'} ${s.title}`))
  } else if (o.steps) {
    lines.push('', `Schritte: ${o.steps}`)
  }
  if (o.diffStat && o.diffStat.trim()) {
    lines.push('', '### Diff (gekürzt)', '```', o.diffStat.trim().slice(0, 4000), '```')
  }
  lines.push('', '_Von der GUI erzeugt (FP.7). Kein Auto-Merge — bitte prüfen + mergen._')
  return lines.join('\n')
}

/** FP.7: `gh pr create`-Argumente (Draft) — als ARGS-Array (kein Shell) → Titel/Body/Branch injection-sicher. Rein. */
export function prCreateArgs(branch: string, baseBranch: string, title: string, body: string): string[] {
  return ['pr', 'create', '--draft', '--base', baseBranch, '--head', branch, '--title', title, '--body', body]
}

/** `gh` aufrufen (cwd=repo, kein Shell). Fehlt `gh` (ENOENT) → {ok:false} statt Crash. */
function gh(repo: string, args: string[]): { ok: boolean; out: string; err: string } {
  const r = spawnSync('gh', args, { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
  if (r.error) return { ok: false, out: '', err: r.error.message || String(r.error) }
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' }
}

/** FP.7: Draft-PR via gh erstellen; gibt die PR-URL zurück (best-effort — gh optional). */
export function createDraftPr(
  repo: string,
  branch: string,
  baseBranch: string,
  title: string,
  body: string
): { ok: boolean; url: string | null; err: string } {
  const r = gh(repo, prCreateArgs(branch, baseBranch, title, body))
  if (!r.ok) return { ok: false, url: null, err: r.err || r.out || 'gh nicht verfügbar' }
  const m = r.out.match(/https?:\/\/\S+/)
  return { ok: true, url: m ? m[0] : null, err: '' }
}

/** Ergebnis von `applyAsPr`: Push-Status + (optional) PR-URL. */
export interface PrApplyResult {
  pushed: boolean
  prUrl: string | null
  err: string // Push-Fehler ODER (bei pushed:true) gh-Hinweis, falls der PR nicht angelegt werden konnte
}

/**
 * FP.7 PR-Modus: den verifizierten Branch pushen (kein Force) + Draft-PR öffnen — `main` bleibt UNBERÜHRT.
 * Push scheitert → nichts aufgeräumt (Branch/Worktree bleiben zum erneuten Versuch/Verwerfen). Push ok →
 * Worktree entfernen, **Branch behalten** (Quelle des PR). gh fehlt/scheitert → trotzdem gepusht (PR manuell).
 */
export function applyAsPr(
  repo: string,
  branch: string,
  dir: string,
  baseBranch: string,
  title: string,
  body: string
): PrApplyResult {
  const p = git(repo, ['push', '-u', 'origin', branch])
  if (!p.ok) return { pushed: false, prUrl: null, err: p.err || p.out }
  const pr = createDraftPr(repo, branch, baseBranch, title, body)
  removeWorktreeDir(repo, dir) // Branch BEHALTEN (PR-Quelle), nur den Worktree freigeben
  return { pushed: true, prUrl: pr.url, err: pr.ok ? '' : pr.err }
}

export function revertMerge(repo: string, mergeSha: string): { ok: boolean; pushed: boolean; err: string } {
  const r = git(repo, ['revert', '-m', '1', '--no-edit', mergeSha])
  if (!r.ok) {
    git(repo, ['revert', '--abort'])
    return { ok: false, pushed: false, err: r.err || r.out }
  }
  const p = git(repo, ['push'])
  return { ok: true, pushed: p.ok, err: p.ok ? '' : p.err }
}

/**
 * 7.16: Ist dieser Verlauf-Eintrag SICHER rückgängig machbar? Nur ein angewandter, noch nicht
 * zurückgenommener Merge, dessen Commit aktuell die Spitze von `main` ist (kein neuerer Commit darüber →
 * konfliktfreier Revert). Rein/testbar.
 */
export function canRevert(entry: SelfSteerHistoryEntry, repoHead: string): boolean {
  return entry.outcome === 'applied' && !entry.reverted && !!entry.mergeSha && entry.mergeSha === repoHead
}

/**
 * 7.17 Audit: einen Diff für die Verlauf-Persistenz kürzen (history.json bleibt handhabbar). Hängt bei
 * Kürzung einen Hinweis an. Rein/testbar.
 */
export function clampSnapshot(diff: string, max = 20000): string {
  if (diff.length <= max) return diff
  return diff.slice(0, max) + `\n… [gekürzt: ${diff.length - max} weitere Zeichen]`
}

/** 7.16: einen Verlauf-Eintrag (identifiziert per `ts`) als rückgängig gemacht markieren. Fehler → ignoriert. */
export function markReverted(file: string, ts: number): void {
  const list = readHistory(file).map((e) => (e.ts === ts ? { ...e, reverted: true } : e))
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8')
  } catch {
    // nicht-kritisch
  }
}

/** Verwirft den Lauf: Worktree + Branch löschen. `main` bleibt unberührt (voller Rollback). */
export function discard(repo: string, dir: string, branch: string): void {
  removeWorktreeDir(repo, dir)
  git(repo, ['branch', '-D', branch])
}

/**
 * G5: nach einem verifizierten Auto-Loop-Ziel den Worktree freigeben, den **Branch aber BEHALTEN** (zum
 * Review). Kein Merge — der Branch bleibt zur manuellen Sichtung liegen (Default no-merge des Auto-Loops).
 */
export function keepBranchReleaseWorktree(repo: string, dir: string): void {
  removeWorktreeDir(repo, dir)
}

/**
 * Führt das Gate im Worktree aus — die Schritte werden aus dem `package.json` des Ziel-Projekts abgeleitet
 * (`deriveGateSteps`: verify → build, je falls vorhanden). 7.23: funktioniert so auch für Fremd-Projekte.
 * Kein Skript → `{ ok:true, gated:false }` mit klarem Hinweis (kein Crash; Reviewer + manueller Apply bleiben).
 * Streamt Ausgabe an `onOutput`. Auf Windows via `shell:true`, damit `npm.cmd` aufgelöst wird.
 */
export function runGate(
  dir: string,
  onOutput: (s: string) => void,
  customGate: string | null = null
): Promise<{ ok: boolean; gated: boolean }> {
  let pkg = ''
  try {
    pkg = fs.readFileSync(path.join(dir, 'package.json'), 'utf8')
  } catch {
    pkg = ''
  }
  const plan = resolveGate(pkg, customGate)
  if (plan.kind === 'none') {
    onOutput(
      '\nℹ Kein verify/build-Skript im Ziel-Projekt — kein automatisches Gate. ' +
        'Reviewer + manueller Apply bleiben das Netz (Auto-Anwenden ist hier gesperrt). ' +
        'Tipp: für Nicht-npm-Projekte einen Gate-Befehl im Self-Steering-Tab setzen.\n'
    )
    return Promise.resolve({ ok: true, gated: false })
  }
  if (plan.kind === 'custom') {
    // CG.1: benutzer-konfigurierter Gate-Befehl (Fremd-Projekt) — am SELBEN kontrollierten Kanal wie npm
    // (cwd = isolierter Worktree, shell:true). Der Befehl ist menschlich getippt, nie vom Agenten gewählt.
    const command = plan.command
    return new Promise((resolve) => {
      onOutput(`\n$ ${command}\n`)
      const p = spawn(command, { cwd: dir, shell: true })
      p.stdout?.on('data', (d) => onOutput(d.toString()))
      p.stderr?.on('data', (d) => onOutput(d.toString()))
      p.on('close', (code) => {
        if (code === 0) {
          onOutput('\n✓ Gate grün (Custom-Befehl)\n')
          resolve({ ok: true, gated: true })
        } else {
          onOutput(`\n✖ Gate fehlgeschlagen (exit ${code}): ${command}\n`)
          resolve({ ok: false, gated: true })
        }
      })
      p.on('error', (e) => {
        onOutput(`\nFehler beim Start des Gate-Befehls: ${e.message}\n`)
        resolve({ ok: false, gated: true })
      })
    })
  }
  const steps = plan.steps
  return new Promise((resolve) => {
    let i = 0
    const next = (): void => {
      if (i >= steps.length) {
        onOutput(`\n✓ Gate grün (${steps.map((s) => `npm ${s.join(' ')}`).join(', ')})\n`)
        resolve({ ok: true, gated: true })
        return
      }
      const step = steps[i++]
      onOutput(`\n$ npm ${step.join(' ')}\n`)
      const p = spawn('npm', step, { cwd: dir, shell: true })
      p.stdout.on('data', (d) => onOutput(d.toString()))
      p.stderr.on('data', (d) => onOutput(d.toString()))
      p.on('close', (code) => {
        if (code === 0) next()
        else {
          onOutput(`\n✖ Fehlgeschlagen (exit ${code}) bei: npm ${step.join(' ')}\n`)
          resolve({ ok: false, gated: true })
        }
      })
      p.on('error', (e) => {
        onOutput(`\nFehler beim Start: ${e.message}\n`)
        resolve({ ok: false, gated: true })
      })
    }
    next()
  })
}

/**
 * Builder-Exec Stufe 1: führt EINEN human-konfigurierten, READ-ONLY Probe-Befehl im Worktree aus — damit der
 * Builder sein NEU hinzugefügtes Verhalten selbst inspizieren kann (was das Gate nicht abdeckt: es prüft nur
 * Bestehendes, ruft die neue Funktion nie auf). Anders als `runGate`: KEIN npm-Vorrang — immer genau dieser
 * Befehl. Leer → kein Probe (`ran:false`, opt-in). Befehl ist menschlich getippt, nie vom Agenten gewählt;
 * `cwd` = isolierter Worktree, `shell:true`. Beeinflusst NICHT Apply/Gate — rein informativ für den Builder.
 */
export function runProbe(
  dir: string,
  onOutput: (s: string) => void,
  probeCommand: string | null
): Promise<{ ok: boolean; ran: boolean }> {
  const command = (probeCommand ?? '').trim()
  if (command === '') {
    onOutput('\nℹ Kein Probe-Befehl für dieses Repo konfiguriert (Self-Steering-Tab → „Probe-Befehl").\n')
    return Promise.resolve({ ok: true, ran: false })
  }
  return new Promise((resolve) => {
    onOutput(`\n$ ${command}\n`)
    const p = spawn(command, { cwd: dir, shell: true })
    p.stdout?.on('data', (d) => onOutput(d.toString()))
    p.stderr?.on('data', (d) => onOutput(d.toString()))
    p.on('close', (code) => {
      if (code === 0) onOutput('\n✓ Probe ok (exit 0)\n')
      else onOutput(`\n✖ Probe exit ${code}: ${command}\n`)
      resolve({ ok: code === 0, ran: true })
    })
    p.on('error', (e) => {
      onOutput(`\nFehler beim Start des Probe-Befehls: ${e.message}\n`)
      resolve({ ok: false, ran: true })
    })
  })
}
