// 7.27c: Headless-Self-Steering-Audits (Nachtläufe) menschenlesbar machen. Die CLI (selfsteer-cli.ts)
// schreibt je Lauf eine Summary-JSON nach `.selfsteer-runs/`; hier liegen der gemeinsame Typ + die REINEN
// Formatter (electron-frei, unit-testbar) — analog zu transcript.ts (7.27a) für Chat-Sessions. Deterministisch
// + kostenlos (kein LLM); die optionale Sonnet-Erzählung folgt in 7.27c/2.

import type { AutoGoalRecord, SelfSteerStepRecord, SessionUsage } from './agent'

/** Ausgang eines Headless-Laufs (Summary-`outcome` der CLI). */
export type RunOutcome = 'applied' | 'awaiting-review' | 'discarded' | 'gatefail'

/**
 * Abschluss-Summary eines Headless-Laufs (`.selfsteer-runs/<stamp>-<id>.json`). Spiegelt das von
 * selfsteer-cli.ts geschriebene Objekt; optionale Felder, weil ältere/teilweise Dateien vorkommen können.
 */
export interface RunSummary {
  when: string // ISO-Zeitstempel des Abschlusses
  goal: string
  repo: string
  baseBranch: string
  branch: string | null
  outcome: RunOutcome
  completed: number // verifizierte Schritte
  stoppedAt: number | null
  reason: string | null
  verdict: 'pass' | 'fail' | 'unknown' | null
  gated: boolean | null
  applied: boolean
  applyErr: string | null
  applyBlocked: string | null
  perStep: SelfSteerStepRecord[]
  eventsFile: string
  diffStat: string
  usage?: SessionUsage // FP.8: Token-/Kosten-Verbrauch des Laufs (Max-Abo: Verbrauchs-Indikator)
  reviewNote?: string // letzter vollständiger Reviewer-Text des Laufs (für Audit/Anzeige)
}

/** FP.8: rohes Usage-Objekt defensiv normalisieren; alles ungültig → undefined (kein Anzeige-Block). Rein. */
export function normalizeUsage(raw: unknown): SessionUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
  const u = { inputTokens: n(o.inputTokens), outputTokens: n(o.outputTokens), costUsd: n(o.costUsd) }
  return u.inputTokens === 0 && u.outputTokens === 0 && u.costUsd === 0 ? undefined : u
}

