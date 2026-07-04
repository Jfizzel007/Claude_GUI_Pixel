import { useEffect, useRef, useState } from 'react'
import type {
  AgentEvent,
  SelfSteerEvent,
  SelfSteerHistoryEntry,
  SelfSteerTarget
} from '../../shared/agent'
import type { AutoGoalRecord, ScheduleConfig } from '../../shared/agent'
import type { ReviewQueueEntry, RunSummary } from '../../shared/selfsteer-runs'
import { buildAutoSessionRecap, buildRunReportMd, formatRunFacts, formatUsage, runOutcomeMeta, summarizeRuns } from '../../shared/selfsteer-runs'
import { DiffView } from './DiffView'

type Phase =
  | 'idle'
  | 'running'
  | 'nochange'
  | 'gating'
  | 'gatefail'
  | 'reviewing'
  | 'review'
  | 'applied'
  | 'discarded'
  | 'planning' // G5.4: Planner zerlegt das Ziel
  | 'planreview' // G5.4: Schrittliste wartet auf Freigabe
  | 'looping' // G5.4: Schritte werden abgearbeitet

type Verdict = 'pass' | 'fail' | 'unknown'
type StepPhase = 'pending' | 'building' | 'gating' | 'reviewing' | 'passed' | 'failed'

interface LogItem {
  kind: 'text' | 'tool'
  text: string
}

/** G5.4: Schritt-Status → Symbol/CSS. */
const STEP_ICON: Record<StepPhase, { icon: string; cls: string }> = {
  pending: { icon: '○', cls: 'selfsteer__step--pending' },
  building: { icon: '⏳', cls: 'selfsteer__step--active' },
  gating: { icon: '⚙', cls: 'selfsteer__step--active' },
  reviewing: { icon: '🔍', cls: 'selfsteer__step--active' },
  passed: { icon: '✓', cls: 'selfsteer__ok' },
  failed: { icon: '✖', cls: 'selfsteer__fail' }
}

/** Verlauf-Outcome → Symbol/Label/CSS-Klasse. */
const OUTCOME: Record<SelfSteerHistoryEntry['outcome'], { icon: string; label: string; cls: string }> = {
  applied: { icon: '✓', label: 'übernommen', cls: 'selfsteer__ok' },
  discarded: { icon: '↩', label: 'verworfen', cls: '' },
  gatefail: { icon: '✖', label: 'Gate rot', cls: 'selfsteer__fail' },
  pr: { icon: '⇡', label: 'PR (Branch)', cls: 'selfsteer__ok' }
}

/** Reviewer-Verdict → Badge. */
const VERDICT_BADGE: Record<Verdict, { text: string; cls: string }> = {
  pass: { text: '✓ Reviewer: PASS', cls: 'selfsteer__ok' },
  fail: { text: '✖ Reviewer: FAIL', cls: 'selfsteer__fail' },
  unknown: { text: 'Reviewer: kein klares Urteil', cls: '' }
}

/** Kurzer Input-Hinweis für eine Tool-Zeile (Dateipfad oder Befehl). */
function toolHint(input: unknown): string {
  if (input && typeof input === 'object') {
    const o = input as Record<string, unknown>
    const p = o.file_path ?? o.path
    if (typeof p === 'string') return p.split(/[\\/]/).pop() ?? p
    if (typeof o.command === 'string') return o.command.slice(0, 50)
  }
  return ''
}

/**
 * Self-Steering (G5.1): die App ändert ihren EIGENEN Code in einem isolierten Git-Worktree.
 * Ablauf: Aufgabe → Builder editiert → Gate (verify+build) → Diff → deine Freigabe → auf `main` mergen
 * + pushen → Neustart. `main` bleibt bis zur Freigabe unberührt; Verwerfen = voller Rollback.
 */
