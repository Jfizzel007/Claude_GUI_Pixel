import { useEffect, useState } from 'react'
import type { BgJobStatus } from '../../shared/agent'

const KIND_LABEL: Record<BgJobStatus['kind'], string> = {
  selfsteer: 'Self-Steering',
  training: 'Training'
}

/** ms → „m:ss" (Laufzeit). */
function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * 7.29b: tab-übergreifender Hintergrund-Job-Indikator. Zeigt einen laufenden Self-Steering-/Trainingslauf
 * (Art · Ziel · Laufzeit live · Stop), während man im Chat o. Ä. weiterarbeitet — der greifbare Beweis der
 * Entkopplung (7.29a). Rendert nichts, solange kein Hintergrund-Job läuft.
 */
export function JobIndicator(): JSX.Element | null {
  const [job, setJob] = useState<BgJobStatus | null>(null)
  const [now, setNow] = useState<number>(() => Date.now())

  // Status vom Hauptprozess abonnieren (push bei Start/Ende eines bg-Jobs).
  useEffect(() => window.api.jobs.onStatus(setJob), [])

  // Laufzeit live ticken — NUR solange ein Job läuft (kein Dauer-Timer im Leerlauf).
  useEffect(() => {
    if (!job) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [job])

  if (!job) return null
  return (
    <div className="jobind" role="status" aria-live="polite">
      <span className="jobind__pulse" aria-hidden="true" />
      <span className="jobind__kind">{KIND_LABEL[job.kind]} läuft</span>
      <span className="jobind__label" title={job.label}>
        {job.label}
      </span>
      <span className="jobind__time">{formatElapsed(now - job.since)}</span>
      <button className="jobind__stop" onClick={() => void window.api.jobs.stop()} title="Hintergrund-Job stoppen">
        ■ Stop
      </button>
    </div>
  )
}
