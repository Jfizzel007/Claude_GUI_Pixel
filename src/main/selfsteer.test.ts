import { describe, it, expect, afterEach } from 'vitest'
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  slugify,
  branchName,
  isClean,
  parseVerdict,
  readHistory,
  appendHistory,
  anyProtectedPath,
  touchesProtectedPaths,
  classifyRestartImpact,
  touchesSecrets,
  parsePlan,
  parseNextStep,
  normalizeLoopSteps,
  decideFixedStep,
  classifyAttempt,
  formatDoneList,
  budgetExhausted,
  finalizeLoop,
  steerTransition,
  applyChange,
  applyBranch,
  branchExists,
  revertMerge,
  canRevert,
  markReverted,
  clampSnapshot,
  deriveGateSteps,
  resolveGate,
  normalizeGateConfig,
  gateForRepo,
  buildDeciderPrompt,
  formatTriedGoals,
  parseReportStep,
  reportPathViolations,
  REPORT_DIR,
  normalizeApplyMode,
  normalizeApplyModes,
  applyModeForRepo,
  buildPrBody,
  prCreateArgs,
  repoToplevel,
  currentBranch,
  runGate,
  runProbe,
  isSafeAutoGoal,
  autoLoopDispositionAfterGoal,
  autoLoopContinue,
  normalizeSchedule,
  isScheduleDue
} from './selfsteer'
import type { SteerPhase } from './selfsteer'
import type { SelfSteerHistoryEntry } from '../shared/agent'

describe('slugify', () => {
  it('macht kebab-case, ersetzt Umlaute', () => {
    expect(slugify('Füge Zeile hinzu')).toBe('fuege-zeile-hinzu')
  })
  it('entfernt Sonderzeichen + Rand-Bindestriche', () => {
    expect(slugify('  Hallo! (Welt) ')).toBe('hallo-welt')
  })
  it('leer/nur-Sonderzeichen → "task"', () => {
    expect(slugify('!!!')).toBe('task')
    expect(slugify('')).toBe('task')
  })
  it('kappt auf 40 Zeichen', () => {
    expect(slugify('a'.repeat(60)).length).toBe(40)
  })
})

describe('branchName', () => {
  it('baut self-steer/<slug>-<id>', () => {
    expect(branchName('Neue Funktion', 'abc12')).toBe('self-steer/neue-funktion-abc12')
  })
})

describe('parseVerdict (G5.2)', () => {
  it('liest VERDICT: PASS', () => {
    expect(parseVerdict('Alles sauber.\nVERDICT: PASS')).toBe('pass')
  })
  it('liest VERDICT: FAIL (case-insensitiv)', () => {
    expect(parseVerdict('Bug gefunden\nverdict: fail\n')).toBe('fail')
  })
  it('nimmt das LETZTE Verdict (autoregressiv: Urteil zuletzt)', () => {
    expect(parseVerdict('VERDICT: FAIL ... Korrektur ... VERDICT: PASS')).toBe('pass')
  })
  it('kein Verdict → unknown', () => {
    expect(parseVerdict('Ich bin mir nicht sicher.')).toBe('unknown')
  })
})

describe('readHistory/appendHistory (G5.2)', () => {
  let file = ''
  afterEach(() => {
    if (file) fs.rmSync(path.dirname(file), { recursive: true, force: true })
    file = ''
  })

  it('fehlende Datei → []; appendHistory legt an und stellt neueste nach vorne', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'sub', 'self-steer-history.json') // sub fehlt → mkdir muss greifen
    expect(readHistory(file)).toEqual([])
    appendHistory(file, { task: 'A', outcome: 'applied', verdict: 'pass', ts: 1 })
    appendHistory(file, { task: 'B', outcome: 'discarded', ts: 2 })
    const list = readHistory(file)
    expect(list.map((e) => e.task)).toEqual(['B', 'A'])
    expect(list[1].verdict).toBe('pass')
  })

  it('kappt auf 50 Einträge', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'h.json')
    for (let i = 0; i < 55; i++) appendHistory(file, { task: `t${i}`, outcome: 'applied', ts: i })
    const list = readHistory(file)
    expect(list.length).toBe(50)
    expect(list[0].task).toBe('t54') // neueste zuerst
  })

  it('kaputte JSON → []', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'broken.json')
    fs.writeFileSync(file, '{nicht json', 'utf8')
    expect(readHistory(file)).toEqual([])
  })
})

