import { useEffect, useRef, useState } from 'react'
import type {
  AgentEvent,
  SelfSteerEvent,
  SelfSteerHistoryEntry
} from '../../shared/agent'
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

type Verdict = 'pass' | 'fail' | 'unknown'

interface LogItem {
  kind: 'text' | 'tool'
  text: string
}

/** Verlauf-Outcome → Symbol/Label/CSS-Klasse. */
const OUTCOME: Record<SelfSteerHistoryEntry['outcome'], { icon: string; label: string; cls: string }> = {
  applied: { icon: '✓', label: 'übernommen', cls: 'selfsteer__ok' },
  discarded: { icon: '↩', label: 'verworfen', cls: '' },
  gatefail: { icon: '✖', label: 'Gate rot', cls: 'selfsteer__fail' }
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

  // Live-Events des Laufs (Builder-/Reviewer-Stream + Gate-Ausgabe). Verlauf initial laden.
  useEffect(() => {
    void loadHistory()
    return window.api.selfsteer.onEvent((e: SelfSteerEvent) => {
      if (e.kind === 'agent') {
        reduceEvent(setItems, e.event)
      } else if (e.kind === 'review') {
        reduceEvent(setReviewItems, e.event)
      } else if (e.kind === 'gate') {
        setGateOut((s) => s + e.text)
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

  const busy = phase === 'running' || phase === 'gating' || phase === 'reviewing'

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

  async function apply(auto = false): Promise<void> {
    if (auto) setAutoApplying(true)
    const r = await window.api.selfsteer.apply(auto)
    if (auto) setAutoApplying(false)
    if (r.status === 'applied') {
      setPushed(r.pushed)
      setAutoApplied(auto)
      setMessage('')
      setPhase('applied')
      void loadHistory()
      if (auto) startCountdown() // Countdown-Neustart (abbrechbar)
    } else if (r.status === 'blocked') {
      // Auto-Anwenden verweigert → in der manuellen review-Phase bleiben + Grund zeigen.
      setMessage('Auto-Anwenden übersprungen — ' + r.reason + '. Bitte manuell prüfen.')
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

  function reset(): void {
    cancelCountdown()
    setTask('')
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

  return (
    <div className="selfsteer">
      <header className="selfsteer__head">
        <div className="selfsteer__headrow">
          <h2 className="selfsteer__title">🔧 Self-Steering</h2>
          {/* G5.3: Auto-Anwenden — Opt-in, jederzeit umschaltbar (Kill-Switch) */}
          <label
            className="selfsteer__autorow"
            title="Auto-Anwenden: Bei Reviewer-PASS und ohne Schutzpfade automatisch übernehmen (abbrechbarer Countdown-Neustart). FAIL/unklar und Schutzdateien (selfsteer.ts, ipc.ts, package.json, .env, …) bleiben IMMER manuell."
          >
            <span className="selfsteer__autolabel">Auto-Anwenden bei PASS</span>
            <button
              type="button"
              role="switch"
              aria-checked={autoApply}
              className={`tools__switch${autoApply ? ' tools__switch--on' : ''}`}
              onClick={toggleAutoApply}
            >
              <span className="tools__switch-knob" aria-hidden="true" />
              <span className="tools__switch-text">{autoApply ? 'An' : 'Aus'}</span>
            </button>
          </label>
        </div>
        <span className="selfsteer__sub">
          Die GUI ändert ihren eigenen Code — isoliert (Git-Worktree), mit Gate + deiner Freigabe.
        </span>
      </header>

      {/* Aufgabe */}
      <div className="selfsteer__taskbar">
        <textarea
          className="selfsteer__task"
          placeholder="Was soll die GUI an sich selbst ändern? z. B. eine Zeile in app-brain/capabilities.md ergänzen"
          value={task}
          onChange={(e) => setTask(e.target.value)}
          disabled={busy || phase === 'review' || phase === 'applied'}
        />
        {phase === 'idle' || phase === 'nochange' || phase === 'discarded' ? (
          <button className="selfsteer__btn selfsteer__btn--primary" onClick={() => void start()} disabled={!task.trim()}>
            Start
          </button>
        ) : (
          <button className="selfsteer__btn" onClick={reset} disabled={busy}>
            Neu
          </button>
        )}
      </div>

      {/* Scrollbarer Inhalt (Meldung + Builder + Gate + Diff) */}
      <div className="selfsteer__body">
        {message && <div className="selfsteer__msg">{message}</div>}

        {/* Builder-Transcript */}
        {items.length > 0 && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">Builder {phase === 'running' && '· arbeitet…'}</div>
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
          </div>
        )}

        {/* Gate */}
        {(phase === 'gating' || phase === 'gatefail' || gateOut) && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">
              Gate (verify + build){' '}
              {phase === 'gating' && '· läuft…'}
              {phase === 'gatefail' && <span className="selfsteer__fail">✖ fehlgeschlagen</span>}
              {(phase === 'reviewing' || phase === 'review' || phase === 'applied') && (
                <span className="selfsteer__ok">✓ grün</span>
              )}
            </div>
            <pre ref={gateRef} className="selfsteer__gate">
              {gateOut || '…'}
            </pre>
          </div>
        )}

        {/* Reviewer (G5.2, Doer≠Judge): liest den Diff read-only und urteilt */}
        {(phase === 'reviewing' || phase === 'review') && (reviewItems.length > 0 || phase === 'reviewing') && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">
              Reviewer (frischer Blick){' '}
              {phase === 'reviewing' && '· prüft…'}
              {phase === 'review' && verdict && (
                <span className={VERDICT_BADGE[verdict].cls}>{VERDICT_BADGE[verdict].text}</span>
              )}
            </div>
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
          </div>
        )}

        {/* Diff — bei manueller Freigabe (review) ODER zur Transparenz nach Auto-Anwenden */}
        {(phase === 'review' || (phase === 'applied' && autoApplied)) && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">
              {phase === 'applied' ? 'Automatisch angewandte Änderungen' : 'Änderungen (Diff) — deine Freigabe'}
            </div>
            <DiffView diff={diff} />
          </div>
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
                ? `Neustart in ${countdown}s …`
                : 'Für Main-Prozess-Änderungen ist ein Neustart nötig (Renderer aktualisiert sich per HMR).'}
            </div>
          </div>
        )}

        {/* Verlauf (G5.2): die letzten Selbst-Änderungen mit Outcome + Reviewer-Urteil */}
        {history.length > 0 && (
          <div className="selfsteer__section">
            <div className="selfsteer__section-title">Verlauf</div>
            <ul className="selfsteer__hist">
              {history.map((h, i) => (
                <li key={i} className="selfsteer__hist-row">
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
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Aktionsleiste — IMMER sichtbar (fixe Fußzeile, unabhängig von der Inhaltshöhe) */}
      {(phase === 'review' || phase === 'gatefail' || phase === 'applied') && (
        <div className="selfsteer__footer">
          {phase === 'review' &&
            (autoApplying ? (
              <span className="selfsteer__autobusy">🤖 Auto-Anwenden läuft …</span>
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