/** FP.8: Usage menschenlesbar (Tokens + geschätzte USD); leer/Null → '' (nichts anzeigen). Rein. */
export function formatUsage(u?: SessionUsage | null): string {
  if (!u) return ''
  const tok = u.inputTokens + u.outputTokens
  if (tok === 0 && u.costUsd === 0) return ''
  const tokStr = tok >= 1000 ? `${(tok / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(tok)
  return `${tokStr} Tokens · ~$${u.costUsd.toFixed(4)}`
}

const OUTCOMES: RunOutcome[] = ['applied', 'awaiting-review', 'discarded', 'gatefail']

/**
 * Rohes JSON (z. B. aus einer Audit-Datei) defensiv zu einer `RunSummary` normalisieren. Fehlende Felder
 * bekommen sichere Defaults; ist `goal`/`when` unbrauchbar oder kein Objekt → null (Datei überspringen).
 * Rein/testbar — der FS-Reader (Main) nutzt sie, damit kaputte Dateien den Tab nie crashen.
 */
export function normalizeRunSummary(raw: unknown): RunSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
  if (str(o.goal).trim() === '' || str(o.when).trim() === '') return null
  const outcome = OUTCOMES.includes(o.outcome as RunOutcome) ? (o.outcome as RunOutcome) : 'discarded'
  const verdict =
    o.verdict === 'pass' || o.verdict === 'fail' || o.verdict === 'unknown' ? (o.verdict as RunSummary['verdict']) : null
  return {
    when: str(o.when),
    goal: str(o.goal),
    repo: str(o.repo),
    baseBranch: str(o.baseBranch) || 'main',
    branch: strOrNull(o.branch),
    outcome,
    completed: typeof o.completed === 'number' && o.completed >= 0 ? Math.floor(o.completed) : 0,
    stoppedAt: typeof o.stoppedAt === 'number' ? o.stoppedAt : null,
    reason: strOrNull(o.reason),
    verdict,
    gated: typeof o.gated === 'boolean' ? o.gated : null,
    applied: o.applied === true,
    applyErr: strOrNull(o.applyErr),
    applyBlocked: strOrNull(o.applyBlocked),
    // perStep-Elemente filtern: kaputte/Nicht-Objekt-Einträge (z. B. null in einer nutzer-editierten Datei)
    // würden sonst failedStepCount/formatRunFacts crashen und die ganze Nachtläufe-Sektion abreißen.
    perStep: Array.isArray(o.perStep)
      ? (o.perStep.filter((p) => p !== null && typeof p === 'object') as SelfSteerStepRecord[])
      : [],
    eventsFile: str(o.eventsFile),
    diffStat: str(o.diffStat),
    usage: normalizeUsage(o.usage),
    reviewNote: typeof o.reviewNote === 'string' && o.reviewNote !== '' ? o.reviewNote : undefined
  }
}

/** Anzahl gescheiterter Schritte (perStep.outcome==='failed'). Rein. */
export function failedStepCount(s: RunSummary): number {
  return s.perStep.filter((p) => p.outcome === 'failed').length
}

/** Outcome → Symbol/Label/CSS-Klasse (UI), Muster wie SelfSteerView OUTCOME. */
export function runOutcomeMeta(outcome: RunOutcome): { icon: string; label: string; cls: string } {
  switch (outcome) {
    case 'applied':
      return { icon: '✓', label: 'gemergt', cls: 'selfsteer__ok' }
    case 'awaiting-review':
      return { icon: '◷', label: 'wartet auf Review (Branch liegt)', cls: 'selfsteer__wait' }
    case 'gatefail':
      return { icon: '⚠', label: 'Gate rot — nichts angewandt', cls: 'selfsteer__fail' }
    default:
      return { icon: '✗', label: 'verworfen (nichts verifiziert)', cls: 'selfsteer__muted' }
  }
}

/**
 * Deterministische Fakten-Zeile EINES Laufs (immer korrekt, kostenlos) — erdet später die optionale
 * Sonnet-Erzählung. Beispiele:
 *   „2 Schritte verifiziert · Review PASS · Branch liegt bereit (nicht gemergt)"
 *   „3 Schritte gemergt nach main"
 *   „nichts verifiziert (Decider: fertig)"
 *   „Gate rot — nichts angewandt"
 * Rein/testbar.
 */
export function formatRunFacts(s: RunSummary): string {
  const failed = failedStepCount(s)
  const failNote = failed > 0 ? ` · ${failed} Schritt${failed === 1 ? '' : 'e'} fehlgeschlagen` : ''
  const stepWord = (n: number): string => `${n} Schritt${n === 1 ? '' : 'e'}`

  if (s.outcome === 'applied') {
    return `${stepWord(s.completed)} gemergt nach ${s.baseBranch}${failNote}`
  }
  if (s.outcome === 'awaiting-review') {
    const verdict = s.verdict && s.verdict !== 'unknown' ? ` · Review ${s.verdict.toUpperCase()}` : ''
    const blocked = s.applyBlocked ? ` · Auto-Merge blockiert: ${s.applyBlocked}` : ''
    return `${stepWord(s.completed)} verifiziert${verdict} · Branch liegt bereit (nicht gemergt)${failNote}${blocked}`
  }
  if (s.outcome === 'gatefail') {
    return `Gate rot — nichts angewandt${s.reason ? ` (${s.reason})` : ''}${failNote}`
  }
  return `nichts verifiziert${s.reason ? ` (${s.reason})` : ''}${failNote}`
}

/**
 * 7.27c/2: kompakter, FAKTISCHER Text-Block EINES Laufs als Erdung für die optionale Sonnet-Erzählung
 * (nur Fakten aus der Summary, nichts erfunden). Trivial (nichts verifiziert UND keine Schritte) → ''
 * → die UI/IPC ruft dann KEIN LLM auf (Probe „nichts passiert"). `diffStat` wird gekappt. Rein/testbar.
 */
export function buildRunRecapFacts(s: RunSummary): string {
  if (s.completed === 0 && s.perStep.length === 0) return ''
  const lines: string[] = [
    `Ziel: ${s.goal}`,
    `Repo: ${s.repo} (Basis-Branch ${s.baseBranch})`,
    `Ausgang: ${runOutcomeMeta(s.outcome).label}`,
    `Verifizierte Schritte: ${s.completed}`
  ]
  if (s.verdict && s.verdict !== 'unknown') lines.push(`Reviewer-Urteil: ${s.verdict.toUpperCase()}`)
  if (s.reason) lines.push(`Ende-Grund: ${s.reason}`)
  if (s.applyBlocked) lines.push(`Auto-Merge blockiert: ${s.applyBlocked}`)
  if (s.applyErr) lines.push(`Apply-Fehler: ${s.applyErr}`)
  if (s.perStep.length > 0) {
    lines.push('Schritte:')
    for (const p of s.perStep) {
      const v = p.verdict && p.verdict !== 'unknown' ? ` (${p.verdict.toUpperCase()})` : ''
      lines.push(`- [${p.outcome}${v}] ${p.title}`)
    }
  }
  if (s.diffStat.trim()) lines.push(`Diff (Anfang):\n${s.diffStat.slice(0, 4000)}`)
  return lines.join('\n')
}

/**
 * Batch-Überblick über mehrere Läufe (z. B. „was lief letzte Nacht"). Leer → '' (UI zeigt Leerzustand).
 * Beispiel: „8 Läufe · 5 mit Ergebnis (0 gemergt) · 3 ohne · 9 Schritte verifiziert". Rein/testbar.
 */
export function summarizeRuns(runs: RunSummary[]): string {
  if (runs.length === 0) return ''
  const withResult = runs.filter((r) => r.completed > 0).length
  const merged = runs.filter((r) => r.outcome === 'applied').length
  const totalSteps = runs.reduce((n, r) => n + r.completed, 0)
  const empty = runs.length - withResult
  return (
    `${runs.length} ${runs.length === 1 ? 'Lauf' : 'Läufe'} · ` +
    `${withResult} mit Ergebnis (${merged} gemergt) · ${empty} ohne · ` +
    `${totalSteps} Schritt${totalSteps === 1 ? '' : 'e'} verifiziert`
  )
}

/**
 * G5: Abschluss-Zeile einer autonomen Auto-Session. Betont bewusst „0 gemergt" (Default no-merge —
 * verifizierte Ziele liegen als Branch zum Review). Leer → '' (UI zeigt nichts). Rein/testbar.
 */
export function buildAutoSessionRecap(perGoal: AutoGoalRecord[]): string {
  if (perGoal.length === 0) return ''
  const withBranch = perGoal.filter((g) => g.completed > 0).length
  const steps = perGoal.reduce((n, g) => n + g.completed, 0)
  return (
    `${perGoal.length} Ziel${perGoal.length === 1 ? '' : 'e'} · ` +
    `${withBranch} mit verifizierten Branches · ` +
    `${steps} Schritt${steps === 1 ? '' : 'e'} · 0 gemergt (zum Review)`
  )
}

/** Eingabe für {@link buildRunReportMd} — alle Felder optional (Live-Lauf, Verlauf-Eintrag oder Nachtlauf). */
export interface RunReportInput {
  goal?: string
  outcome?: string
  steps?: string[]
  stepStatus?: string[]
  perStep?: { title: string; outcome: string; verdict?: string | null }[]
  gateOut?: string
  verdict?: string | null
  reviewNote?: string
  diff?: string
  builder?: string // Builder-Transkript (Tool-Aufrufe wie run_probe/run_gate + Text) — nur für den Live-Lauf verfügbar
}

/**
 * Einen Self-Steering-Lauf als Markdown formatieren (zum Kopieren in die Zwischenablage statt Screenshot).
 * Rein/testbar; leere Abschnitte werden weggelassen. Quelle: Live-Lauf, Verlauf-Eintrag oder Nachtlauf.
 */
export function buildRunReportMd(r: RunReportInput): string {
  const icon = (s?: string | null): string => (s === 'passed' ? '✓' : s === 'failed' ? '✗' : '·')
  const out: string[] = ['## Self-Steering-Lauf']
  if (r.goal) out.push(`**Ziel:** ${r.goal}`)
  if (r.outcome) out.push(`**Ausgang:** ${r.outcome}`)
  if (r.perStep && r.perStep.length > 0) {
    out.push('', '### Schritte')
    r.perStep.forEach((s, i) =>
      out.push(`${i + 1}. [${icon(s.outcome)}] ${s.title}${s.verdict && s.verdict !== 'unknown' ? ` (Review: ${s.verdict})` : ''}`)
    )
  } else if (r.steps && r.steps.length > 0) {
    out.push('', '### Schritte')
    r.steps.forEach((s, i) => out.push(`${i + 1}. [${icon(r.stepStatus?.[i])}] ${s}`))
  }
  if (r.builder && r.builder.trim()) out.push('', '### Builder', r.builder.trim())
  if (r.gateOut && r.gateOut.trim()) out.push('', '### Gate', '```', r.gateOut.trim(), '```')
  if (r.reviewNote && r.reviewNote.trim())
    out.push('', `### Reviewer${r.verdict && r.verdict !== 'unknown' ? ` (${r.verdict})` : ''}`, r.reviewNote.trim())
  if (r.diff && r.diff.trim()) out.push('', '### Diff', '```diff', r.diff.trim(), '```')
  return out.join('\n')
}