describe('touchesProtectedPaths (G5.3)', () => {
  const diffFor = (...files: string[]): string =>
    files
      .map((f) => `diff --git a/${f} b/${f}\nindex 111..222 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+x\n`)
      .join('')

  it('sauberer Diff (nur app-brain) → false', () => {
    expect(touchesProtectedPaths(diffFor('app-brain/capabilities.md'))).toBe(false)
  })
  it('Self-Steering-/Build-Dateien → true', () => {
    expect(touchesProtectedPaths(diffFor('src/main/ipc.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/main/selfsteer.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('package.json'))).toBe(true)
  })
  it('7.25b: neue Engine-Leitplanken (Loop/CLI/Gehirn-Quelle) → true', () => {
    // Der autonome Loop darf seine EIGENEN neuen Leitplanken nicht headless auto-mergen.
    expect(touchesProtectedPaths(diffFor('src/main/selfsteer-agentic.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/main/selfsteer-cli.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/main/brain-fs.ts'))).toBe(true)
  })
  it('Secrets (.env*) und .mcp.json → true', () => {
    expect(touchesProtectedPaths(diffFor('.env'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/x/.env.local'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('.mcp.json'))).toBe(true)
  })
  it('tsconfig*.json → true', () => {
    expect(touchesProtectedPaths(diffFor('tsconfig.web.json'))).toBe(true)
  })
  it('gemischter Diff mit EINER Schutzdatei → true', () => {
    expect(touchesProtectedPaths(diffFor('app-brain/core.md', 'src/main/platform.ts'))).toBe(true)
  })
  it('leerer Diff → false', () => {
    expect(touchesProtectedPaths('')).toBe(false)
  })
  it('ähnlicher, aber nicht geschützter Name → false', () => {
    expect(touchesProtectedPaths(diffFor('src/renderer/src/ipc-helper.ts'))).toBe(false)
  })
})

describe('classifyRestartImpact (Self-Edit-Affordance)', () => {
  const diffFor = (...files: string[]): string =>
    files
      .map((f) => `diff --git a/${f} b/${f}\nindex 111..222 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+x\n`)
      .join('')

  it('Hauptprozess/Preload/Build → restart', () => {
    expect(classifyRestartImpact(diffFor('src/main/ipc.ts'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('src/preload/index.ts'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('package.json'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('electron.vite.config.ts'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('tsconfig.web.json'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('.githooks/pre-commit'))).toBe('restart')
    // node-pty-Patch + npm-Konfig → braucht npm install + Neustart (Untertreibung vermeiden)
    expect(classifyRestartImpact(diffFor('patches/node-pty+1.2.0-beta.13.patch'))).toBe('restart')
    expect(classifyRestartImpact(diffFor('.npmrc'))).toBe('restart')
  })
  it('verankerte Config-Namen greifen nicht bei harmlosen Nachbarn', () => {
    expect(classifyRestartImpact(diffFor('tsconfig-notes/readme.md'))).toBe('none')
    expect(classifyRestartImpact(diffFor('electron.vite.config.backup.md'))).toBe('none')
  })
  it('nur Renderer → reload', () => {
    expect(classifyRestartImpact(diffFor('src/renderer/src/SelfSteerView.tsx'))).toBe('reload')
    expect(classifyRestartImpact(diffFor('src/renderer/src/App.css'))).toBe('reload')
  })
  it('nur Docs/Vault/Skripte → none', () => {
    expect(classifyRestartImpact(diffFor('vault/lessons/x.md'))).toBe('none')
    expect(classifyRestartImpact(diffFor('scripts/ui-shot.mjs'))).toBe('none')
    expect(classifyRestartImpact(diffFor('app-brain/core.md'))).toBe('none')
    expect(classifyRestartImpact('')).toBe('none')
  })
  it('härtester Treffer gewinnt: Renderer + Hauptprozess gemischt → restart', () => {
    expect(classifyRestartImpact(diffFor('src/renderer/src/App.css', 'src/main/index.ts'))).toBe('restart')
  })
  it('src/shared/ wird in den Hauptprozess gebündelt → restart (keine Untertreibung)', () => {
    expect(classifyRestartImpact(diffFor('src/shared/agent.ts'))).toBe('restart')
  })
})

describe('touchesSecrets (Apply-Leitplanke)', () => {
  const diffFor = (...files: string[]): string =>
    files
      .map((f) => `diff --git a/${f} b/${f}\nindex 111..222 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+x\n`)
      .join('')

  it('nur Secrets (.env*/.mcp.json) → true', () => {
    expect(touchesSecrets(diffFor('.env'))).toBe(true)
    expect(touchesSecrets(diffFor('src/x/.env.local'))).toBe(true)
    expect(touchesSecrets(diffFor('.mcp.json'))).toBe(true)
  })
  it('App-/Build-Code ist KEIN Secret → false (Secrets sind enger als Schutzpfade)', () => {
    expect(touchesSecrets(diffFor('src/main/ipc.ts'))).toBe(false)
    expect(touchesSecrets(diffFor('package.json'))).toBe(false)
    expect(touchesSecrets(diffFor('tsconfig.web.json'))).toBe(false)
  })
  it('gemischter Diff mit EINER Secret-Datei → true', () => {
    expect(touchesSecrets(diffFor('src/main/agent.ts', '.env'))).toBe(true)
  })
  it('leerer Diff → false', () => {
    expect(touchesSecrets('')).toBe(false)
  })
})

describe('parsePlan (G5.4)', () => {
  it('nummerierte Liste (1. / 2.)', () => {
    expect(parsePlan('1. Erster Schritt\n2. Zweiter Schritt')).toEqual(['Erster Schritt', 'Zweiter Schritt'])
  })
  it('akzeptiert 1) und 1: und Bullets', () => {
    expect(parsePlan('1) A\n2: B\n- C\n* D')).toEqual(['A', 'B', 'C', 'D'])
  })
  it('ignoriert Einleitung + Leerzeilen', () => {
    expect(parsePlan('Hier mein Plan:\n\n1. Tu X\n\n2. Tu Y\n\nViel Erfolg!')).toEqual(['Tu X', 'Tu Y'])
  })
  it('kappt auf max (Default 5)', () => {
    const text = Array.from({ length: 8 }, (_, i) => `${i + 1}. Schritt ${i + 1}`).join('\n')
    expect(parsePlan(text).length).toBe(5)
    expect(parsePlan(text, 3).length).toBe(3)
  })
  it('kein Listenpunkt → []', () => {
    expect(parsePlan('Ich bin mir unsicher, was zu tun ist.')).toEqual([])
    expect(parsePlan('')).toEqual([])
  })
})

describe('parseNextStep (G5.5)', () => {
  it('DONE / FERTIG / ZIEL ERREICHT → done', () => {
    expect(parseNextStep('DONE')).toEqual({ done: true })
    expect(parseNextStep('fertig')).toEqual({ done: true })
    expect(parseNextStep('Ziel erreicht')).toEqual({ done: true })
    expect(parseNextStep('- **DONE**')).toEqual({ done: true })
  })
  it('nächster Schritt als Liste oder Zeile', () => {
    expect(parseNextStep('1. Füge X in datei.ts hinzu')).toEqual({ done: false, step: 'Füge X in datei.ts hinzu' })
    expect(parseNextStep('Ergänze die Hilfe-Seite')).toEqual({ done: false, step: 'Ergänze die Hilfe-Seite' })
  })
  it('nimmt die ERSTE Schritt-Zeile', () => {
    expect(parseNextStep('Als nächstes:\n1. Tu A\n2. Tu B')).toEqual({ done: false, step: 'Tu A' })
  })
  it('leer → done (sicherer Abbruch)', () => {
    expect(parseNextStep('')).toEqual({ done: true })
    expect(parseNextStep('   \n  ')).toEqual({ done: true })
  })
})

describe('normalizeLoopSteps (7.14)', () => {
  it('filtert Leeres/Nicht-Strings, kappt auf max', () => {
    expect(normalizeLoopSteps(['A', '  ', 'B', 42, null, 'C'])).toEqual(['A', 'B', 'C'])
    expect(normalizeLoopSteps(['1', '2', '3', '4', '5', '6'], 5).length).toBe(5)
    expect(normalizeLoopSteps(['1', '2', '3'], 2)).toEqual(['1', '2'])
  })
  it('kein Array → []', () => {
    expect(normalizeLoopSteps(undefined)).toEqual([])
    expect(normalizeLoopSteps('abc')).toEqual([])
    expect(normalizeLoopSteps(null)).toEqual([])
  })
})

describe('decideFixedStep (7.14 — sequentieller Loop)', () => {
  it('keine Änderung → failed (Reihenfolge: zuerst)', () => {
    expect(decideFixedStep(2, { changed: false })).toEqual({
      phase: 'failed',
      reason: 'Schritt 2: Builder hat nichts geändert.'
    })
  })
  it('Gate rot → failed', () => {
    expect(decideFixedStep(3, { changed: true, gateOk: false })).toEqual({
      phase: 'failed',
      reason: 'Schritt 3: Gate rot.'
    })
  })
  it('Reviewer FAIL/UNKNOWN → failed mit Verdict im Text', () => {
    expect(decideFixedStep(1, { changed: true, gateOk: true, verdict: 'fail' })).toEqual({
      phase: 'failed',
      reason: 'Schritt 1: Reviewer FAIL.'
    })
    expect(decideFixedStep(1, { changed: true, gateOk: true, verdict: 'unknown' })).toEqual({
      phase: 'failed',
      reason: 'Schritt 1: Reviewer UNKNOWN.'
    })
    // verdict noch nicht gesetzt (sollte nicht vorkommen, aber total) → UNKNOWN
    expect(decideFixedStep(1, { changed: true, gateOk: true })).toEqual({
      phase: 'failed',
      reason: 'Schritt 1: Reviewer UNKNOWN.'
    })
  })
  it('alles grün → passed (kein reason)', () => {
    expect(decideFixedStep(4, { changed: true, gateOk: true, verdict: 'pass' })).toEqual({ phase: 'passed' })
  })
})

describe('classifyAttempt (7.14 — autonomer Korrektur-Loop)', () => {
  it('keine Änderung → stop (nicht weiter korrigieren)', () => {
    expect(classifyAttempt({ changed: false })).toBe('stop')
  })
  it('Gate rot → retry', () => {
    expect(classifyAttempt({ changed: true, gateOk: false })).toBe('retry')
  })
  it('Reviewer ≠ PASS → retry', () => {
    expect(classifyAttempt({ changed: true, gateOk: true, verdict: 'fail' })).toBe('retry')
    expect(classifyAttempt({ changed: true, gateOk: true, verdict: 'unknown' })).toBe('retry')
  })
  it('alles grün → ok', () => {
    expect(classifyAttempt({ changed: true, gateOk: true, verdict: 'pass' })).toBe('ok')
  })
})

describe('formatDoneList (7.14)', () => {
  it('leer → (noch nichts)', () => {
    expect(formatDoneList([])).toBe('(noch nichts)')
  })
  it('nummeriert ab 1', () => {
    expect(formatDoneList(['Tu A', 'Tu B'])).toBe('1. Tu A\n2. Tu B')
  })
})

describe('budgetExhausted (7.25b Zeitlimit)', () => {
  it('kein Limit (undefined) → nie erschöpft', () => {
    expect(budgetExhausted(undefined, 9_999_999)).toBe(false)
  })
  it('vor der Deadline → false, ab/nach der Deadline → true', () => {
    expect(budgetExhausted(1000, 999)).toBe(false)
    expect(budgetExhausted(1000, 1000)).toBe(true) // exakt erreicht zählt als erschöpft
    expect(budgetExhausted(1000, 1001)).toBe(true)
  })
})

describe('finalizeLoop (7.14)', () => {
  const empty = 'Kein Schritt bestanden.'
  it('completed 0 → discard + stopped mit emptyReason als Default', () => {
    expect(finalizeLoop({ completed: 0, emptyReason: empty })).toEqual({
      discard: true,
      result: { status: 'stopped', stoppedAt: undefined, reason: empty, completed: 0 }
    })
  })
  it('completed 0 mit eigenem reason → dieser bleibt erhalten', () => {
    expect(finalizeLoop({ completed: 0, stoppedAt: 2, reason: 'Abgebrochen.', emptyReason: empty })).toEqual({
      discard: true,
      result: { status: 'stopped', stoppedAt: 2, reason: 'Abgebrochen.', completed: 0 }
    })
  })
  it('completed > 0 ohne stoppedAt → done', () => {
    expect(finalizeLoop({ completed: 3, emptyReason: empty })).toEqual({
      discard: false,
      result: { status: 'done', stoppedAt: undefined, reason: undefined, completed: 3 }
    })
  })
  it('completed > 0 mit stoppedAt → stopped (Teilfortschritt anwendbar)', () => {
    expect(finalizeLoop({ completed: 2, stoppedAt: 3, reason: 'Schritt 3: Gate rot.', emptyReason: empty })).toEqual({
      discard: false,
      result: { status: 'stopped', stoppedAt: 3, reason: 'Schritt 3: Gate rot.', completed: 2 }
    })
  })
})

describe('steerTransition (7.15 — Zustandsautomat)', () => {
  const phases: SteerPhase[] = ['idle', 'running', 'awaiting', 'applying']

  it('begin: nur aus idle → running, sonst null (überlappender Start abgelehnt)', () => {
    expect(steerTransition('idle', { type: 'begin' })).toBe('running')
    expect(steerTransition('running', { type: 'begin' })).toBeNull()
    expect(steerTransition('awaiting', { type: 'begin' })).toBeNull() // wartender Lauf nicht überschreiben
    expect(steerTransition('applying', { type: 'begin' })).toBeNull()
  })

  it('subBegin: nur aus awaiting → running (Gate/Review), sonst null', () => {
    expect(steerTransition('awaiting', { type: 'subBegin' })).toBe('running')
    expect(steerTransition('idle', { type: 'subBegin' })).toBeNull()
    expect(steerTransition('running', { type: 'subBegin' })).toBeNull()
    expect(steerTransition('applying', { type: 'subBegin' })).toBeNull()
  })

  it('settle: aus running → awaiting (Änderungen) bzw. idle (nichts), sonst null', () => {
    expect(steerTransition('running', { type: 'settle', hasPending: true })).toBe('awaiting')
    expect(steerTransition('running', { type: 'settle', hasPending: false })).toBe('idle')
    expect(steerTransition('idle', { type: 'settle', hasPending: true })).toBeNull()
    expect(steerTransition('awaiting', { type: 'settle', hasPending: true })).toBeNull()
    expect(steerTransition('applying', { type: 'settle', hasPending: true })).toBeNull()
  })

  it('beginApply: nur aus awaiting → applying, sonst null (Apply während Lauf abgelehnt)', () => {
    expect(steerTransition('awaiting', { type: 'beginApply' })).toBe('applying')
    expect(steerTransition('idle', { type: 'beginApply' })).toBeNull()
    expect(steerTransition('running', { type: 'beginApply' })).toBeNull() // kein Apply mitten im Lauf
    expect(steerTransition('applying', { type: 'beginApply' })).toBeNull() // kein Doppel-Apply
  })

  it('finishApply: aus applying → idle (ok) bzw. awaiting (Merge-Fail), sonst null', () => {
    expect(steerTransition('applying', { type: 'finishApply', ok: true })).toBe('idle')
    expect(steerTransition('applying', { type: 'finishApply', ok: false })).toBe('awaiting')
    expect(steerTransition('awaiting', { type: 'finishApply', ok: true })).toBeNull()
  })

  it('reset: immer → idle (Discard/Abbruch/Cleanup)', () => {
    for (const p of phases) expect(steerTransition(p, { type: 'reset' })).toBe('idle')
  })

  it('voller Lebenszyklus: start → awaiting → gate → review → apply → idle', () => {
    let p: SteerPhase = 'idle'
    const step = (ev: Parameters<typeof steerTransition>[1]): SteerPhase => {
      const next = steerTransition(p, ev)
      expect(next).not.toBeNull()
      p = next as SteerPhase
      return p
    }
    expect(step({ type: 'begin' })).toBe('running')
    expect(step({ type: 'settle', hasPending: true })).toBe('awaiting')
    expect(step({ type: 'subBegin' })).toBe('running') // Gate
    expect(step({ type: 'settle', hasPending: true })).toBe('awaiting')
    expect(step({ type: 'subBegin' })).toBe('running') // Review
    expect(step({ type: 'settle', hasPending: true })).toBe('awaiting')
    expect(step({ type: 'beginApply' })).toBe('applying')
    expect(step({ type: 'finishApply', ok: true })).toBe('idle')
  })
})

describe('clampSnapshot (7.17 — rein)', () => {
  it('kurzer Diff bleibt unverändert', () => {
    expect(clampSnapshot('abc', 100)).toBe('abc')
  })
  it('langer Diff wird gekürzt + Hinweis angehängt', () => {
    const out = clampSnapshot('x'.repeat(50), 10)
    expect(out.startsWith('x'.repeat(10))).toBe(true)
    expect(out).toContain('[gekürzt: 40 weitere Zeichen]')
  })
})

describe('Audit-Trail-Felder überleben die Persistenz (7.17)', () => {
  let file = ''
  afterEach(() => {
    if (file) fs.rmSync(path.dirname(file), { recursive: true, force: true })
    file = ''
  })
  it('appendHistory/readHistory round-trippt perStep/diffSnapshot/pushed/stoppedReason', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-audit-'))
    file = path.join(dir, 'h.json')
    appendHistory(file, {
      task: 'Ziel X',
      outcome: 'applied',
      ts: 1,
      mergeSha: 'abc',
      preMergeSha: 'def',
      pushed: true,
      stoppedReason: 'fertig',
      perStep: [
        { title: 'A', outcome: 'passed', verdict: 'pass' },
        { title: 'B', outcome: 'failed', verdict: 'fail', attempts: 2 }
      ],
      diffSnapshot: 'diff --git a/f b/f\n+x'
    })
    const e = readHistory(file)[0]
    expect(e.pushed).toBe(true)
    expect(e.stoppedReason).toBe('fertig')
    expect(e.perStep).toEqual([
      { title: 'A', outcome: 'passed', verdict: 'pass' },
      { title: 'B', outcome: 'failed', verdict: 'fail', attempts: 2 }
    ])
    expect(e.diffSnapshot).toContain('+x')
  })

  it('appendHistory/readHistory round-trippt reviewNote', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-rn-'))
    file = path.join(dir, 'h.json')
    appendHistory(file, { task: 'Mit Note', outcome: 'applied', ts: 1, reviewNote: 'Reviewer: PASS, alle Tests ok.' })
    appendHistory(file, { task: 'Ohne Note', outcome: 'discarded', ts: 2 })
    const list = readHistory(file) // neueste zuerst → [Ohne Note, Mit Note]
    expect(list[0].reviewNote).toBeUndefined()
    expect(list[1].reviewNote).toBe('Reviewer: PASS, alle Tests ok.')
  })
})

describe('canRevert (7.16 — rein)', () => {
  const base: SelfSteerHistoryEntry = { task: 't', outcome: 'applied', ts: 1, mergeSha: 'abc123' }
  it('angewandt + Merge = Spitze von main → true', () => {
    expect(canRevert(base, 'abc123')).toBe(true)
  })
  it('schon zurückgenommen → false', () => {
    expect(canRevert({ ...base, reverted: true }, 'abc123')).toBe(false)
  })
  it('kein mergeSha → false', () => {
    expect(canRevert({ ...base, mergeSha: undefined }, 'abc123')).toBe(false)
  })
  it('nicht angewandt (discarded/gatefail) → false', () => {
    expect(canRevert({ ...base, outcome: 'discarded' }, 'abc123')).toBe(false)
  })
  it('Merge ist NICHT die Spitze (neuere Commits) → false', () => {
    expect(canRevert(base, 'deadbeef')).toBe(false)
  })
})

describe('markReverted (7.16)', () => {
  let file = ''
  afterEach(() => {
    if (file) fs.rmSync(path.dirname(file), { recursive: true, force: true })
    file = ''
  })
  it('markiert genau den Eintrag per ts, lässt andere unberührt', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-rev-'))
    file = path.join(dir, 'h.json')
    appendHistory(file, { task: 'A', outcome: 'applied', ts: 10, mergeSha: 'a' })
    appendHistory(file, { task: 'B', outcome: 'applied', ts: 20, mergeSha: 'b' })
    markReverted(file, 20)
    const list = readHistory(file)
    expect(list.find((e) => e.ts === 20)?.reverted).toBe(true)
    expect(list.find((e) => e.ts === 10)?.reverted).toBeUndefined()
  })
})

// Integration mit echtem Temp-Git: Apply (Merge-Härtung + SHAs) und Revert.
describe('applyChange + revertMerge (7.16 — Temp-Git)', () => {
  let repo = ''
  let wt = ''
  function g(dir: string, args: string[]): void {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr)
  }
  function head(dir: string): string {
    return spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
  }
  function read(dir: string, f: string): string {
    return fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n')
  }
  afterEach(() => {
    for (const d of [wt, repo]) if (d) fs.rmSync(d, { recursive: true, force: true })
    repo = wt = ''
  })

  function initRepo(content: string): void {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-apply-'))
    g(repo, ['init'])
    g(repo, ['config', 'user.email', 't@e.st'])
    g(repo, ['config', 'user.name', 'Test'])
    fs.writeFileSync(path.join(repo, 'f.txt'), content)
    g(repo, ['add', '-A'])
    g(repo, ['commit', '-m', 'init'])
    g(repo, ['branch', '-M', 'main'])
  }
  function addWorktree(branchContent: string): void {
    wt = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-apply-wt-'))
    fs.rmSync(wt, { recursive: true, force: true }) // git worktree add legt den Ordner selbst an
    g(repo, ['worktree', 'add', wt, '-b', 'sb'])
    fs.writeFileSync(path.join(wt, 'f.txt'), branchContent)
    g(wt, ['add', '-A'])
    g(wt, ['commit', '-m', 'branch-change'])
  }

  it('Happy Path: merged, SHAs gesetzt, main bekommt die Änderung — danach revert macht sie rückgängig', () => {
    initRepo('v1\n')
    addWorktree('v2\n')
    const preMerge = head(repo)
    const res = applyChange(repo, 'sb', wt, 'apply v2')
    expect(res.merged).toBe(true)
    expect(res.preMergeSha).toBe(preMerge)
    expect(res.mergeSha).toBeTruthy()
    expect(res.mergeSha).toBe(head(repo)) // Merge-Commit ist die neue Spitze
    expect(read(repo, 'f.txt')).toBe('v2\n') // main trägt die Änderung
    expect(isClean(repo)).toBe(true)
    wt = '' // applyChange hat den Worktree bereits entfernt

    // Revert → main-Inhalt zurück auf v1, Repo bleibt sauber
    const rev = revertMerge(repo, res.mergeSha as string)
    expect(rev.ok).toBe(true)
    expect(read(repo, 'f.txt')).toBe('v1\n')
    expect(isClean(repo)).toBe(true)
  })

  it('Sprint E: applyBranch merged einen behaltenen Branch OHNE vorhandenen Worktree; branchExists stimmt', () => {
    initRepo('v1\n')
    // keep-branch nachstellen: Branch mit Änderung anlegen, dann seinen Worktree freigeben (Branch bleibt).
    wt = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-apply-wt-'))
    fs.rmSync(wt, { recursive: true, force: true })
    g(repo, ['worktree', 'add', wt, '-b', 'sb'])
    fs.writeFileSync(path.join(wt, 'f.txt'), 'v2\n')
    g(wt, ['add', '-A'])
    g(wt, ['commit', '-m', 'branch-change'])
    g(repo, ['worktree', 'remove', '--force', wt]) // Worktree weg, Branch sb bleibt
    wt = ''
    expect(branchExists(repo, 'sb')).toBe(true)
    expect(branchExists(repo, 'gibtsnicht')).toBe(false)

    const res = applyBranch(repo, 'sb', 'apply v2 (queue)')
    expect(res.merged).toBe(true)
    expect(res.mergeSha).toBe(head(repo)) // Merge-Commit = neue Spitze von main
    expect(read(repo, 'f.txt')).toBe('v2\n') // main trägt die Änderung
    expect(isClean(repo)).toBe(true) // Temp-Worktree sauber aufgeräumt
    expect(branchExists(repo, 'sb')).toBe(false) // applyChange löscht den Branch nach dem Merge
  })

  it('Sprint E: applyBranch räumt eine VERWAISTE Worktree-Registrierung ab (prune) und merged trotzdem', () => {
    initRepo('v1\n')
    wt = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-apply-wt-'))
    fs.rmSync(wt, { recursive: true, force: true })
    g(repo, ['worktree', 'add', wt, '-b', 'sb'])
    fs.writeFileSync(path.join(wt, 'f.txt'), 'v2\n')
    g(wt, ['add', '-A'])
    g(wt, ['commit', '-m', 'branch-change'])
    // Temp-Ordner verschwindet (wie nach Aufräumen), die Registrierung bleibt verwaist → Branch gilt als „in Benutzung":
    fs.rmSync(wt, { recursive: true, force: true })
    wt = ''
    const res = applyBranch(repo, 'sb', 'apply v2 (verwaister Worktree)')
    expect(res.merged).toBe(true) // prune löst die verwaiste Registrierung → worktree add gelingt
    expect(read(repo, 'f.txt')).toBe('v2\n')
    expect(isClean(repo)).toBe(true)
  })

  it('Merge-Konflikt (main ist seit dem Worktree gewandert) lässt main MAKELLOS', () => {
    initRepo('line1\n')
    addWorktree('BRANCH\n') // sb ändert die Zeile
    // main bewegt sich konfliktträchtig weiter:
    fs.writeFileSync(path.join(repo, 'f.txt'), 'MAIN\n')
    g(repo, ['add', '-A'])
    g(repo, ['commit', '-m', 'main-change'])
    const preMerge = head(repo)

    const res = applyChange(repo, 'sb', wt, 'apply branch')
    expect(res.merged).toBe(false)
    expect(res.preMergeSha).toBe(preMerge)
    // main unberührt: HEAD unverändert, sauber, Inhalt = MAIN
    expect(head(repo)).toBe(preMerge)
    expect(isClean(repo)).toBe(true)
    expect(read(repo, 'f.txt')).toBe('MAIN\n')
  })
})

// Fremd-Projekt-Abnahme (7.23): nicht-main Basis-Branch + Gate-Ableitung gegen echtes Git/npm.
describe('7.23 Fremd-Repo: applyChange/revert auf master + runGate-Ableitung (Temp-Git)', () => {
  let repo = ''
  let wt = ''
  const g = (d: string, args: string[]): void => {
    const r = spawnSync('git', ['-C', d, ...args], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr)
  }
  const read = (d: string, f: string): string => fs.readFileSync(path.join(d, f), 'utf8').replace(/\r\n/g, '\n')
  afterEach(() => {
    for (const d of [wt, repo]) if (d) fs.rmSync(d, { recursive: true, force: true })
    repo = wt = ''
  })

  it('applyChange(baseBranch=master) merged + revert — Basis-Branch ≠ main', () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-'))
    g(repo, ['init']); g(repo, ['config', 'user.email', 't@e.st']); g(repo, ['config', 'user.name', 'T'])
    fs.writeFileSync(path.join(repo, 'f.txt'), 'v1\n')
    g(repo, ['add', '-A']); g(repo, ['commit', '-m', 'init']); g(repo, ['branch', '-M', 'master'])
    wt = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-wt-'))
    fs.rmSync(wt, { recursive: true, force: true })
    g(repo, ['worktree', 'add', wt, '-b', 'sb'])
    fs.writeFileSync(path.join(wt, 'f.txt'), 'v2\n')
    g(wt, ['add', '-A']); g(wt, ['commit', '-m', 'change'])

    const res = applyChange(repo, 'sb', wt, 'apply v2', 'master')
    expect(res.merged).toBe(true)
    expect(read(repo, 'f.txt')).toBe('v2\n') // master des Fremd-Repos trägt die Änderung
    expect(currentBranch(repo)).toBe('master')
    wt = ''

    const rev = revertMerge(repo, res.mergeSha as string)
    expect(rev.ok).toBe(true)
    expect(read(repo, 'f.txt')).toBe('v1\n') // sauber zurück
  })

  it('runGate: kein package.json → {ok:true, gated:false} (kein Crash)', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-'))
    expect(await runGate(repo, () => {})).toEqual({ ok: true, gated: false })
  })

  it('runGate: abgeleitetes `verify` läuft grün → {ok:true, gated:true}', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-'))
    fs.writeFileSync(
      path.join(repo, 'package.json'),
      JSON.stringify({ name: 'x', scripts: { verify: 'node -e "process.exit(0)"' } })
    )
    const res = await runGate(repo, () => {})
    expect(res).toEqual({ ok: true, gated: true })
  })

  it('runGate: Custom-Befehl exit 0 → {ok:true, gated:true} (Nicht-npm-Projekt)', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-')) // kein package.json
    const res = await runGate(repo, () => {}, 'node -e "process.exit(0)"')
    expect(res).toEqual({ ok: true, gated: true })
  })

  it('runGate: Custom-Befehl exit 1 → {ok:false, gated:true}', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-'))
    const res = await runGate(repo, () => {}, 'node -e "process.exit(1)"')
    expect(res).toEqual({ ok: false, gated: true })
  })

  it('runGate: npm-`verify` hat Vorrang vor Custom-Befehl', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-fr-'))
    fs.writeFileSync(
      path.join(repo, 'package.json'),
      JSON.stringify({ name: 'x', scripts: { verify: 'node -e "process.exit(0)"' } })
    )
    // Custom-Befehl würde scheitern — wird aber ignoriert, weil npm-verify greift → grün.
    const res = await runGate(repo, () => {}, 'node -e "process.exit(1)"')
    expect(res).toEqual({ ok: true, gated: true })
  })
})

describe('Builder-Exec Stufe 1: runProbe (Temp-Dir)', () => {
  let repo = ''
  afterEach(() => {
    if (repo) fs.rmSync(repo, { recursive: true, force: true })
    repo = ''
  })

  it('leerer/null Probe-Befehl → {ok:true, ran:false} (opt-in, kein Crash)', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-pr-'))
    expect(await runProbe(repo, () => {}, null)).toEqual({ ok: true, ran: false })
    expect(await runProbe(repo, () => {}, '   ')).toEqual({ ok: true, ran: false })
  })

  it('Probe-Befehl exit 0 → {ok:true, ran:true}', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-pr-'))
    expect(await runProbe(repo, () => {}, 'node -e "process.exit(0)"')).toEqual({ ok: true, ran: true })
  })

  it('Probe-Befehl exit 1 → {ok:false, ran:true} (Builder sieht den Fehler)', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-pr-'))
    expect(await runProbe(repo, () => {}, 'node -e "process.exit(1)"')).toEqual({ ok: false, ran: true })
  })

  it('KEIN npm-Vorrang: führt auch mit package.json IMMER den Probe-Befehl aus', async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-pr-'))
    fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ scripts: { verify: 'node -e "process.exit(0)"' } }))
    // Anders als runGate: der Probe ignoriert npm und führt exit-1 aus → ok:false.
    expect(await runProbe(repo, () => {}, 'node -e "process.exit(1)"')).toEqual({ ok: false, ran: true })
  })
})

