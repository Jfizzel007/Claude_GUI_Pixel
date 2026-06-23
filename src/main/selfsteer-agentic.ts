// 7.25b: Der autonome Self-Steering-Loop (G5.5) als **electron-freie** Funktion — extrahiert aus ipc.ts,
// damit ihn sowohl der GUI-Handler ALS AUCH ein Headless-CLI (Schritt 2) über DIESELBE geprüfte Logik fahren
// („eine Wahrheit"). Keine Electron-/IPC-/Modul-State-Kopplung: Fortschritt geht über `onEvent` (statt
// sendSelfSteer), Gehirn-Kontext + Agenten + Tool-Gating werden injiziert; der Loop fasst weder `selfSteer`
// noch den Zustandsautomaten an — er gibt ein `AgenticOutcome` zurück, das der Aufrufer anwendet/finalisiert.
import * as selfsteer from './selfsteer'
import { runQuery } from './agent'
import { createSteerMcp } from './steer-tools'
import type { CanUseTool } from '@anthropic-ai/claude-agent-sdk'
import type { SelfSteerEvent, SelfSteerStepRecord } from '../shared/agent'

// Tool-Gating der Self-Steering-Rollen — EINE Quelle der Wahrheit für GUI (ipc.ts) UND Headless-CLI:
// Read-only-Rollen (Decider/Reviewer/Planner/Judge) bekommen nie Write/Edit/Shell; der Builder darf
// Write/Edit im Worktree, aber KEIN Bash (läuft unbeaufsichtigt unter bypassPermissions → kein Shell).
export const READ_ONLY_DISABLED: readonly string[] = ['Write', 'Edit', 'Bash']
export const BUILDER_DISABLED: readonly string[] = ['Bash']

/** Was runQuery als Agent-Definition braucht (System-Prompt + optionales Modell). */
type AgentDef = { systemPrompt: string; model?: string }
/** Abbruch-Steuerung des Laufs (vom Aufrufer besessen). */
export interface AgenticSession {
  abort: AbortController
  stopped: boolean
}

export interface RunAgenticLoopOpts {
  repo: string // Ziel-Repo (Live)
  worktreeDir: string // isolierter Worktree
  branch: string // Self-Steer-Branch
  baseBranch: string // Basis (main/master/…)
  goal: string
  core: string // app-brain-Kern (Builder; Decider-Fallback)
  reviewerBrain: string // Gehirn-Kontext für den Reviewer (Lessons-Karten, 7.21)
  deciderBrain?: string // Decider: Kern + Gehirn-KARTE, audience='autonomous' (keine Read-Einladung). Fehlt → core
  builder?: AgentDef | null
  reviewer?: AgentDef | null
  decider?: AgentDef | null
  builderDisabled: readonly string[] // BUILDER_DISABLED (kein Shell)
  readOnlyDisabled: readonly string[] // READ_ONLY_DISABLED (Decider/Reviewer: read-only)
  session: AgenticSession
  onEvent: (e: SelfSteerEvent) => void // Fortschritt (ersetzt sendSelfSteer)
  maxSteps?: number // Default 8
  maxCorrections?: number // Default 1
  deadline?: number // 7.25b: absoluter Zeitstempel (ms) — danach hält der Loop ZWISCHEN Schritten; undefined = kein Limit
  customGate?: string | null // CG: Gate-Befehl für Nicht-npm-Fremd-Projekte (an runGate durchgereicht; CLI: undefined)
  probeCommand?: string | null // Builder-Exec Stufe 1: read-only Probe-Befehl für run_probe (selbst-Verifikation)
  priorDone?: string[] // Sprint B: über Sessions hinweg bereits Erledigtes (Mission-Ledger) → Decider sieht es als „BEREITS ERLEDIGT"
}

export interface AgenticOutcome {
  completed: number
  perStep: SelfSteerStepRecord[]
  stoppedAt?: number
  reason?: string
  lastGoodRef: string // verifizierter Stand (Branch wird darauf zurückgesetzt)
  gateOk?: boolean // letztes Gate-Ergebnis (für Verlauf-Outcome)
  gated?: boolean // lief ein echtes Gate? (7.23: kein Gate → kein Auto-Apply)
  verdict?: 'pass' | 'fail' | 'unknown'
  reviewNote?: string // letzter vollständiger Reviewer-Text des Laufs (für Audit/Anzeige)
}