// ── Review-Bahn beschleunigen: Risiko-Annotation + Vorsortierung (Verbesserungen.md Quick-Win) ────────

/** Risiko eines Review-Queue-Branches — beim LADEN gemessen (git diff base...branch), NICHT persistiert. */
export interface RunRisk {
  files: number // Anzahl Dateien, die der Merge bringen würde
  protected: boolean // berührt Schutzpfade → Apply verlangt ohnehin `force` (harte Prüfung bleibt dort)
}

/** Queue-Eintrag = persistierter RunSummary + transiente Risiko-Annotation (fehlt = git konnte nicht messen). */
export interface ReviewQueueEntry extends RunSummary {
  risk?: RunRisk
}

/**
 * Pure Vorsortierung der Review-Queue: der Mensch arbeitet von oben = von risikoarm nach riskant.
 * Klassen: 🟢 sicher (kein Schutzpfad) → unbekannt (keine Messung) → ⚠ Schutzpfade. Innerhalb einer
 * Klasse: weniger Dateien zuerst, dann neuere zuerst. Reine Anzeige-/Reihenfolge-Logik — die harten
 * Leitplanken (Secrets nie, Schutzpfade nur mit force) prüft applyRun unverändert selbst.
 */
export function sortReviewQueue<T extends { when: string; risk?: RunRisk }>(entries: readonly T[]): T[] {
  const cls = (e: T): number => (e.risk ? (e.risk.protected ? 2 : 0) : 1)
  return [...entries].sort((a, b) => {
    const c = cls(a) - cls(b)
    if (c !== 0) return c
    const f = (a.risk?.files ?? 0) - (b.risk?.files ?? 0)
    if (f !== 0) return f
    return b.when.localeCompare(a.when) // zuletzt Abgeschlossenes zuerst
  })
}