describe('Custom-Gate (CG.0): resolveGate / normalizeGateConfig / gateForRepo', () => {
  it('resolveGate: npm-`verify` hat Vorrang (kein Custom-Override)', () => {
    const pkg = JSON.stringify({ scripts: { verify: 'x' } })
    expect(resolveGate(pkg, 'powershell -File tools/verify.ps1')).toEqual({ kind: 'npm', steps: [['run', 'verify']] })
  })
  it('resolveGate: kein npm + Custom-Befehl → kind custom', () => {
    expect(resolveGate('', 'powershell -File tools/verify.ps1')).toEqual({
      kind: 'custom',
      command: 'powershell -File tools/verify.ps1'
    })
  })
  it('resolveGate: kein npm + leer/null → none', () => {
    expect(resolveGate('', null)).toEqual({ kind: 'none' })
    expect(resolveGate('', '   ')).toEqual({ kind: 'none' })
    expect(resolveGate('kein-json', '')).toEqual({ kind: 'none' })
  })

  it('normalizeGateConfig: behält nur string→nicht-leer-string', () => {
    expect(
      normalizeGateConfig({ '/a': 'cmd a', '/b': '', '/c': 42, '': 'x', '/d': 'cmd d' })
    ).toEqual({ '/a': 'cmd a', '/d': 'cmd d' })
    expect(normalizeGateConfig(null)).toEqual({})
    expect(normalizeGateConfig('kaputt')).toEqual({})
  })

  it('gateForRepo: Lookup, leer/fehlend → null', () => {
    const cfg = { '/repo/a': 'cmd a', '/repo/b': '   ' }
    expect(gateForRepo(cfg, '/repo/a')).toBe('cmd a')
    expect(gateForRepo(cfg, '/repo/b')).toBeNull()
    expect(gateForRepo(cfg, '/repo/x')).toBeNull()
  })
})