export function SelfSteerView(): JSX.Element {
  const [task, setTask] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [items, setItems] = useState<LogItem[]>([])
  const [reviewItems, setReviewItems] = useState<LogItem[]>([])
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [gateOut, setGateOut] = useState('')
  const [diff, setDiff] = useState('')
  const [message, setMessage] = useState('')
  const [pushed, setPushed] = useState(false)
  const [history, setHistory] = useState<SelfSteerHistoryEntry[]>([])
  const [expanded, setExpanded] = useState<number | null>(null) // 7.17: aufgeklappter Verlauf-Eintrag
  const [runs, setRuns] = useState<RunSummary[]>([]) // 7.27c: Headless-Audits (Nachtläufe)
  const [runOpen, setRunOpen] = useState<number | null>(null) // 7.27c: aufgeklappter Nachtlauf
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueEntry[]>([]) // Sprint E: awaiting-review-Läufe, risiko-annotiert + vorsortiert
  const [queueOpen, setQueueOpen] = useState<number | null>(null) // Sprint E: aufgeklappter Queue-Eintrag
  const [applyingRun, setApplyingRun] = useState<string | null>(null) // Sprint E: Branch, der gerade angewandt wird
  const [queueMsg, setQueueMsg] = useState('') // Sprint E: Status/Fehler der letzten Anwende-Aktion
  const [forceBranch, setForceBranch] = useState<string | null>(null) // Sprint E: Branch mit Schutzpfad-Bestätigung offen
  const [previewBranch, setPreviewBranch] = useState<string | null>(null) // Vision-Slice 2: Branch, dessen Vorschau gerade rendert
  const [previews, setPreviews] = useState<
    Record<string, { shots: { name: string; dataUrl: string }[]; vision?: { verdict: string; text: string }; err?: string }>
  >({})
  const [narratives, setNarratives] = useState<Record<string, string>>({}) // 7.27c/2: Erzählung je eventsFile
  const [narrating, setNarrating] = useState<string | null>(null) // 7.27c/2: welcher Lauf wird gerade erzählt
  const [copied, setCopied] = useState<string | null>(null) // Quick-Win: zuletzt geklickter „Lauf kopieren"-Button
  const [target, setTarget] = useState<SelfSteerTarget | null>(null) // 7.23: Ziel-Repo (Projekt vs. GUI)
  const [advising, setAdvising] = useState(false) // 7.25: Vorschlags-Modus läuft (read-only Berater)
  // G5.2: autonomer Auto-Loop (Decider wählt Ziele, no-merge, live).
  const [autoRunning, setAutoRunning] = useState(false)
  const [autoCurrentGoal, setAutoCurrentGoal] = useState<{ index: number; goal: string } | null>(null)
  const [autoResult, setAutoResult] = useState<AutoGoalRecord[] | null>(null)
  const [autoMaxGoals, setAutoMaxGoals] = useState(3)
  const [autoMinutes, setAutoMinutes] = useState(30)
  // G5.3: Zeitplan (persistent in userData) — Heartbeat in App.tsx tickt nur bei offener App.
  const [schedule, setSchedule] = useState<ScheduleConfig | null>(null)
  // CG: Custom-Gate-Befehl des aktiven Repos (Nicht-npm-Fremd-Projekte). '' = keiner.
  const [gateCmd, setGateCmd] = useState('')
  const [gateSaved, setGateSaved] = useState(false)
  // Builder-Exec Stufe 1: read-only Probe-Befehl des aktiven Repos ('' = keiner).
  const [probeCmd, setProbeCmd] = useState('')
  const [probeSaved, setProbeSaved] = useState(false)
  // FP.7: Apply-Modus des aktiven Repos — 'merge' (Default) oder 'pr' (Branch pushen + Draft-PR, main unberührt).
  const [applyMode, setApplyMode] = useState<'merge' | 'pr'>('merge')
  // Sprint D: selten genutzte Konfiguration (Gate-/Probe-Befehl, Apply-Modus, Zeitplan) progressiv
  // ausblenden ("⚙ Erweitert") — der Primär-Pfad bleibt aufgeräumt. Auto-aufklappen, wenn etwas gesetzt ist.
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const didAutoExpand = useRef(false)
  // G5.4: Mehrschritt-Loop (Ziel → Plan → Schritte).
  const [mode, setMode] = useState<'single' | 'loop'>(() =>
    localStorage.getItem('cgp-selfsteer-mode') === 'loop' ? 'loop' : 'single'
  )
  const [goal, setGoal] = useState('')
  const [steps, setSteps] = useState<string[]>([])
  const [stepStatus, setStepStatus] = useState<StepPhase[]>([])
  const [stepAttempts, setStepAttempts] = useState<number[]>([]) // G5.5: Korrektur-Versuch je Schritt
  // G5.5: Autonom (agentischer Loop + Selbstkorrektur)
  const [agentic, setAgentic] = useState<boolean>(
    () => localStorage.getItem('cgp-selfsteer-agentic') === '1'
  )
  // G5.3: Auto-Anwenden (Opt-in). Ref spiegelt den State → Kill-Switch wirkt auch mitten im Lauf.
  const [autoApply, setAutoApply] = useState<boolean>(
    () => localStorage.getItem('cgp-selfsteer-autoapply') === '1'
  )
  const autoApplyRef = useRef(autoApply)
  const [autoApplying, setAutoApplying] = useState(false) // Auto-Anwenden gerade in flight
  const [autoApplied, setAutoApplied] = useState(false) // wurde dieser Lauf automatisch übernommen?
  const [countdown, setCountdown] = useState<number | null>(null) // Neustart-Countdown (s)
  const countdownRef = useRef<number | null>(null)
  const gateRef = useRef<HTMLPreElement>(null)

  async function loadHistory(): Promise<void> {
    setHistory(await window.api.selfsteer.history())
  }

  // 7.27c: Headless-Audits (Nachtläufe) laden — getrennt vom In-App-Verlauf.
  async function loadRuns(): Promise<void> {
    setRuns(await window.api.selfsteer.runs())
  }

  // Sprint E: Review-Queue laden — Auto-Läufe, die auf eine Anwende-Entscheidung warten (Branch existiert noch).
  async function loadReviewQueue(): Promise<void> {
    setReviewQueue(await window.api.selfsteer.reviewQueue())
  }

  // Vision-Slice 2: On-Demand-Screenshots des Branch-Stands holen (baut den Branch, schießt, räumt auf — ein
  // paar Sekunden). Best-effort: Fehler landen als `err` im Ergebnis und werden im Eintrag angezeigt.
  async function loadPreview(run: RunSummary, vision = false): Promise<void> {
    if (!run.branch) return
    const branch = run.branch
    setPreviewBranch(branch)
    try {
      const res = await window.api.selfsteer.preview({ repo: run.repo, branch, goal: run.goal }, vision)
      setPreviews((p) => ({ ...p, [branch]: res }))
    } finally {
      setPreviewBranch(null)
    }
  }

  // Sprint E: einen verifizierten Queue-Branch ANWENDEN (Branch-only-Merge + Push, gleiche Leitplanken wie
  // der manuelle Apply). Bewusst pro Eintrag. Berührt er Schutzpfade → erst Bestätigung (force) einholen.
  async function applyReviewRun(run: RunSummary, force = false): Promise<void> {
    if (!run.branch) return
    setApplyingRun(run.branch)
    setQueueMsg('')
    if (force) setForceBranch(null)
    try {
      const res = await window.api.selfsteer.applyRun(
        { repo: run.repo, branch: run.branch, baseBranch: run.baseBranch, goal: run.goal },
        force
      )
      if (res.status === 'applied') {
        // Self-Edit-Affordance: sagen, ob die Änderung sofort (Ctrl+R) oder erst nach Neustart wirkt.
        const hint =
          res.restart === 'restart'
            ? ' — ⚠ Neustart nötig (Hauptprozess/Build geändert)'
            : res.restart === 'reload'
              ? ' — Ctrl+R reicht (nur Renderer)'
              : ''
        setQueueMsg(`✓ Angewandt${res.pushed ? ' + gepusht' : ' (Push fehlgeschlagen)'}: ${run.goal}${hint}`)
        setForceBranch(null)
        await loadReviewQueue() // angewandter Branch ist gelöscht → fällt aus der Queue
        await loadHistory() // erscheint jetzt im Verlauf (mit „Rückgängig")
      } else if (res.status === 'blocked' && res.forceable) {
        setForceBranch(run.branch ?? null) // Schutzpfade → bewusste Bestätigung anbieten
        setQueueMsg(`⚠ ${res.reason}`)
      } else if (res.status === 'blocked') {
        setQueueMsg(`⛔ ${res.reason}`)
      } else if (res.status === 'error') {
        setQueueMsg(`Fehler: ${res.message}`)
      }
    } finally {
      setApplyingRun(null)
    }
  }

  // Quick-Win: einen Lauf als Markdown in die Zwischenablage kopieren (statt Screenshot → leichter teilbar).
  async function copyText(key: string, md: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(md)
      setCopied(key)
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500)
    } catch {
      /* Clipboard nicht verfügbar — still ignorieren */
    }
  }
  function copyLiveRun(): void {
    void copyText(
      'live',
      buildRunReportMd({
        goal,
        steps,
        stepStatus,
        gateOut,
        verdict,
        reviewNote: reviewItems.map((it) => it.text).join('\n').trim() || undefined,
        builder: items.map((it) => it.text).join('\n').trim() || undefined,
        diff
      })
    )
  }
  function copyHistory(h: SelfSteerHistoryEntry, key: string): void {
    void copyText(
      key,
      buildRunReportMd({ goal: h.task, outcome: h.outcome, perStep: h.perStep, verdict: h.verdict, reviewNote: h.reviewNote, diff: h.diffSnapshot })
    )
  }
  function copyRunSummary(r: RunSummary, key: string): void {
    void copyText(
      key,
      buildRunReportMd({ goal: r.goal, outcome: r.outcome, perStep: r.perStep, verdict: r.verdict, reviewNote: r.reviewNote, diff: r.diffStat })
    )
  }

  // 7.27c/2: einen Nachtlauf per Sonnet erzählen lassen (On-Demand, kostenlos sonst). '' = trivial/Slot belegt.
  async function narrateRun(eventsFile: string): Promise<void> {
    if (narrating) return
    setNarrating(eventsFile)
    try {
      const text = await window.api.recap.selfsteer(eventsFile)
      setNarratives((m) => ({ ...m, [eventsFile]: text }))
    } finally {
      setNarrating(null)
    }
  }

  function toggleAutoApply(): void {
    setAutoApply((v) => {
      const nv = !v
      autoApplyRef.current = nv
      localStorage.setItem('cgp-selfsteer-autoapply', nv ? '1' : '0')
      return nv
    })
  }

  function cancelCountdown(): void {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current)
      countdownRef.current = null
    }
    setCountdown(null)
  }

  function startCountdown(): void {
    setCountdown(5)
    countdownRef.current = window.setInterval(() => {
      setCountdown((c) => {
        if (c === null || c <= 1) {
          if (countdownRef.current !== null) {
            window.clearInterval(countdownRef.current)
            countdownRef.current = null
          }
          return 0
        }
        return c - 1
      })
    }, 1000)
  }

  // Countdown bei 0 → Neustart. Intervall auf Unmount aufräumen.
  useEffect(() => {
    if (countdown === 0) void window.api.selfsteer.restart()
  }, [countdown])
  useEffect(() => {
    return () => {
      if (countdownRef.current !== null) window.clearInterval(countdownRef.current)
    }
  }, [])

  // Live-Events des Laufs (Builder-/Reviewer-Stream + Gate-Ausgabe). Verlauf + Ziel-Repo initial laden.
  useEffect(() => {
    void loadHistory()
    void loadRuns() // 7.27c: Nachtläufe (Headless-Audits)
    void loadReviewQueue() // Sprint E: Mission-Review-Queue (awaiting-review-Branches)
    void window.api.selfsteer.target().then(setTarget) // 7.23: welches Repo ist Ziel?
    void window.api.selfsteer.scheduleGet().then(setSchedule) // G5.3: Zeitplan-Konfig laden
    void window.api.selfsteer.gateConfigGet().then(setGateCmd) // CG: Custom-Gate-Befehl laden
    void window.api.selfsteer.probeConfigGet().then(setProbeCmd) // Builder-Exec Stufe 1: Probe-Befehl laden
    void window.api.selfsteer.applyModeGet().then(setApplyMode) // FP.7: Apply-Modus laden
    return window.api.selfsteer.onEvent((e: SelfSteerEvent) => {
      if (e.kind === 'agent') {
        reduceEvent(setItems, e.event)
      } else if (e.kind === 'review') {
        reduceEvent(setReviewItems, e.event)
      } else if (e.kind === 'gate') {
        setGateOut((s) => s + e.text)
      } else if (e.kind === 'step') {
        // G5.4/G5.5: Schritt-Tracker. Titel kommt im Event mit → agentischer Loop baut die Liste dynamisch.
        setSteps((prev) => {
          if (prev[e.index - 1] === e.title) return prev
          const next = [...prev]
          next[e.index - 1] = e.title
          return next
        })
        setStepStatus((prev) => {
          const next = [...prev]
          next[e.index - 1] = e.phase
          return next
        })
        if (e.attempt) {
          setStepAttempts((prev) => {
            const next = [...prev]
            next[e.index - 1] = e.attempt as number
            return next
          })
        }
        if (e.phase === 'building') {
          setItems([])
          setGateOut('')
          setReviewItems([])
          setVerdict(null)
        }
        if (e.verdict) setVerdict(e.verdict)
      } else if (e.kind === 'autoGoal') {
        // G5.2: der Auto-Loop hat autonom das nächste Ziel gewählt → Live-Anzeige + Schritt-Tracker leeren.
        setAutoCurrentGoal({ index: e.index, goal: e.goal })
        setSteps([])
        setStepStatus([])
      } else if (e.kind === 'autoSession') {
        // G5.3: Lebenszyklus — so zeigt die Live-Anzeige auch vom Scheduler ausgelöste Läufe (nicht nur manuell).
        if (e.running) {
          setAutoRunning(true)
          setAutoResult(null)
          setAutoCurrentGoal(null)
        } else {
          setAutoRunning(false)
          setAutoCurrentGoal(null)
          if (e.goals) setAutoResult(e.goals)
          void loadHistory()
          void loadRuns()
        }
      }
    })
  }, [])

  useEffect(() => {
    if (gateRef.current) gateRef.current.scrollTop = gateRef.current.scrollHeight
  }, [gateOut])

  function reduceEvent(
    setter: React.Dispatch<React.SetStateAction<LogItem[]>>,
    event: AgentEvent
  ): void {
    if (event.kind === 'text') {
      setter((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.kind === 'text') {
          return [...prev.slice(0, -1), { kind: 'text', text: last.text + event.text }]
        }
        return [...prev, { kind: 'text', text: event.text }]
      })
    } else if (event.kind === 'tool_use') {
      const hint = toolHint(event.tool.input)
      setter((prev) => [...prev, { kind: 'tool', text: `🔧 ${event.tool.name}${hint ? ' · ' + hint : ''}` }])
    }
  }

  const busy =
    autoRunning || // G5.2: während der Auto-Session sind manuelle Starts gesperrt (Handler blocken ohnehin)
    phase === 'running' ||
    phase === 'gating' ||
    phase === 'reviewing' ||
    phase === 'planning' ||
    phase === 'looping'

  function switchMode(m: 'single' | 'loop'): void {
    if (busy || m === mode) return
    localStorage.setItem('cgp-selfsteer-mode', m)
    setMode(m)
    reset()
  }

  // G5.4: Ziel → Planner → Schrittliste (zur Freigabe).
  async function createPlan(): Promise<void> {
    if (!goal.trim() || busy) return
    setItems([])
    setGateOut('')
    setReviewItems([])
    setVerdict(null)
    setDiff('')
    setMessage('')
    setSteps([])
    setStepStatus([])
    setPhase('planning')
    const r = await window.api.selfsteer.plan(goal)
    if (r.steps.length === 0) {
      setMessage('Der Planner hat keine Schritte geliefert — Ziel konkreter formulieren?')
      setPhase('idle')
      return
    }
    setSteps(r.steps)
    setPhase('planreview')
  }

  // G5.4: freigegebene Schritte sequentiell abarbeiten (Builder→Gate→Reviewer je Schritt, ein Branch).
  async function runLoop(): Promise<void> {
    if (steps.length === 0 || busy) return
    setItems([])
    setGateOut('')
    setReviewItems([])
    setVerdict(null)
    setDiff('')
    setMessage('')
    setStepStatus(steps.map(() => 'pending'))
    setPhase('looping')
    const r = await window.api.selfsteer.startLoop(goal, steps)
    if (r.status === 'done' || (r.status === 'stopped' && (r.completed ?? 0) > 0)) {
      if (r.status === 'stopped') {
        setMessage(
          `Loop gestoppt: ${r.reason ?? ''} — ${r.completed} verifizierte(r) Schritt(e). Du kannst sie anwenden oder verwerfen.`
        )
      }
      setDiff(await window.api.selfsteer.diff())
      setPhase('review')
    } else if (r.status === 'stopped') {
      setMessage(`Loop gestoppt: ${r.reason ?? 'kein Schritt bestanden.'} Kein verifizierter Schritt — nichts angewandt.`)
      setPhase('idle')
    } else if (r.status === 'busy') {
      setMessage('Es läuft bereits ein Lauf.')
      setPhase('planreview')
    } else {
      setMessage(r.reason ?? r.status)
      setPhase('planreview')
    }
  }

  function toggleAgentic(): void {
    setAgentic((v) => {
      const nv = !v
      localStorage.setItem('cgp-selfsteer-agentic', nv ? '1' : '0')
      return nv
    })
  }

  // G5.5: autonomer Lauf — Decider entscheidet jeden Schritt, Selbstkorrektur, am Ende manueller Apply.
  async function runAgentic(): Promise<void> {
    if (!goal.trim() || busy) return
    setItems([])
    setGateOut('')
    setReviewItems([])
    setVerdict(null)
    setDiff('')
    setMessage('')
    setSteps([])
    setStepStatus([])
    setStepAttempts([])
    setPhase('looping')
    const r = await window.api.selfsteer.startAgentic(goal)
    if (r.status === 'done' || (r.status === 'stopped' && (r.completed ?? 0) > 0)) {
      if (r.status === 'stopped') {
        setMessage(
          `Autonom gestoppt: ${r.reason ?? ''} — ${r.completed} verifizierte(r) Schritt(e). Du kannst sie anwenden oder verwerfen.`
        )
      }
      setDiff(await window.api.selfsteer.diff())
      setPhase('review')
    } else if (r.status === 'stopped') {
      setMessage(`Autonom gestoppt: ${r.reason ?? 'kein Schritt verifiziert.'} Nichts angewandt.`)
      setPhase('idle')
    } else if (r.status === 'busy') {
      setMessage('Es läuft bereits ein Lauf.')
      setPhase('idle')
    } else {
      setMessage(r.reason ?? r.status)
      setPhase('idle')
    }
  }

  function stopLoop(): void {
    // 7.29b: Self-Steering ist jetzt ein Hintergrund-Job (bgJob) — über jobs.stop() abbrechen, nicht agent.stop()
    // (das wäre der Chat-Slot). Sonst bliebe ein laufender Self-Steering-Lauf unstoppbar.
    void window.api.jobs.stop()
  }

  // 7.25: Vorschlags-Modus — read-only Berater schlägt den nächsten Schritt vor (führt NICHTS aus).
  async function advise(): Promise<void> {
    if (busy || advising) return
    setAdvising(true)
    setMessage('💡 Berater liest das Projekt (read-only)…')
    const r = await window.api.selfsteer.advise(mode === 'loop' ? goal : task)
    setAdvising(false)
    if (r.status === 'step') {
      if (mode === 'single') {
        setTask(r.step)
        setMessage('💡 Vorschlag übernommen — prüfen + Start. (Es wurde NICHTS ausgeführt.)')
      } else {
        setMessage('💡 Nächster Schritt-Vorschlag: ' + r.step)
      }
    } else if (r.status === 'done') {
      setMessage('💡 Berater: nichts Sinnvolles offen / Ziel erreicht.')
    } else if (r.status === 'busy') {
      setMessage('Es läuft gerade etwas — bitte warten.')
    } else if (r.status === 'norepo') {
      setMessage('Kein Git-Repo im Arbeitsordner gewählt.')
    } else {
      setMessage('Berater-Fehler: ' + r.message)
    }
  }

  // G5.1: autonome Ziel-Wahl — der Decider wählt SELBST ein sicheres, gate-verifizierbares Ziel aus dem
  // Backlog (PLAN/Verbesserungen/vault/git), read-only. Füllt nur das Feld — führt NICHTS aus.
  async function pickAutoGoal(): Promise<void> {
    if (busy || advising) return
    setAdvising(true)
    setMessage('🤖 Decider wählt autonom ein sicheres Ziel aus dem Backlog (read-only)…')
    const r = await window.api.selfsteer.autoGoal()
    setAdvising(false)
    if (r.status === 'step') {
      if (mode === 'single') setTask(r.step)
      else setGoal(r.step)
      setMessage('🤖 Auto-Ziel übernommen — prüfen + Start. (Es wurde NICHTS ausgeführt.)')
    } else if (r.status === 'done') {
      setMessage('🤖 Decider: kein sicheres, offenes Ziel gefunden.')
    } else if (r.status === 'busy') {
      setMessage('Es läuft gerade etwas — bitte warten.')
    } else if (r.status === 'norepo') {
      setMessage('Kein Git-Repo im Arbeitsordner gewählt.')
    } else {
      setMessage('Auto-Ziel-Fehler: ' + r.message)
    }
  }

  // G5.2: autonomen Auto-Loop starten — der Decider wählt nacheinander sichere Ziele und arbeitet sie ab
  // (live unten), KEIN Auto-Merge. Stop jederzeit. Ergebnis: Branches zum Review.
  async function startAuto(): Promise<void> {
    if (busy || autoRunning) return
    setAutoRunning(true)
    setAutoResult(null)
    setAutoCurrentGoal(null)
    setMessage('🤖 Auto-Verbessern läuft — der Decider wählt sichere Ziele und arbeitet sie ab (KEIN Merge).')
    const r = await window.api.selfsteer.startAuto({ maxGoals: autoMaxGoals, minutes: autoMinutes })
    setAutoRunning(false)
    setAutoCurrentGoal(null)
    if (r.status === 'busy') setMessage('Es läuft gerade etwas — bitte warten.')
    else if (r.status === 'norepo') setMessage('Kein Git-Repo im Arbeitsordner gewählt.')
    else if (r.status === 'dirty') setMessage('Der Live-Ordner hat uncommittete Änderungen — erst committen/stashen.')
    else {
      setAutoResult(r.goals)
      setMessage(
        (r.status === 'stopped' ? '⏹ Auto-Verbessern gestoppt. ' : '✓ Auto-Verbessern fertig. ') +
          (buildAutoSessionRecap(r.goals) || 'Kein Ziel bearbeitet.') +
          (r.reason ? ` — ${r.reason}` : '')
      )
    }
    void loadRuns()
    void loadHistory()
  }

  function stopAuto(): void {
    void window.api.jobs.stop()
    setMessage('⏹ Stoppe nach dem aktuellen Schritt…')
  }

  // G5.3: Zeitplan ändern — Main clampt + persistiert, das geclampte Ergebnis fließt zurück in den State.
  async function updateSchedule(patch: Partial<ScheduleConfig>): Promise<void> {
    if (!schedule) return
    setSchedule(await window.api.selfsteer.scheduleSet({ ...schedule, ...patch }))
  }

  // CG: Custom-Gate-Befehl fürs aktive Repo speichern (leer = löschen). Main trimmt + persistiert.
  async function saveGate(): Promise<void> {
    setGateCmd(await window.api.selfsteer.gateConfigSet(gateCmd))
    setGateSaved(true)
    window.setTimeout(() => setGateSaved(false), 2000)
  }

  // Builder-Exec Stufe 1: read-only Probe-Befehl fürs aktive Repo speichern (leer = löschen).
  async function saveProbe(): Promise<void> {
    setProbeCmd(await window.api.selfsteer.probeConfigSet(probeCmd))
    setProbeSaved(true)
    window.setTimeout(() => setProbeSaved(false), 2000)
  }

  async function start(): Promise<void> {
    if (!task.trim() || busy) return
    setItems([])
    setReviewItems([])
    setVerdict(null)
    setGateOut('')
    setDiff('')
    setMessage('')
    setPushed(false)
    setPhase('running')
    const res = await window.api.selfsteer.start(task)
    if (res.status === 'committed') {
      void runGate()
    } else if (res.status === 'nochange') {
      setMessage('Der Builder hat keine Änderungen vorgenommen.')
      setPhase('nochange')
    } else if (res.status === 'aborted') {
      setPhase('idle')
    } else {
      // busy | dirty | norepo | error
      const msg = 'message' in res && res.message ? res.message : res.status
      setMessage(msg)
      setPhase('idle')
    }
  }

  async function runGate(): Promise<void> {
    setPhase('gating')
    setGateOut('')
    const { ok } = await window.api.selfsteer.gate()
    if (ok) {
      void runReview()
    } else {
      setPhase('gatefail')
    }
  }

  // G5.2: nach grünem Gate prüft ein zweiter, read-only Agent (Doer≠Judge) den Diff.
  async function runReview(): Promise<void> {
    setReviewItems([])
    setVerdict(null)
    setPhase('reviewing')
    const r = await window.api.selfsteer.review()
    setVerdict(r.verdict)
    setDiff(await window.api.selfsteer.diff())
    setPhase('review')
    // G5.3: Auto-Anwenden nur bei PASS (Schutzpfade prüft der Main-Prozess). Kill-Switch via Ref = live.
    if (autoApplyRef.current && r.verdict === 'pass') {
      void apply(true)
    }
  }

  async function apply(auto = false, force = false): Promise<void> {
    if (auto) setAutoApplying(true)
    const r = await window.api.selfsteer.apply(auto, force)
    if (auto) setAutoApplying(false)
    if (r.status === 'applied') {
      setPushed(r.pushed)
      setAutoApplied(auto)
      setMessage('')
      setPhase('applied')
      void loadHistory()
      if (auto) startCountdown() // Countdown-Neustart (abbrechbar)
    } else if (r.status === 'pr') {
      // FP.7: Branch gepusht + (optional) Draft-PR; main unberührt.
      setPushed(r.pushed)
      setAutoApplied(auto)
      setMessage(
        r.prUrl
          ? `⇡ Branch gepusht + Draft-PR erstellt: ${r.prUrl}`
          : `⇡ Branch gepusht — PR nicht automatisch erstellt (gh?): ${r.ghErr ?? ''} — PR ggf. manuell öffnen.`
      )
      setPhase('applied')
      void loadHistory()
      if (auto) startCountdown()
    } else if (r.status === 'blocked') {
      if (!auto && r.forceable) {
        // Manueller Apply berührt Schutzdateien → bewusst bestätigen, dann erzwingen.
        if (window.confirm(r.reason + '\n\nTrotzdem anwenden?')) void apply(false, true)
      } else {
        // Auto-Anwenden verweigert (oder Secrets) → in der review-Phase bleiben + Grund zeigen.
        setMessage('Anwenden übersprungen — ' + r.reason + (auto ? ' Bitte manuell prüfen.' : ''))
      }
    } else {
      setMessage('Anwenden fehlgeschlagen: ' + r.message)
    }
  }

  async function discard(): Promise<void> {
    cancelCountdown()
    await window.api.selfsteer.discard()
    setPhase('discarded')
    setMessage('')
    void loadHistory()
  }

  // 7.16: den jüngsten Apply rückgängig machen (Revert-Commit auf main + Push). Ändert main → bewusst bestätigen.
  async function undo(): Promise<void> {
    if (!window.confirm('Diesen Apply rückgängig machen? Das erzeugt einen Revert-Commit auf main (+ Push).')) return
    const r = await window.api.selfsteer.undo()
    if (r.status === 'reverted') {
      setMessage(
        '↩ Rückgängig gemacht — Revert-Commit' +
          (r.pushed ? ' + gepusht' : ' (Push fehlgeschlagen — manuell pushen)') +
          '. Für Main-Prozess-Änderungen die App neu starten.'
      )
      void loadHistory()
    } else if (r.status === 'stale') {
      setMessage('Rückgängig nicht möglich — über dem Apply liegen neuere Commits. Nur die jüngste Änderung ist sicher rückgängig.')
    } else if (r.status === 'dirty') {
      setMessage('Rückgängig nicht möglich — der Live-Ordner hat uncommittete Änderungen (erst committen/stashen).')
    } else if (r.status === 'busy') {
      setMessage('Rückgängig nicht möglich — es läuft gerade ein Vorgang.')
    } else if (r.status === 'none') {
      setMessage('Kein rückgängig machbarer Apply im Verlauf.')
    } else if (r.status === 'norepo') {
      setMessage('App-Repo (mit .git) nicht gefunden.')
    } else {
      setMessage('Rückgängig fehlgeschlagen: ' + r.message)
    }
  }

  function reset(): void {
    cancelCountdown()
    setTask('')
    setGoal('')
    setSteps([])
    setStepStatus([])
    setStepAttempts([])
    setItems([])
    setReviewItems([])
    setVerdict(null)
    setGateOut('')
    setDiff('')
    setMessage('')
    setAutoApplied(false)
    setAutoApplying(false)
    setPhase('idle')
  }

  // 7.16: Index des jüngsten rückgängig-machbaren Apply (Verlauf ist neueste-zuerst → erster Treffer).
  const undoableIdx = history.findIndex((h) => h.outcome === 'applied' && !!h.mergeSha && !h.reverted)

  // Sprint D: ist in „⚙ Erweitert" etwas Nicht-Default gesetzt? (Badge, wenn eingeklappt; Auto-Aufklappen einmalig.)
  const hasSavedConfig =
    gateCmd.trim() !== '' || probeCmd.trim() !== '' || applyMode === 'pr' || !!schedule?.enabled
  useEffect(() => {
    if (!didAutoExpand.current && hasSavedConfig) {
      didAutoExpand.current = true
      setAdvancedOpen(true) // genau einmal — danach respektiert es das manuelle Auf-/Zuklappen des Nutzers
    }
  }, [hasSavedConfig])

  return (
    <div className="selfsteer" data-verify="selfsteer" data-verify-phase={phase}>
      <header className="selfsteer__head">
        <div className="selfsteer__headrow">
          <h2 className="selfsteer__title">🔧 Self-Steering</h2>
          {/* G5.3: Auto-Anwenden — nur im Einzelschritt-Modus (Loop = immer manueller Apply) */}
          {mode === 'single' && (
            <label
              className="selfsteer__autorow"
              title="Auto-Anwenden: Bei Reviewer-PASS und ohne Schutzpfade automatisch übernehmen (abbrechbarer Countdown-Neustart). FAIL/unklar und Schutzdateien (selfsteer.ts, ipc.ts, package.json, .env,…) bleiben IMMER manuell."
            >
              <span className="selfsteer__autolabel">Auto-Anwenden bei PASS</span>
              <button
                type="button"
                role="switch"
                aria-label="Automatisch anwenden umschalten"
                aria-checked={autoApply}
                className={`tools__switch${autoApply ? ' tools__switch--on' : ''}`}
                onClick={toggleAutoApply}
              >
                <span className="tools__switch-knob" aria-hidden="true" />
                <span className="tools__switch-text">{autoApply ? 'An' : 'Aus'}</span>
              </button>
            </label>
          )}
          {/* G5.5: Autonom (agentischer Loop) — nur im Ziel-Modus */}
          {mode === 'loop' && (
            <label
              className="selfsteer__autorow"
              title="Autonom: ein Decider entscheidet jeden Schritt selbst (kein fester Plan), korrigiert einen fehlgeschlagenen Schritt 1× und läuft bis zum Ziel (max 8 Schritte). Am Ende wendest du manuell an."
            >
              <span className="selfsteer__autolabel">Autonom (agentisch)</span>
              <button
                type="button"
                role="switch"
                aria-label="Autonomen Modus umschalten"
                aria-checked={agentic}
                className={`tools__switch${agentic ? ' tools__switch--on' : ''}`}
                onClick={toggleAgentic}
                disabled={busy}
              >
                <span className="tools__switch-knob" aria-hidden="true" />
                <span className="tools__switch-text">{agentic ? 'An' : 'Aus'}</span>
              </button>
            </label>
          )}
        </div>
        <span className="selfsteer__sub">
          Die GUI ändert Code — isoliert (Git-Worktree), mit Gate + deiner Freigabe.
        </span>
        {/* 7.23: Welches Repo ist Ziel? (gewähltes Projekt vs. GUI selbst) */}
        {target && (
          <span className={`selfsteer__target${target.isGui ? '' : ' selfsteer__target--foreign'}`} title={target.path}>
            {target.path
              ? target.isGui
                ? `🛠 Ziel: ${target.name} (die GUI selbst)`
                : `📦 Ziel: ${target.name} (Fremd-Projekt)`
              : '⚠ Kein Git-Repo im Arbeitsordner gewählt'}
          </span>
        )}
        {/* PRIMÄR: Auto-Verbessern — die GUI wählt selbst sichere Ziele (kein Merge), live. Steht ganz oben. */}
        <div className="selfsteer__auto">
          <div className="selfsteer__auto-banner">
            🤖 Auto-Verbessern: die GUI wählt selbst sichere Ziele und arbeitet sie ab —{' '}
            <strong>kein Auto-Merge</strong>, verifizierte Ziele bleiben als Branch zum Review.
          </div>
          {autoRunning ? (
            <div className="selfsteer__auto-row">
              <span className="selfsteer__auto-live">
                {autoCurrentGoal ? `▶ Ziel ${autoCurrentGoal.index}: ${autoCurrentGoal.goal}` : 'Wähle Ziel…'}
              </span>
              <button className="selfsteer__btn" onClick={stopAuto}>
                ⏹ Stop
              </button>
            </div>
          ) : (
            <div className="selfsteer__auto-row">
              <label className="selfsteer__auto-cfg">
                Ziele
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={autoMaxGoals}
                  onChange={(e) => setAutoMaxGoals(Math.max(1, Math.min(20, Number(e.target.value) || 3)))}
                />
              </label>
              <label className="selfsteer__auto-cfg">
                Minuten
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={autoMinutes}
                  onChange={(e) => setAutoMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 30)))}
                />
              </label>
              <button
                className="selfsteer__btn selfsteer__btn--primary"
                onClick={() => void startAuto()}
                disabled={busy}
                title="Der Decider wählt nacheinander sichere Ziele aus dem Backlog und arbeitet sie ab — kein Auto-Merge."
              >
                🤖 Auto-Verbessern starten
              </button>
            </div>
          )}
          {autoResult && (
            <div className="selfsteer__auto-result">{buildAutoSessionRecap(autoResult) || 'Kein Ziel bearbeitet.'}</div>
          )}
        </div>
        {/* Sprint D: selten genutzte Konfiguration progressiv ausblenden („die 2 Scripts" + Apply-Modus/Zeitplan). */}
        {target && target.path && (
          <div className="selfsteer__advanced" data-verify="selfsteer-advanced">
            <button
              type="button"
              className="selfsteer__advanced-toggle"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              <span>{advancedOpen ? '▾' : '▸'} ⚙ Erweitert</span>
              {hasSavedConfig && (
                <span className="selfsteer__advanced-badge" title="Konfiguration gesetzt">
                  ●
                </span>
              )}
            </button>
            {advancedOpen && (
              <div className="selfsteer__advanced-body">
        {/* FP.7: Apply-Modus pro Repo — Merge (Default) oder PR (Branch pushen + Draft-PR, main unberührt). */}
        {target && target.path && (
          <label className="selfsteer__applymode" data-verify="selfsteer-apply-mode">
            <input
              type="checkbox"
              checked={applyMode === 'pr'}
              onChange={async (e) => setApplyMode(await window.api.selfsteer.applyModeSet(e.target.checked ? 'pr' : 'merge'))}
            />
            ⇡ PR-Modus: „Anwenden“ pusht den verifizierten Branch + öffnet einen Draft-PR statt nach{' '}
            <code>{target.isGui ? 'main' : 'main/master'}</code> zu mergen — <strong>der Basis-Branch bleibt unberührt</strong>. Braucht ein Remote + <code>gh</code>.
          </label>
        )}
        {/* CG: Custom-Gate-Befehl — nur für Fremd-Projekte (die GUI selbst nutzt ihren npm-Gate). */}
        {target && target.path && !target.isGui && (
          <div className="selfsteer__gatecfg" data-verify="selfsteer-gate-config">
            <label className="selfsteer__gatecfg-label">
              🔧 Gate-Befehl (Fremd-Projekt)
              <input
                className="selfsteer__gatecfg-input"
                type="text"
                placeholder={
                  target?.gateSuggestion
                    ? `z. B. ${target.gateSuggestion}`
                    : 'z. B. powershell -NoProfile -ExecutionPolicy Bypass -File tools/verify.ps1'
                }
                value={gateCmd}
                onChange={(e) => setGateCmd(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void saveGate()
                }}
              />
            </label>
            <button className="selfsteer__btn" onClick={() => void saveGate()}>
              {gateSaved ? '✓ Gespeichert' : 'Speichern'}
            </button>
            <div className="selfsteer__gatecfg-hint">
              ⚠ Läuft bei jedem Gate im <strong>isolierten Worktree</strong> — nur vertrauenswürdige Befehle.
              Exit 0 = grün. Nur aktiv, wenn das Projekt kein npm-<code>verify</code>/<code>build</code> hat.
            </div>
          </div>
        )}
        {/* Builder-Exec Stufe 1: read-only Probe-Befehl — gilt für JEDES Projekt (auch GUI selbst), damit der
            Builder sein NEUES Verhalten selbst prüfen kann (das Gate prüft nur Bestehendes). */}
        {target && target.path && (
          <div className="selfsteer__gatecfg" data-verify="selfsteer-probe-config">
            <label className="selfsteer__gatecfg-label">
              🔬 Probe-Befehl (Builder, read-only)
              <input
                className="selfsteer__gatecfg-input"
                type="text"
                placeholder="z. B. python Workflow/db_health.py --days 7"
                value={probeCmd}
                onChange={(e) => setProbeCmd(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void saveProbe()
                }}
              />
            </label>
            <button className="selfsteer__btn" onClick={() => void saveProbe()}>
              {probeSaved ? '✓ Gespeichert' : 'Speichern'}
            </button>
            <div className="selfsteer__gatecfg-hint">
              🔬 Läuft <strong>read-only im isolierten Worktree</strong> — nur vertrauenswürdige Befehle. Der
              Builder kann damit sein NEU hinzugefügtes Verhalten selbst prüfen (das Gate prüft nur Bestehendes).
              Verändert nichts an Gate/Anwenden.
            </div>
          </div>
        )}
        {/* G5.3: Zeitplan — automatisch alle N Minuten verbessern (nur bei offener App). */}
        {schedule && (
          <div className="selfsteer__schedule" data-verify="selfsteer-schedule">
            <label className="selfsteer__sched-toggle">
              <input
                type="checkbox"
                checked={schedule.enabled}
                onChange={(e) => void updateSchedule({ enabled: e.target.checked })}
              />
              ⏰ Zeitplan: automatisch in Abständen verbessern
            </label>
            <div className="selfsteer__sched-row">
              <label className="selfsteer__auto-cfg">
                Intervall (Min)
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={schedule.intervalMinutes}
                  disabled={!schedule.enabled}
                  onChange={(e) => void updateSchedule({ intervalMinutes: Number(e.target.value) || 60 })}
                />
              </label>
              <label className="selfsteer__auto-cfg">
                Budget (Min)
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={schedule.timeBudgetMinutes}
                  disabled={!schedule.enabled}
                  onChange={(e) => void updateSchedule({ timeBudgetMinutes: Number(e.target.value) || 30 })}
                />
              </label>
              <label className="selfsteer__auto-cfg">
                Ziele
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={schedule.maxGoals}
                  disabled={!schedule.enabled}
                  onChange={(e) => void updateSchedule({ maxGoals: Number(e.target.value) || 3 })}
                />
              </label>
            </div>
            <div className="selfsteer__sched-hint">
              ⚠ Läuft nur, solange die App geöffnet ist. Für echte Nachtläufe ohne offene App:{' '}
              <code>npm run selfsteer:batch</code>.
            </div>
          </div>
        )}
              </div>
            )}
          </div>
        )}
        {/* G5.4: Modus-Umschalter */}
        <div className="selfsteer__modes" role="tablist">
          <button
            role="tab"
            aria-selected={mode === 'single'}
            className={`selfsteer__mode${mode === 'single' ? ' selfsteer__mode--on' : ''}`}
            onClick={() => switchMode('single')}
            disabled={busy}
          >
            Einzelschritt
          </button>
          <button
            role="tab"
            aria-selected={mode === 'loop'}
            className={`selfsteer__mode${mode === 'loop' ? ' selfsteer__mode--on' : ''}`}
            onClick={() => switchMode('loop')}
            disabled={busy}
          >
            Ziel (Mehrschritt)
          </button>
        </div>
      </header>

      {/* Aufgabe / Ziel */}
      {mode === 'single' ? (
        <div className="selfsteer__taskbar">
          <textarea
            className="selfsteer__task"
            placeholder="Was soll die GUI an sich selbst ändern? z. B. eine Zeile in app-brain/capabilities.md ergänzen"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            disabled={busy || phase === 'review' || phase === 'applied'}
          />
          {phase === 'idle' || phase === 'nochange' || phase === 'discarded' ? (
            <>
              <button
                className="selfsteer__btn"
                onClick={() => void advise()}
                disabled={advising || busy}
                title="Read-only: der Berater schlägt den nächsten Schritt vor (führt NICHTS aus, füllt nur das Feld)"
              >
                {advising ? '💡…' : '💡 Vorschlag'}
              </button>
              <button
                className="selfsteer__btn"
                onClick={() => void pickAutoGoal()}
                disabled={advising || busy}
                title="Autonom: der Decider wählt selbst ein sicheres Ziel aus dem Backlog (read-only, füllt nur das Feld)"
              >
                {advising ? '🤖…' : '🤖 Auto-Ziel'}
              </button>
              <button
                className="selfsteer__btn selfsteer__btn--primary"
                onClick={() => void start()}
                disabled={!task.trim() || advising || busy}
              >
                Start
              </button>
            </>
          ) : (
            <button className="selfsteer__btn" onClick={reset} disabled={busy}>
              Neu
            </button>
          )}
        </div>
      ) : (
        <div className="selfsteer__taskbar">
          <textarea
            className="selfsteer__task"
            placeholder={`Größeres ZIEL — die GUI plant Schritte und arbeitet sie ab. z. B. „Ergänze app-brain um eine Seite zu den Self-Steering-Stufen und verlinke sie im Index"`}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            disabled={busy || phase === 'planreview' || phase === 'review' || phase === 'applied'}
          />
          {phase === 'idle' || phase === 'nochange' || phase === 'discarded' ? (
            agentic ? (
              <button
                className="selfsteer__btn selfsteer__btn--primary"
                onClick={() => void runAgentic()}
                disabled={!goal.trim() || busy}
              >
                ▶ Autonom starten
              </button>
            ) : (
              <button
                className="selfsteer__btn selfsteer__btn--primary"
                onClick={() => void createPlan()}
                disabled={!goal.trim()}
              >
                Plan erstellen
              </button>
            )
          ) : (
            <button className="selfsteer__btn" onClick={reset} disabled={busy}>
              Neu
            </button>
          )}
        </div>
      )}

      {/* Scrollbarer Inhalt (Meldung + Builder + Gate + Diff) */}
      <div className="selfsteer__body">
        {message && <div className="selfsteer__msg">{message}</div>}

        {/* G5.4: Plan zur Freigabe */}
        {phase === 'planreview' && steps.length > 0 && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">
              Plan ({steps.length} Schritt{steps.length > 1 ? 'e' : ''}) — deine Freigabe
            </div>
            <ol className="selfsteer__plan">
              {steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        )}

        {/* G5.4: Schritt-Tracker (während/nach dem Loop) */}
        {stepStatus.length > 0 && phase !== 'planreview' && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">
              Schritte ({stepStatus.filter((s) => s === 'passed').length}/{stepStatus.length})
              {phase === 'looping' && ' · läuft…'}
            </div>
            <ul className="selfsteer__steps">
              {steps.map((s, i) => {
                const st = stepStatus[i] ?? 'pending'
                return (
                  <li key={i} className="selfsteer__step-row">
                    <span className={STEP_ICON[st].cls}>{STEP_ICON[st].icon}</span>
                    <span className="selfsteer__step-text">
                      {i + 1}. {s}
                    </span>
                    {(stepAttempts[i] ?? 1) > 1 && st !== 'passed' && (
                      <span className="selfsteer__step-fix" title="Selbstkorrektur-Versuch">
                        Korrektur
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {/* Quick-Win: ganzen Lauf als Markdown kopieren (statt Screenshot — leichter teilbar) */}
        {(items.length > 0 || gateOut || diff) && (
          <div className="selfsteer__copybar">
            <button
              className="selfsteer__copy"
              data-verify="selfsteer-copy"
              onClick={() => copyLiveRun()}
              title="Ganzen Lauf (Ziel, Schritte, Gate, Reviewer, Diff) als Markdown kopieren"
            >
              {copied === 'live' ? '✓ kopiert' : '📋 Lauf als Text kopieren'}
            </button>
          </div>
        )}

        {/* Builder-Transcript */}
        {items.length > 0 && (
          <details className="selfsteer__section" open>
            <summary className="selfsteer__section-title">Builder {phase === 'running' && '· arbeitet…'}</summary>
            <div className="selfsteer__log">
              {items.map((it, i) =>
                it.kind === 'tool' ? (
                  <div key={i} className="selfsteer__tool">
                    {it.text}
                  </div>
                ) : (
                  <div key={i} className="selfsteer__text">
                    {it.text}
                  </div>
                )
              )}
            </div>
          </details>
        )}

        {/* Gate */}
        {(phase === 'gating' || phase === 'gatefail' || gateOut) && (
          <details className="selfsteer__section" open>
            <summary className="selfsteer__section-title">
              Gate (verify + build){' '}
              {phase === 'gating' && '· läuft…'}
              {phase === 'gatefail' && <span className="selfsteer__fail">✖ fehlgeschlagen</span>}
              {(phase === 'reviewing' || phase === 'review' || phase === 'applied') && (
                <span className="selfsteer__ok">✓ grün</span>
              )}
            </summary>
            <pre ref={gateRef} className="selfsteer__gate">
              {gateOut || '…'}
            </pre>
          </details>
        )}

        {/* Reviewer (G5.2, Doer≠Judge): liest den Diff read-only und urteilt */}
        {(phase === 'reviewing' || phase === 'review') && (reviewItems.length > 0 || phase === 'reviewing') && (
          <details className="selfsteer__section" open>
            <summary className="selfsteer__section-title">
              Reviewer (frischer Blick){' '}
              {phase === 'reviewing' && '· prüft…'}
              {phase === 'review' && verdict && (
                <span className={VERDICT_BADGE[verdict].cls}>{VERDICT_BADGE[verdict].text}</span>
              )}
            </summary>
            <div className="selfsteer__log">
              {reviewItems.length === 0 && phase === 'reviewing' ? (
                <div className="selfsteer__text">…</div>
              ) : (
                reviewItems.map((it, i) =>
                  it.kind === 'tool' ? (
                    <div key={i} className="selfsteer__tool">
                      {it.text}
                    </div>
                  ) : (
                    <div key={i} className="selfsteer__text">
                      {it.text}
                    </div>
                  )
                )
              )}
            </div>
          </details>
        )}

        {/* Diff — bei manueller Freigabe (review) ODER zur Transparenz nach Auto-Anwenden */}
        {(phase === 'review' || (phase === 'applied' && autoApplied)) && (
          <details className="selfsteer__section" open>
            <summary className="selfsteer__section-title">
              {phase === 'applied' ? 'Automatisch angewandte Änderungen' : 'Änderungen (Diff) — deine Freigabe'}
            </summary>
            <DiffView diff={diff} />
          </details>
        )}

        {/* Angewandt */}
        {phase === 'applied' && (
          <div className="selfsteer__section">
            <div className="selfsteer__done">
              {autoApplied && (
                <div className="selfsteer__autobanner">
                  🤖 Automatisch angewandt (Reviewer: PASS, keine Schutzpfade)
                </div>
              )}
              ✓ Übernommen auf <strong>main</strong>
              {pushed ? ' + gepusht' : ' (Push fehlgeschlagen — manuell pushen)'}.{' '}
              {countdown !== null
                ? `Neustart in ${countdown}s…`
                : 'Für Main-Prozess-Änderungen ist ein Neustart nötig (Renderer aktualisiert sich per HMR).'}
            </div>
          </div>
        )}

        {/* Verlauf (G5.2): die letzten Selbst-Änderungen mit Outcome + Reviewer-Urteil */}
        {history.length > 0 && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">Verlauf</div>
            <ul className="selfsteer__hist">
              {history.map((h, i) => {
                // 7.17: aufklappbarer Audit-Trail, sobald Detail-Daten vorliegen.
                const hasDetail = !!(
                  h.stoppedReason ||
                  h.mergeSha ||
                  h.diffSnapshot ||
                  (h.perStep && h.perStep.length) ||
                  h.reviewNote
                )
                const open = expanded === i
                return (
                  <li key={i} className="selfsteer__hist-item">
                    <div
                      className="selfsteer__hist-row"
                      role={hasDetail ? 'button' : undefined}
                      tabIndex={hasDetail ? 0 : undefined}
                      aria-expanded={hasDetail ? open : undefined}
                      onClick={() => hasDetail && setExpanded(open ? null : i)}
                      onKeyDown={(e) => {
                        if (e.currentTarget !== e.target) return // gebubbeltes keydown aus dem Undo-Button ignorieren
                        if (hasDetail && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          setExpanded(open ? null : i)
                        }
                      }}
                      style={hasDetail ? { cursor: 'pointer' } : undefined}
                    >
                      <span className="selfsteer__hist-caret" aria-hidden="true">
                        {hasDetail ? (open ? '▾' : '▸') : ''}
                      </span>
                      <span className={OUTCOME[h.outcome].cls} title={OUTCOME[h.outcome].label}>
                        {OUTCOME[h.outcome].icon}
                      </span>
                      <span className="selfsteer__hist-task">{h.task}</span>
                      {h.auto && <span className="selfsteer__hist-auto" title="automatisch angewandt">auto</span>}
                      {h.verdict && h.verdict !== 'unknown' && (
                        <span className={VERDICT_BADGE[h.verdict].cls}>
                          {h.verdict === 'pass' ? 'PASS' : 'FAIL'}
                        </span>
                      )}
                      <span className="selfsteer__hist-time">{new Date(h.ts).toLocaleString('de-DE')}</span>
                      {/* 7.16: nur der jüngste, nicht zurückgenommene Apply ist sicher rückgängig (Tip von main). */}
                      {h.reverted ? (
                        <span className="selfsteer__hist-auto" title="rückgängig gemacht">rückgängig</span>
                      ) : (
                        i === undoableIdx && (
                          <button
                            className="selfsteer__hist-undo"
                            onClick={(e) => {
                              e.stopPropagation()
                              void undo()
                            }}
                            title="Diesen Apply per Revert-Commit rückgängig machen"
                          >
                            ↩ Rückgängig
                          </button>
                        )
                      )}
                    </div>
                    {open && hasDetail && (
                      <div className="selfsteer__hist-detail">
                        <button
                          className="selfsteer__copy"
                          data-verify="selfsteer-copy-entry"
                          onClick={(e) => {
                            e.stopPropagation()
                            copyHistory(h, `entry-${i}`)
                          }}
                          title="Diesen Lauf als Markdown kopieren"
                        >
                          {copied === `entry-${i}` ? '✓ kopiert' : '📋 Kopieren'}
                        </button>
                        {h.stoppedReason && (
                          <div>
                            <strong>Ende:</strong> {h.stoppedReason}
                          </div>
                        )}
                        {h.mergeSha && (
                          <div>
                            <strong>Merge:</strong> <code>{h.mergeSha.slice(0, 9)}</code> ·{' '}
                            {h.pushed ? 'gepusht' : 'nicht gepusht'}
                            {h.preMergeSha && (
                              <>
                                {' '}
                                · davor <code>{h.preMergeSha.slice(0, 9)}</code>
                              </>
                            )}
                          </div>
                        )}
                        {h.perStep && h.perStep.length > 0 && (
                          <ol className="selfsteer__hist-steps">
                            {h.perStep.map((s, j) => (
                              <li key={j} className={s.outcome === 'passed' ? 'selfsteer__ok' : 'selfsteer__fail'}>
                                {s.outcome === 'passed' ? '✓' : '✖'} {s.title}
                                {s.verdict && s.verdict !== 'unknown' && ` · ${s.verdict.toUpperCase()}`}
                                {s.attempts && s.attempts > 1 ? ` · ${s.attempts} Versuche` : ''}
                              </li>
                            ))}
                          </ol>
                        )}
                        {formatUsage(h.usage) && (
                          <div className="selfsteer__hist-usage">💸 {formatUsage(h.usage)}</div>
                        )}
                        {h.reviewNote && (
                          <details className="selfsteer__reviewer-note" data-verify="reviewer-note">
                            <summary>Reviewer-Text</summary>
                            <pre>{h.reviewNote}</pre>
                          </details>
                        )}
                        {h.diffSnapshot && <DiffView diff={h.diffSnapshot} />}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {/* Sprint E: Mission-Review-Queue — verifizierte Auto-Läufe (awaiting-review, Branch existiert), die auf
            eine bewusste Anwende-Entscheidung warten. KEIN „Alle anwenden": jeder Eintrag wird einzeln gemergt. */}
        {reviewQueue.length > 0 && (
          <div className="selfsteer__section" data-verify="selfsteer-review-queue">
            <div className="selfsteer__section-title">
              🔬 Review-Queue ({reviewQueue.length})
              <button
                className="selfsteer__hist-undo"
                onClick={() => void loadReviewQueue()}
                title="Review-Queue neu laden"
                aria-label="Review-Queue neu laden"
              >
                ⟳
              </button>
            </div>
            <p className="selfsteer__empty">
              Verifizierte Auto-Läufe, die auf deine Freigabe warten (Branch behalten, <strong>kein Auto-Merge</strong>).
              Jeder Eintrag wird einzeln + bewusst nach <code>main/master</code> gemergt und gepusht.
            </p>
            {queueMsg && <div className="selfsteer__runs-facts">{queueMsg}</div>}
            <ul className="selfsteer__hist">
              {reviewQueue.map((r, i) => {
                const open = queueOpen === i
                const busyRow = applyingRun === r.branch
                return (
                  <li key={r.branch || r.eventsFile || i} className="selfsteer__hist-item">
                    <div
                      className="selfsteer__hist-row"
                      role="button"
                      tabIndex={0}
                      aria-expanded={open}
                      onClick={() => setQueueOpen(open ? null : i)}
                      onKeyDown={(e) => {
                        if (e.currentTarget !== e.target) return
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setQueueOpen(open ? null : i)
                        }
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <span className="selfsteer__hist-caret" aria-hidden="true">
                        {open ? '▾' : '▸'}
                      </span>
                      <span className="selfsteer__hist-task" title={r.goal}>
                        {r.goal}
                      </span>
                      {/* Review-Bahn: Risiko-Badge (beim Laden gemessen) — die Queue ist risikoarm-zuerst sortiert. */}
                      {r.risk && (
                        <span
                          className={`selfsteer__risk${r.risk.protected ? ' selfsteer__risk--warn' : ''}`}
                          title={r.risk.protected ? 'Berührt Schutzpfade — Anwenden verlangt Bestätigung (force)' : 'Keine Schutzpfade im Diff'}
                        >
                          {r.risk.protected ? '⚠' : '🟢'} {r.risk.files} Datei{r.risk.files === 1 ? '' : 'en'}
                        </span>
                      )}
                      {/* Ein-Klick-Approve: direkt von der Zeile anwenden; klappt zur Rückmeldung gezielt AUF
                          (Status/force-Bestätigung/Vorschau werden sichtbar), statt zu togglen. */}
                      <button
                        className="selfsteer__btn selfsteer__btn--primary selfsteer__row-apply"
                        data-verify="selfsteer-queue-apply-row"
                        disabled={busyRow}
                        onClick={(e) => {
                          e.stopPropagation()
                          setQueueOpen(i)
                          void applyReviewRun(r)
                        }}
                        title="Diesen verifizierten Branch nach main/master mergen + pushen (Rückgängig im Verlauf)"
                      >
                        {busyRow ? '…' : '✓ Anwenden'}
                      </button>
                      <span className="selfsteer__hist-time">{new Date(r.when).toLocaleString('de-DE')}</span>
                    </div>
                    <div className="selfsteer__runs-facts">{formatRunFacts(r)}</div>
                    {open && (
                      <div className="selfsteer__hist-detail">
                        <div className="selfsteer__queue-actions">
                          <button
                            className="selfsteer__btn selfsteer__btn--primary"
                            data-verify="selfsteer-queue-apply"
                            disabled={busyRow}
                            onClick={() => void applyReviewRun(r)}
                            title="Diesen verifizierten Branch nach main/master mergen + pushen (Rückgängig im Verlauf)"
                          >
                            {busyRow ? '… wird angewandt' : '✓ Anwenden'}
                          </button>
                          {forceBranch === r.branch && (
                            <button
                              className="selfsteer__btn"
                              disabled={busyRow}
                              onClick={() => void applyReviewRun(r, true)}
                              title="Berührt Schutzdateien (Self-Steering/Build) — bewusst erzwingen"
                            >
                              ⚠ Trotzdem anwenden
                            </button>
                          )}
                          {/* Vision-Slice 2: vor dem Anwenden sehen, WIE der Branch-Stand aussieht. */}
                          <button
                            className="selfsteer__btn"
                            data-verify="selfsteer-queue-preview"
                            disabled={previewBranch !== null}
                            onClick={() => void loadPreview(r)}
                            title="Baut den Branch-Stand und zeigt Screenshots der App (ein paar Sekunden). Es läuft nur EINE Vorschau gleichzeitig."
                          >
                            {previewBranch === r.branch ? '📸 … rendert' : '📸 Vorschau'}
                          </button>
                          {/* Vision-Slice 3: Screenshot + advisory Opus-Urteil dazu (dauert länger). */}
                          <button
                            className="selfsteer__btn"
                            data-verify="selfsteer-queue-vision"
                            disabled={previewBranch !== null}
                            onClick={() => void loadPreview(r, true)}
                            title="Baut den Branch-Stand, schießt einen Screenshot und holt ein advisory Opus-Urteil dazu (dauert länger). Dein Veto bleibt."
                          >
                            {previewBranch === r.branch ? '🔍 … prüft' : '🔍 Vision-Urteil'}
                          </button>
                        </div>
                        {/* Vision-Slice 2: Ergebnis der On-Demand-Vorschau (Bilder oder Fehlergrund). */}
                        {r.branch && previews[r.branch] && (
                          previews[r.branch].err ? (
                            <div className="selfsteer__runs-facts">📸 {previews[r.branch].err}</div>
                          ) : (
                            <>
                              <div className="selfsteer__shots">
                                {previews[r.branch].shots.map((s) => (
                                  <figure key={s.name} className="selfsteer__shot">
                                    <img src={s.dataUrl} alt={`Vorschau: ${s.name}`} loading="lazy" />
                                    <figcaption>{s.name}</figcaption>
                                  </figure>
                                ))}
                              </div>
                              {/* Vision-Slice 3: advisory Opus-Urteil zum Screenshot (verdict ok/concern/unknown). */}
                              {previews[r.branch].vision && (
                                <div className={`selfsteer__vision selfsteer__vision--${previews[r.branch].vision!.verdict}`}>
                                  <strong>
                                    {previews[r.branch].vision!.verdict === 'ok'
                                      ? '✓ Vision: sieht plausibel aus'
                                      : previews[r.branch].vision!.verdict === 'concern'
                                        ? '⚠ Vision: Bedenken'
                                        : '· Vision-Urteil (advisory)'}
                                  </strong>
                                  <pre>{previews[r.branch].vision!.text}</pre>
                                </div>
                              )}
                            </>
                          )
                        )}
                        {r.reviewNote && (
                          <details className="selfsteer__reviewer-note">
                            <summary>Reviewer-Text</summary>
                            <pre>{r.reviewNote}</pre>
                          </details>
                        )}
                        {r.diffStat && <DiffView diff={r.diffStat} />}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {/* 7.27c: Nachtläufe — Headless-Audits (.selfsteer-runs) der CLI menschenlesbar (Fakten, kostenlos). */}
        <div className="selfsteer__section" data-verify="selfsteer-runs">
          <div className="selfsteer__section-title">
            Nachtläufe
            <button
              className="selfsteer__hist-undo"
              onClick={() => void loadRuns()}
              title="Audits neu laden"
              aria-label="Nachtläufe neu laden"
            >
              ⟳
            </button>
          </div>
          {runs.length === 0 ? (
            <p className="selfsteer__empty">
              Noch keine Headless-Läufe. Starte einen über <code>npm run selfsteer:batch</code> bzw.{' '}
              <code>selfsteer-cli</code> — die Audits erscheinen hier zum Morgen-Review.
            </p>
          ) : (
            <>
              <div className="selfsteer__runs-summary">{summarizeRuns(runs)}</div>
              <ul className="selfsteer__hist">
                {runs.map((r, i) => {
                  const meta = runOutcomeMeta(r.outcome)
                  const hasDetail = r.perStep.length > 0 || !!r.diffStat || !!r.reviewNote
                  const open = runOpen === i
                  return (
                    <li key={r.eventsFile || i} className="selfsteer__hist-item">
                      <div
                        className="selfsteer__hist-row"
                        role={hasDetail ? 'button' : undefined}
                        tabIndex={hasDetail ? 0 : undefined}
                        aria-expanded={hasDetail ? open : undefined}
                        onClick={() => hasDetail && setRunOpen(open ? null : i)}
                        onKeyDown={(e) => {
                          if (e.currentTarget !== e.target) return
                          if (hasDetail && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault()
                            setRunOpen(open ? null : i)
                          }
                        }}
                        style={hasDetail ? { cursor: 'pointer' } : undefined}
                      >
                        <span className="selfsteer__hist-caret" aria-hidden="true">
                          {hasDetail ? (open ? '▾' : '▸') : ''}
                        </span>
                        <span className={meta.cls} title={meta.label}>
                          {meta.icon}
                        </span>
                        <span className="selfsteer__hist-task" title={r.goal}>
                          {r.goal}
                        </span>
                        <span className="selfsteer__hist-time">{new Date(r.when).toLocaleString('de-DE')}</span>
                      </div>
                      <div className="selfsteer__runs-facts">{formatRunFacts(r)}</div>
                      {open && hasDetail && (
                        <div className="selfsteer__hist-detail">
                          <button
                            className="selfsteer__copy"
                            data-verify="selfsteer-copy-entry"
                            onClick={(e) => {
                              e.stopPropagation()
                              copyRunSummary(r, `run-${i}`)
                            }}
                            title="Diesen Lauf als Markdown kopieren"
                          >
                            {copied === `run-${i}` ? '✓ kopiert' : '📋 Kopieren'}
                          </button>
                          {/* 7.27c/2: optionale Sonnet-Erzählung (On-Demand) */}
                          {narratives[r.eventsFile] !== undefined ? (
                            narratives[r.eventsFile] ? (
                              <p className="selfsteer__runs-story">{narratives[r.eventsFile]}</p>
                            ) : (
                              <div className="selfsteer__runs-narrate">
                                <span className="selfsteer__runs-facts">
                                  Keine Erzählung verfügbar (evtl. läuft gerade ein anderer Job).
                                </span>
                                <button
                                  className="selfsteer__btn"
                                  disabled={narrating !== null}
                                  onClick={() => void narrateRun(r.eventsFile)}
                                >
                                  Erneut
                                </button>
                              </div>
                            )
                          ) : (
                            <button
                              className="selfsteer__btn"
                              disabled={narrating !== null}
                              onClick={() => void narrateRun(r.eventsFile)}
                              title="Diesen Lauf in Klartext erzählen (Sonnet, On-Demand)"
                            >
                              {narrating === r.eventsFile ? '… erzählt' : '📝 Erzählen'}
                            </button>
                          )}
                          {r.perStep.length > 0 && (
                            <ol className="selfsteer__hist-steps">
                              {r.perStep.map((s, j) => (
                                <li key={j} className={s.outcome === 'passed' ? 'selfsteer__ok' : 'selfsteer__fail'}>
                                  {s.outcome === 'passed' ? '✓' : '✖'} {s.title}
                                  {s.verdict && s.verdict !== 'unknown' && ` · ${s.verdict.toUpperCase()}`}
                                  {s.attempts && s.attempts > 1 ? ` · ${s.attempts} Versuche` : ''}
                                </li>
                              ))}
                            </ol>
                          )}
                          {r.reviewNote && (
                            <details className="selfsteer__reviewer-note" data-verify="reviewer-note">
                              <summary>Reviewer-Text</summary>
                              <pre>{r.reviewNote}</pre>
                            </details>
                          )}
                          {formatUsage(r.usage) && (
                            <div className="selfsteer__hist-usage">💸 {formatUsage(r.usage)}</div>
                          )}
                          {r.diffStat && <DiffView diff={r.diffStat} />}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Aktionsleiste — IMMER sichtbar (fixe Fußzeile, unabhängig von der Inhaltshöhe) */}
      {(phase === 'review' ||
        phase === 'gatefail' ||
        phase === 'applied' ||
        phase === 'planreview' ||
        phase === 'planning' ||
        phase === 'looping') && (
        <div className="selfsteer__footer">
          {/* G5.4: Plan freigeben */}
          {phase === 'planreview' && (
            <>
              <button className="selfsteer__btn selfsteer__btn--primary" onClick={() => void runLoop()}>
                ▶ Loop starten ({steps.length})
              </button>
              <button className="selfsteer__btn" onClick={reset}>
                Verwerfen
              </button>
            </>
          )}
          {/* G5.4: laufenden Plan/Loop abbrechen */}
          {(phase === 'planning' || phase === 'looping') && (
            <button className="selfsteer__btn" onClick={stopLoop}>
              ⏹ Stop
            </button>
          )}
          {phase === 'review' &&
            (autoApplying ? (
              <span className="selfsteer__autobusy">🤖 Auto-Anwenden läuft…</span>
            ) : (
              <>
                <button className="selfsteer__btn selfsteer__btn--primary" onClick={() => void apply()}>
                  ✓ Anwenden (→ main + push)
                </button>
                <button className="selfsteer__btn" onClick={() => void discard()}>
                  Verwerfen
                </button>
              </>
            ))}
          {phase === 'gatefail' && (
            <button className="selfsteer__btn" onClick={() => void discard()}>
              Verwerfen
            </button>
          )}
          {phase === 'applied' &&
            (countdown !== null ? (
              <>
                <button
                  className="selfsteer__btn selfsteer__btn--primary"
                  onClick={() => {
                    cancelCountdown()
                    void window.api.selfsteer.restart()
                  }}
                >
                  Jetzt neu starten
                </button>
                <button className="selfsteer__btn" onClick={cancelCountdown}>
                  Abbrechen ({countdown}s)
                </button>
              </>
            ) : (
              <>
                <button
                  className="selfsteer__btn selfsteer__btn--primary"
                  onClick={() => void window.api.selfsteer.restart()}
                >
                  App neu starten
                </button>
                <button className="selfsteer__btn" onClick={reset}>
                  Fertig
                </button>
              </>
            ))}
        </div>
      )}
    </div>
  )
}