/**
 * Fährt den autonomen Loop: Decider → Builder → Gate → Reviewer → 1× Korrektur, bis Ziel/`maxSteps`.
 * Verifizierte Schritte werden committet, gescheiterte verworfen (`resetHard` auf den letzten guten Stand).
 * Reine Orchestrierung; Worktree-Vorbereitung + Finalisieren (resetHard/discard/apply) macht der Aufrufer.
 */
export async function runAgenticLoop(o: RunAgenticLoopOpts): Promise<AgenticOutcome> {
  const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
  const wtDir = o.worktreeDir
  const MAX_STEPS = o.maxSteps ?? 8
  const MAX_CORRECTIONS = o.maxCorrections ?? 1

  // FP.3: eng gefasster Gate-Runner für den Builder (run_gate führt NUR den fixierten Gate-Befehl im Worktree
  // aus → Selbst-Verifikation, kein offenes Shell). best-effort: scheitert die MCP-Erstellung, läuft der Loop
  // ohne das Tool weiter (das nachgelagerte Loop-Gate bleibt das Netz).
  let steerMcp: unknown
  try {
    steerMcp = await createSteerMcp({ worktreeDir: wtDir, customGate: o.customGate ?? null, probeCommand: o.probeCommand ?? null })
  } catch {
    steerMcp = undefined
  }
  const builderMcp = steerMcp ? { steer: steerMcp } : undefined

  let completed = 0
  let lastGoodRef = selfsteer.revParseHead(wtDir)
  // Sprint B: mit dem Cross-Session-Erledigt-Stand (Mission-Ledger) starten statt bei null — so wiederholt
  // der in-Loop-Decider keine in früheren Läufen bereits verifizierten Schritte (Anti-Amnesie). Nur Prompt-
  // Kontext (`formatDoneList`); zählt NICHT als `completed` und wird nicht zurückgegeben.
  const doneTitles: string[] = [...(o.priorDone ?? [])]
  const perStep: SelfSteerStepRecord[] = []
  let decided = 0
  let stoppedAt: number | undefined
  let reason: string | undefined
  let lastGateOk: boolean | undefined
  let lastGated: boolean | undefined
  let lastVerdict: 'pass' | 'fail' | 'unknown' | undefined
  let lastReviewNote: string | undefined

  const runReviewer = async (diff: string): Promise<{ verdict: 'pass' | 'fail' | 'unknown'; note: string }> => {
    let rtext = ''
    await runQuery(
      'Du bist ein ADVERSARIALER Code-Reviewer (frischer Blick, QA = Bug-Jagd). Prüfe NUR diesen Schritt-Diff ' +
        'streng: Bugs, Regressionen, Stil-/Konventionsbrüche (CLAUDE.md), Secrets unangetastet. Lies betroffene ' +
        'Dateien (cwd). Gib ZUERST kurz die Befunde, DANN als ALLERLETZTE Zeile exakt `VERDICT: PASS` oder ' +
        '`VERDICT: FAIL`.\n\nDIFF:\n' + diff,
      {
        onEvent: (event) => {
          if (o.session.stopped) return
          if (event.kind === 'text') rtext += event.text
          o.onEvent({ kind: 'review', event })
        },
        abortController: o.session.abort,
        cwd: wtDir,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: o.readOnlyDisabled,
        agent: o.reviewer ?? undefined,
        appBrainCore: o.reviewerBrain // 7.21: Lessons-Karten → Diff gegen vergangene Fehler prüfen
      }
    )
    return { verdict: selfsteer.parseVerdict(rtext), note: rtext }
  }

  for (let iter = 0; iter < MAX_STEPS; iter++) {
    if (o.session.stopped) {
      stoppedAt = decided
      reason = 'Abgebrochen.'
      break
    }
    // 7.25b: Zeitbudget VOR dem nächsten (teuren) Schritt prüfen — nie mitten in einem Schritt abbrechen.
    if (selfsteer.budgetExhausted(o.deadline, Date.now())) {
      stoppedAt = decided
      reason = 'Zeitbudget erreicht.'
      break
    }

    // ── Decider: nächsten Schritt oder DONE (read-only) ──
    let dtext = ''
    const doneList = selfsteer.formatDoneList(doneTitles)
    const deciderPrompt =
      'Du steuerst einen AUTONOMEN Selbst-Verbesserungs-Loop dieser App (cwd = Worktree). ZIEL:\n' +
      o.goal +
      '\n\nBEREITS ERLEDIGT (verifiziert):\n' +
      doneList +
      '\n\nBISHERIGER DIFF (main..branch):\n' +
      (selfsteer.getDiff(o.repo, o.branch, o.baseBranch) || '(leer)') +
      '\n\nEntscheide den EINEN nächsten konkreten, einzeln umsetzbaren Schritt Richtung Ziel — ODER gib ' +
      'exakt `DONE` aus, wenn das Ziel vollständig erfüllt ist. Gib NUR EINE Zeile aus: entweder `DONE` ' +
      'oder den nächsten Schritt als kurze Anweisung. Wiederhole keinen erledigten Schritt. ' +
      'Ist der nächste sinnvolle Schritt eine reine ANALYSE/Diagnose (kein Code-Edit), präfixe ihn mit ' +
      '`REPORT:` — er wird als Notiz unter `.steer-notes/` festgehalten und zählt als erledigt (ohne Code-Gate).'
    await runQuery(deciderPrompt, {
      onEvent: (event) => {
        if (o.session.stopped) return
        if (event.kind === 'text') dtext += event.text
        o.onEvent({ kind: 'agent', event })
      },
      abortController: o.session.abort,
      cwd: wtDir,
      permissionMode: 'bypassPermissions',
      canUseTool: allowAll,
      disabledTools: o.readOnlyDisabled, // Decider entscheidet nur, ändert nichts
      agent: o.decider ?? undefined,
      // Decider bekommt Kern + Gehirn-KARTE (map-only, audience='autonomous' → keine „öffne per Read"-Einladung);
      // fehlt deciderBrain (alte Aufrufer), Fallback auf den reinen Kern wie bisher.
      appBrainCore: o.deciderBrain ?? o.core
    })
    if (o.session.stopped) {
      stoppedAt = decided
      reason = 'Abgebrochen.'
      break
    }
    const decision = selfsteer.parseNextStep(dtext)
    if (decision.done || !decision.step) break // Ziel erreicht (oder kein Schritt mehr)

    decided += 1
    const stepNo = decided
    // FP.4: REPORT:-Präfix → reiner Analyse-/Diagnose-Schritt (Notiz statt Code, kein Code-Gate).
    const parsedStep = selfsteer.parseReportStep(decision.step)
    const isReport = parsedStep.isReport
    const step = parsedStep.step
    const stepBase = selfsteer.revParseHead(wtDir)
    const emit = (
      phase: 'building' | 'gating' | 'reviewing' | 'passed' | 'failed',
      verdict?: 'pass' | 'fail' | 'unknown',
      attempt?: number
    ): void => o.onEvent({ kind: 'step', index: stepNo, total: 0, title: step, phase, verdict, attempt })

    let ok = false
    let verdict: 'pass' | 'fail' | 'unknown' | undefined
    let stepReviewNote: string | undefined
    let failInfo = ''
    let attemptsUsed = 0 // 7.17 Audit: Anzahl Builder-Versuche (inkl. Korrektur)

    for (let attempt = 1; attempt <= MAX_CORRECTIONS + 1 && !o.session.stopped; attempt++) {
      attemptsUsed = attempt
      // ── Builder (Erstversuch oder Korrektur) ──
      emit('building', undefined, attempt)
      const builderPrompt = isReport
        ? 'Du arbeitest im AUTONOMEN SELF-STEERING-MODUS (cwd = Worktree). Dies ist ein REPORT-Schritt: ' +
          'ANALYSIERE/dokumentiere — ändere KEINEN Code. Schreibe deine Erkenntnis als Markdown ' +
          'AUSSCHLIESSLICH nach `.steer-notes/` (z. B. `.steer-notes/' + stepNo + '-befund.md`). KEINE anderen ' +
          'Dateien anfassen. Committe NICHT.\n\nREPORT-SCHRITT:\n' + step + '\n\nGESAMTZIEL (Kontext):\n' + o.goal
        : attempt === 1
          ? 'Du arbeitest im AUTONOMEN SELF-STEERING-MODUS an deinem EIGENEN Code (Git-Worktree, cwd). ' +
            'Frühere Schritte sind committet — bau darauf auf. Mach NUR den folgenden Schritt — chirurgisch + ' +
            'minimal, im Stil der Codebase. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). Committe NICHT. ' +
            'Du kannst das Tool `mcp__steer__run_gate` aufrufen, um deine Änderung im Worktree zu VERIFIZIEREN ' +
            '(führt nur den projekteigenen Gate-Befehl aus) — prüfe damit VOR dem Abschluss, dass das Gate grün ' +
            'ist, und korrigiere bei ROT.\n\n' +
            `SCHRITT ${stepNo}:\n${step}\n\nGESAMTZIEL (Kontext):\n${o.goal}`
          : 'KORREKTUR: Dein letzter Versuch für diesen Schritt hat die Prüfung NICHT bestanden. Behebe die ' +
            'Ursache — chirurgisch, im selben Worktree (cwd). Committe NICHT.\n\nFEHLER:\n' +
            failInfo +
            `\n\nSCHRITT ${stepNo}:\n${step}`
      await runQuery(builderPrompt, {
        onEvent: (event) => {
          if (!o.session.stopped) o.onEvent({ kind: 'agent', event })
        },
        abortController: o.session.abort,
        cwd: wtDir,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: o.builderDisabled, // 7.11: Builder darf Write/Edit (Worktree), aber kein Shell
        agent: o.builder ?? undefined,
        appBrainCore: o.core,
        mcpServers: builderMcp // FP.3: nur der eng gefasste run_gate-Gate-Runner (kein offenes Shell)
      })
      if (o.session.stopped) break

      const changed = selfsteer.commitWorktree(wtDir, `self-steer step ${stepNo} (try ${attempt}): ${step.slice(0, 50)}`)

      // FP.4: Report-Schritt — Notiz statt Code, KEIN Code-Gate; Whitelist (.steer-notes/) wird erzwungen.
      // Fasst er Code/anderes an, gilt er NICHT als bestanden (post-loop verwirft via resetHard).
      if (isReport) {
        const violations = changed
          ? selfsteer.reportPathViolations(selfsteer.changedFilesSince(wtDir, stepBase))
          : []
        if (changed && violations.length === 0) {
          ok = true
          verdict = 'pass'
        } else {
          failInfo = changed
            ? 'Report-Schritt darf nur `.steer-notes/` schreiben, hat aber anderes angefasst: ' + violations.join(', ')
            : 'Report-Schritt hat keine Notiz geschrieben.'
        }
        break // Report-Schritte bekommen eine Chance (keine Korrektur-Schleife)
      }

      let gateOk: boolean | undefined
      let gateOut = ''
      if (changed) {
        // ── Gate ──
        emit('gating', undefined, attempt)
        const gate = await selfsteer.runGate(
          wtDir,
          (text) => {
            gateOut += text
            o.onEvent({ kind: 'gate', text })
          },
          o.customGate ?? null
        )
        gateOk = gate.ok
        lastGateOk = gate.ok
        lastGated = gate.gated // 7.23: kein echtes Gate → kein Auto-Apply
        if (gate.ok) {
          // ── Reviewer (Schritt-Netto-Diff seit stepBase) ──
          emit('reviewing', undefined, attempt)
          const reviewResult = await runReviewer(selfsteer.getDiffSince(wtDir, stepBase))
          verdict = reviewResult.verdict
          stepReviewNote = reviewResult.note
          lastVerdict = verdict
          lastReviewNote = reviewResult.note
        }
      }

      const action = selfsteer.classifyAttempt({ changed, gateOk, verdict })
      if (action === 'ok') {
        ok = true
        break
      }
      if (action === 'stop') {
        failInfo = 'Der Builder hat nichts geändert.'
        break // keine Änderung → nicht weiter korrigieren
      }
      // action === 'retry': Korrekturversuch — Fehlerkontext für den nächsten Builder-Lauf setzen.
      failInfo = !gateOk
        ? 'Gate (verify/build) rot:\n' + gateOut.slice(-1500)
        : `Reviewer-Verdict: ${(verdict ?? 'unknown').toUpperCase()} (Befunde im Reviewer-Log).`
    }

    if (o.session.stopped) {
      stoppedAt = stepNo
      reason = 'Abgebrochen.'
      break
    }
    if (ok) {
      emit('passed', verdict)
      perStep.push({ title: step, outcome: 'passed', verdict, attempts: attemptsUsed, reviewNote: stepReviewNote })
      doneTitles.push(step)
      lastGoodRef = selfsteer.revParseHead(wtDir)
      completed += 1
    } else {
      // Schritt nach Korrektur nicht bestanden → verwerfen; Decider entscheidet weiter.
      emit('failed', verdict)
      perStep.push({ title: step, outcome: 'failed', verdict, attempts: attemptsUsed, reviewNote: stepReviewNote })
      selfsteer.resetHard(wtDir, lastGoodRef)
    }
  }

  return {
    completed,
    perStep,
    stoppedAt,
    reason,
    lastGoodRef,
    gateOk: lastGateOk,
    gated: lastGated,
    verdict: lastVerdict,
    reviewNote: lastReviewNote
  }
}