describe('FP.7: Apply-Modus (PR) — reine Funktionen', () => {
  it('normalizeApplyMode: nur "pr" abweichend, sonst "merge"', () => {
    expect(normalizeApplyMode('pr')).toBe('pr')
    expect(normalizeApplyMode('merge')).toBe('merge')
    expect(normalizeApplyMode('quatsch')).toBe('merge')
    expect(normalizeApplyMode(undefined)).toBe('merge')
  })
  it('normalizeApplyModes: behält nur echte "pr"-Einträge', () => {
    expect(normalizeApplyModes({ '/a': 'pr', '/b': 'merge', '/c': 1, '': 'pr' })).toEqual({ '/a': 'pr' })
    expect(normalizeApplyModes(null)).toEqual({})
  })
  it('applyModeForRepo: Default merge', () => {
    expect(applyModeForRepo({ '/a': 'pr' }, '/a')).toBe('pr')
    expect(applyModeForRepo({ '/a': 'pr' }, '/x')).toBe('merge')
  })
  it('prCreateArgs: Draft + base/head/title/body als ARGS (kein Shell → injection-sicher)', () => {
    const args = prCreateArgs('self-steer/x', 'main', 'titel; rm -rf', 'body $(x)')
    expect(args).toEqual([
      'pr', 'create', '--draft', '--base', 'main', '--head', 'self-steer/x',
      '--title', 'titel; rm -rf', '--body', 'body $(x)'
    ])
    // Meta-Zeichen bleiben EIN Argument (keine Shell-Interpretation, da spawnSync ohne shell).
    expect(args[args.indexOf('--title') + 1]).toBe('titel; rm -rf')
  })
  it('buildPrBody: enthält Aufgabe, Verdikt, Schritte', () => {
    const body = buildPrBody({
      task: 'JSDoc ergänzen',
      verdict: 'pass',
      perStep: [{ title: 'Test ergänzt', outcome: 'passed', attempts: 1 }]
    })
    expect(body).toContain('JSDoc ergänzen')
    expect(body).toContain('PASS')
    expect(body).toContain('✓ Test ergänzt')
    expect(body).toContain('Kein Auto-Merge')
  })
})

describe('FP.4: parseReportStep / reportPathViolations', () => {
  it('parseReportStep: REPORT:-Präfix (case-insensitiv) → isReport + bereinigter Text', () => {
    expect(parseReportStep('REPORT: Analysiere den Build-Fehler')).toEqual({ isReport: true, step: 'Analysiere den Build-Fehler' })
    expect(parseReportStep('report:   kleingeschrieben')).toEqual({ isReport: true, step: 'kleingeschrieben' })
    expect(parseReportStep('  REPORT :  mit Spaces ')).toEqual({ isReport: true, step: 'mit Spaces' })
  })
  it('parseReportStep: normaler Schritt → kein Report', () => {
    expect(parseReportStep('Füge JSDoc zu foo.ts hinzu')).toEqual({ isReport: false, step: 'Füge JSDoc zu foo.ts hinzu' })
  })
  it('parseReportStep: REPORT: ohne Inhalt → kein Report', () => {
    expect(parseReportStep('REPORT:')).toEqual({ isReport: false, step: 'REPORT:' })
    expect(parseReportStep('REPORT:   ')).toEqual({ isReport: false, step: 'REPORT:' })
  })

  it('reportPathViolations: nur .steer-notes/ → keine Verstöße', () => {
    expect(reportPathViolations([`${REPORT_DIR}/1-befund.md`, `${REPORT_DIR}/sub/x.md`])).toEqual([])
    expect(reportPathViolations([REPORT_DIR])).toEqual([]) // der Ordner selbst
  })
  it('reportPathViolations: Code/anderes → Verstoß gemeldet', () => {
    expect(reportPathViolations([`${REPORT_DIR}/a.md`, 'src/x.ts', 'README.md'])).toEqual(['src/x.ts', 'README.md'])
  })
  it('reportPathViolations: normalisiert Backslashes + führendes ./', () => {
    expect(reportPathViolations([`./${REPORT_DIR}/a.md`, `${REPORT_DIR}\\b.md`])).toEqual([])
    expect(reportPathViolations(['.steer-notesX/evil.ts'])).toEqual(['.steer-notesX/evil.ts']) // kein Präfix-Trick
  })
})

describe('FP.2: buildDeciderPrompt (adaptiv GUI vs. Fremd-Projekt)', () => {
  const emptyProfile = { languages: [], frameworks: [], manifest: '', gateHints: [] }

  it('GUI-Modus: GUI-Checkliste + npm-Gate + Engine-Verbote + DONE', () => {
    const p = buildDeciderPrompt({ isGui: true, profile: null, status: '(sauber)' })
    expect(p).toContain('src/shared') // GUI-spezifische Checkliste
    expect(p).toContain('npm run test:ui') // GUI-Gate
    expect(p).toContain('selfsteer*') // Engine-Schutzpfade nur im GUI-Modus
    expect(p).toContain('DONE')
    expect(p).toContain('Arbeitsbaum: (sauber)')
    expect(p).not.toContain('Projekt-Stack') // keine Stack-Zeile für die GUI
  })

  it('Fremd-Modus (Python/pytest): generische Checkliste + Profil-Gate + Stack, KEINE GUI-Pfade', () => {
    const profile = { languages: ['Python'], frameworks: [], manifest: 'pyproject.toml', gateHints: ['pytest'] }
    const p = buildDeciderPrompt({ isGui: false, profile, status: '(sauber)' })
    expect(p).toContain('Docstring') // generische Checkliste
    expect(p).toContain('pytest') // Gate aus Profil-Hint
    expect(p).toContain('Projekt-Stack (heuristisch): Python.') // Stack-Zeile
    expect(p).toContain('DONE')
    expect(p).not.toContain('src/shared') // KEINE GUI-Checkliste
    expect(p).not.toContain('npm run test:ui') // KEIN GUI-Gate
    expect(p).not.toContain('selfsteer*') // KEINE GUI-Engine-Verbote
    expect(p).toContain('Secrets/Credentials') // universelles Sicherheitsnetz bleibt
  })

  it('Fremd-Modus ohne Profil/Gate-Hint: „kein automatischer Gate"-Hinweis', () => {
    const p = buildDeciderPrompt({ isGui: false, profile: emptyProfile, status: '(uncommittete Änderungen vorhanden)' })
    expect(p).toContain('kein automatischer Gate')
    expect(p).toContain('Arbeitsbaum: (uncommittete Änderungen vorhanden)')
    expect(p).not.toContain('Projekt-Stack') // leeres Profil → keine Stack-Zeile
  })

  it('Sprint C: triedGoals → „BEREITS PROBIERT"-Block; ohne → kein Block', () => {
    const tried = formatTriedGoals([{ goal: 'Foo testen', outcome: 'gatefail' }])
    const withTried = buildDeciderPrompt({ isGui: true, profile: null, status: '(sauber)', triedGoals: tried })
    expect(withTried).toContain('BEREITS PROBIERT')
    expect(withTried).toContain('Foo testen → Gate rot')
    const without = buildDeciderPrompt({ isGui: true, profile: null, status: '(sauber)' })
    expect(without).not.toContain('BEREITS PROBIERT')
  })
})

describe('formatTriedGoals (Sprint C)', () => {
  it('listet Ziel → lesbarer Ausgang; dedupe nach Ziel (erster gewinnt); leer → ""', () => {
    expect(formatTriedGoals([])).toBe('')
    const out = formatTriedGoals([
      { goal: 'A', outcome: 'awaiting-review' },
      { goal: 'a', outcome: 'discarded' }, // Dublette (case-insensitiv) → ignoriert
      { goal: '  ', outcome: 'applied' }, // leer → übersprungen
      { goal: 'B', outcome: 'unbekannt' } // unbekannter Ausgang → roh
    ])
    expect(out).toBe('- A → wartet auf Review\n- B → unbekannt')
  })

  it('kappt auf max', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ goal: `g${i}`, outcome: 'discarded' }))
    expect(formatTriedGoals(many, 3).split('\n').length).toBe(3)
  })
})

describe('deriveGateSteps (7.23 — Gate aus package.json)', () => {
  it('verify + build → beide Schritte', () => {
    expect(deriveGateSteps('{"scripts":{"verify":"x","build":"y"}}')).toEqual([['run', 'verify'], ['run', 'build']])
  })
  it('7.24: gate:eval kommt NACH build (Eval-Suite läuft auf dem Build)', () => {
    expect(deriveGateSteps('{"scripts":{"verify":"x","build":"y","gate:eval":"z"}}')).toEqual([
      ['run', 'verify'],
      ['run', 'build'],
      ['run', 'gate:eval']
    ])
    // gate:eval allein (ohne verify/build) ist auch erlaubt
    expect(deriveGateSteps('{"scripts":{"gate:eval":"z"}}')).toEqual([['run', 'gate:eval']])
  })
  it('nur verify / nur build', () => {
    expect(deriveGateSteps('{"scripts":{"verify":"x"}}')).toEqual([['run', 'verify']])
    expect(deriveGateSteps('{"scripts":{"build":"y"}}')).toEqual([['run', 'build']])
  })
  it('kein Skript / keine scripts / kaputtes JSON → []', () => {
    expect(deriveGateSteps('{"scripts":{"test":"z"}}')).toEqual([])
    expect(deriveGateSteps('{"name":"x"}')).toEqual([])
    expect(deriveGateSteps('{kaputt')).toEqual([])
    expect(deriveGateSteps('')).toEqual([])
  })
  it('leerer Skript-String zählt nicht', () => {
    expect(deriveGateSteps('{"scripts":{"verify":"  "}}')).toEqual([])
  })
})

describe('repoToplevel / currentBranch (7.23 — Temp-Git)', () => {
  let dir = ''
  const g = (d: string, args: string[]): void => void spawnSync('git', ['-C', d, ...args], { encoding: 'utf8' })
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })
  it('toplevel von einem Unterordner = Repo-Wurzel; currentBranch = umbenannter Branch', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-top-'))
    g(dir, ['init']); g(dir, ['config', 'user.email', 't@e.st']); g(dir, ['config', 'user.name', 'T'])
    fs.writeFileSync(path.join(dir, 'a.txt'), 'x')
    g(dir, ['add', '-A']); g(dir, ['commit', '-m', 'init']); g(dir, ['branch', '-M', 'master'])
    const sub = path.join(dir, 'src')
    fs.mkdirSync(sub)
    // toplevel aus dem Unterordner == toplevel aus der Wurzel. BEIDE über git vergleichen (nicht gegen
    // os.tmpdir): auf Windows-CI liefert os.tmpdir den 8.3-Kurznamen (RUNNER~1), git den Langnamen
    // (runneradmin) — derselbe Funktionsweg hält die Pfadform konsistent (plattformunabhängig).
    expect(repoToplevel(sub)).not.toBeNull()
    expect(repoToplevel(sub)).toBe(repoToplevel(dir))
    expect(currentBranch(dir)).toBe('master') // nicht hart „main"
  })
  it('kein Git-Repo → toplevel null; currentBranch Fallback main', () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-plain-'))
    try {
      expect(repoToplevel(plain)).toBeNull()
      expect(currentBranch(plain)).toBe('main')
    } finally {
      fs.rmSync(plain, { recursive: true, force: true })
    }
  })
})

describe('isClean (Temp-Git-Repo)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('untracked Dateien ignoriert (Auto-Stub blockt nicht); getrackte Änderung blockiert', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    const g = (args: string[]): void => void spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
    g(['init']); g(['config', 'user.email', 't@e.st']); g(['config', 'user.name', 'Test'])
    expect(isClean(dir)).toBe(true)
    // untracked (wie ein vault/daily-Stub) → weiterhin clean (wird ignoriert)
    fs.writeFileSync(path.join(dir, 'stub.md'), 'auto')
    expect(isClean(dir)).toBe(true)
    // committen, dann modifizieren → getrackte Änderung blockiert
    g(['add', '-A']); g(['commit', '-m', 'init'])
    expect(isClean(dir)).toBe(true)
    fs.writeFileSync(path.join(dir, 'stub.md'), 'geändert')
    expect(isClean(dir)).toBe(false)
  })
})

// ─── G5: reine Auto-Lauf-/Scheduler-Funktionen ──────────────────────────────
describe('isSafeAutoGoal (G5)', () => {
  it('erlaubt renderer-/test-/doc-Ziele', () => {
    expect(isSafeAutoGoal('Tooltip im Werkzeuge-Tab ergänzen')).toBe(true)
    expect(isSafeAutoGoal('Unit-Tests für transcript.ts ergänzen')).toBe(true)
    expect(isSafeAutoGoal('Leerzustand in der Notizen-View verbessern')).toBe(true)
  })
  it('lehnt Schutzpfade/Engine/Permissions/Secrets/Build ab', () => {
    expect(isSafeAutoGoal('selfsteer.ts refactoren')).toBe(false)
    expect(isSafeAutoGoal('ipc.ts handler umbauen')).toBe(false)
    expect(isSafeAutoGoal('platform.ts anpassen')).toBe(false)
    expect(isSafeAutoGoal('package.json bump')).toBe(false)
    expect(isSafeAutoGoal('.env auslesen')).toBe(false)
    expect(isSafeAutoGoal('Permission-Flow ändern')).toBe(false)
    expect(isSafeAutoGoal('Auto-Merge erlauben')).toBe(false)
    expect(isSafeAutoGoal('SDK-Aufruf optimieren')).toBe(false)
  })
  it('leer/kein String → false', () => {
    expect(isSafeAutoGoal('')).toBe(false)
    expect(isSafeAutoGoal('   ')).toBe(false)
    expect(isSafeAutoGoal(null)).toBe(false)
    expect(isSafeAutoGoal(42)).toBe(false)
  })
})

describe('autoLoopDispositionAfterGoal (G5)', () => {
  it('completed>0 → keep-branch, sonst discard; NIE merge', () => {
    expect(autoLoopDispositionAfterGoal({ completed: 2 })).toBe('keep-branch')
    expect(autoLoopDispositionAfterGoal({ completed: 1 })).toBe('keep-branch')
    expect(autoLoopDispositionAfterGoal({ completed: 0 })).toBe('discard')
  })
})

describe('autoLoopContinue (G5)', () => {
  const base = { stopped: false, deadline: undefined as number | undefined, goalsDone: 0, maxGoals: 3, lastGoalWasDone: false }
  it('Happy Path → weiter', () => {
    expect(autoLoopContinue(base, 1000)).toBe(true)
  })
  it('Stop-Bedingungen je einzeln → false', () => {
    expect(autoLoopContinue({ ...base, stopped: true }, 1000)).toBe(false)
    expect(autoLoopContinue({ ...base, deadline: 500 }, 1000)).toBe(false) // Budget erschöpft
    expect(autoLoopContinue({ ...base, goalsDone: 3 }, 1000)).toBe(false) // maxGoals erreicht
    expect(autoLoopContinue({ ...base, lastGoalWasDone: true }, 1000)).toBe(false) // Decider: DONE
    expect(autoLoopContinue({ ...base, missionComplete: true }, 1000)).toBe(false) // Sprint C: Mission abgeschlossen
  })
})

describe('normalizeSchedule (G5)', () => {
  it('kaputt/leer → sichere Defaults', () => {
    const d = normalizeSchedule(null)
    expect(d).toEqual({ enabled: false, intervalMinutes: 60, timeBudgetMinutes: 30, maxGoals: 3, lastRun: null })
  })
  it('clamped: zu klein/zu groß', () => {
    const c = normalizeSchedule({ enabled: true, intervalMinutes: 1, timeBudgetMinutes: 9999, maxGoals: 999, lastRun: 123 })
    expect(c.intervalMinutes).toBe(5)
    expect(c.timeBudgetMinutes).toBe(240)
    expect(c.maxGoals).toBe(20)
    expect(c.enabled).toBe(true)
    expect(c.lastRun).toBe(123)
  })
})

describe('isScheduleDue (G5)', () => {
  const cfg = { enabled: true, intervalMinutes: 60, timeBudgetMinutes: 30, maxGoals: 3, lastRun: null }
  it('deaktiviert → nie fällig', () => {
    expect(isScheduleDue({ ...cfg, enabled: false }, 1_000_000)).toBe(false)
  })
  it('nie gelaufen + aktiviert → fällig', () => {
    expect(isScheduleDue(cfg, 1_000_000)).toBe(true)
  })
  it('vor/nach Intervall', () => {
    const last = 1_000_000
    expect(isScheduleDue({ ...cfg, lastRun: last }, last + 59 * 60_000)).toBe(false)
    expect(isScheduleDue({ ...cfg, lastRun: last }, last + 60 * 60_000)).toBe(true)
  })
})

describe('anyProtectedPath (Review-Bahn: Risiko-Annotation aus Datei-Listen)', () => {
  it('Schutzliste, .env-Substring, tsconfig*, auch verschachtelt — sonst false', () => {
    expect(anyProtectedPath(['src/renderer/src/App.tsx', 'vault/index.md'])).toBe(false)
    expect(anyProtectedPath(['src/main/ipc.ts'])).toBe(true) // PROTECTED_PATHS
    expect(anyProtectedPath(['sub/dir/package.json'])).toBe(true) // endsWith('/…')
    expect(anyProtectedPath(['config/.env.local'])).toBe(true) // .env-Substring
    expect(anyProtectedPath(['tsconfig.web.json'])).toBe(true) // tsconfig*
    expect(anyProtectedPath([])).toBe(false)
  })
})
