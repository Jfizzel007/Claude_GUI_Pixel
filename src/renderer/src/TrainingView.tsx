// Training-Tab (Schritt 6.3/6.4): Echte Daten aus ~/.claude/training/ via IPC.
// computeLevel, Sparkline, Gehirn-Viewer bleiben unverändert.
import { useEffect, useRef, useState } from 'react'
import MarkdownIt from 'markdown-it'
import { computeLevel } from './training/level'
import type { TrainingProgress, TrainingRequest, TrainingSpecialist } from '../../shared/agent'

// markdown-it ohne Roh-HTML — kein XSS.
const md = new MarkdownIt({ html: false, linkify: true })

// ---- Sparkline (SVG) -------------------------------------------------------

interface SparklineProps {
  scores: number[]
  /** Breite der SVG-Ausgabe in px. */
  width: number
  /** Höhe der SVG-Ausgabe in px. */
  height: number
}

function Sparkline({ scores, width, height }: SparklineProps): JSX.Element {
  if (scores.length === 0) {
    return (
      <span className="training__sparkline-empty">noch keine Läufe</span>
    )
  }

  // x gleichmäßig verteilt, y invertiert (oben = hoher Score).
  const points = scores
    .map((score, i) => {
      const x =
        scores.length === 1
          ? width / 2
          : (i / (scores.length - 1)) * width
      const y = height - (score / 100) * height
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg
      className="training__sparkline"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="var(--c-cyan)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

// ---- Spezialist-Karte -------------------------------------------------------

interface SpecialistCardProps {
  specialist: TrainingSpecialist
  active: boolean
  onClick: () => void
}

function SpecialistCard({ specialist, active, onClick }: SpecialistCardProps): JSX.Element {
  const { level, rollingAvg, progress } = computeLevel(specialist.scores)
  const isUntrained = level === 0 && specialist.scores.length === 0
  const nextLevel = level + 1

  // XP-Balken-Beschriftung.
  let xpLabel: string
  if (level === 5) {
    xpLabel = `Ø ${rollingAvg.toFixed(0)} — Meister`
  } else if (isUntrained) {
    xpLabel = 'Noch kein Training'
  } else {
    xpLabel = `Ø ${rollingAvg.toFixed(0)} → L${nextLevel}`
  }

  return (
    <button
      type="button"
      className={`training__card${active ? ' training__card--active' : ''}`}
      onClick={onClick}
    >
      <div className="training__card-top">
        <span className="training__name">{specialist.name}</span>
        <span
          className={`training__badge${level === 0 ? ' training__badge--zero' : ''}`}
        >
          {level === 0 ? 'untrainiert' : `Lv ${level}`}
        </span>
      </div>
      <span className="training__domain">{specialist.domain}</span>
      <div className="training__xp">
        <div
          className="training__xp-bar"
          style={{ width: `${(progress * 100).toFixed(1)}%` }}
          role="progressbar"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      <div className="training__xp-label">{xpLabel}</div>
      <Sparkline scores={specialist.scores} width={120} height={28} />
    </button>
  )
}

// ---- Trainings-Steuerung ----------------------------------------------------

interface TrainingsFormProps {
  specialist: TrainingSpecialist
  trainingProgress: TrainingProgress | null
  now: number
}

function TrainingsForm({ specialist, trainingProgress, now }: TrainingsFormProps): JSX.Element {
  const [reference, setReference] = useState('')
  const [runs, setRuns] = useState(5)
  const [judge, setJudge] = useState('streng-anker')
  const [inspiration, setInspiration] = useState<string[]>([])
  const [saved, setSaved] = useState(false)

  // Beim Mount / Spezialist-Wechsel: bestehenden Auftrag laden und Formular vorbefüllen.
  useEffect(() => {
    setSaved(false)
    try {
      const p = window.api.training.getRequest?.(specialist.name)
      if (p) {
        void p.then((req: TrainingRequest | null) => {
          if (req) {
            setReference(req.reference)
            setRuns(req.runs)
            setJudge(req.judge || 'streng-anker')
            setInspiration(req.inspiration)
          } else {
            setReference('')
            setRuns(5)
            setJudge('streng-anker')
            setInspiration([])
          }
        }).catch(() => {/* ignorieren */})
      }
    } catch {
      // Bridge noch nicht bereit — ignorieren.
    }
  }, [specialist.name])

  const handlePickReference = (): void => {
    try {
      const p = window.api.training.pickFiles?.(false)
      if (p) {
        void p.then((files: string[]) => {
          if (files[0]) setReference(files[0])
        }).catch(() => {/* ignorieren */})
      }
    } catch {/* ignorieren */}
  }

  const handlePickInspiration = (): void => {
    try {
      const p = window.api.training.pickFiles?.(true)
      if (p) {
        void p.then((files: string[]) => {
          if (files.length > 0) setInspiration(files)
        }).catch(() => {/* ignorieren */})
      }
    } catch {/* ignorieren */}
  }

  const handleRemoveInspiration = (idx: number): void => {
    setInspiration((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSave = (): void => {
    if (!reference) return
    const req: TrainingRequest = {
      reference,
      runs,
      judge,
      inspiration,
      requestedAtMs: Date.now(),
      status: 'queued'
    }
    try {
      const p = window.api.training.saveRequest?.(specialist.name, req)
      if (p) {
        void p.then(() => setSaved(true)).catch(() => {/* ignorieren */})
      }
    } catch {/* ignorieren */}
  }

  // Balken-Interpolation — identisch zur SpecialistDetail-Logik.
  function clampVal(x: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, x))
  }
  let overallPercent = 0
  if (trainingProgress?.running) {
    const { current, total, startedAtMs, avgRunMs } = trainingProgress
    const frac = avgRunMs > 0 ? clampVal((now - startedAtMs) / avgRunMs, 0, 1) : 0
    const overall = total > 0 ? clampVal((current - 1 + frac) / total, 0, 1) : 0
    overallPercent = overall * 100
  }

  const isActive = trainingProgress?.running === true
  const refBasename = reference ? reference.split(/[\\/]/).pop() ?? reference : ''

  return (
    <div className="training__ctrl">
      {/* Status-Pille */}
      <div className={`training__status-pill${isActive ? ' training__status-pill--active' : ''}`}>
        {isActive ? '● Training aktiv' : '○ Bereit'}
      </div>

      {/* Lauf x/N + Balken */}
      <div className="training__ctrl-progress">
        {trainingProgress?.running ? (
          <>
            <span className="training__ctrl-progress-label">
              Lauf {trainingProgress.current}/{trainingProgress.total}
              {trainingProgress.label ? ` · ${trainingProgress.label}` : ''}
            </span>
            <div className="training__progress-track">
              <div
                className="training__progress-bar"
                style={{ width: `${overallPercent.toFixed(1)}%` }}
                role="progressbar"
                aria-valuenow={Math.round(overallPercent)}
                aria-valuemin={0}
                aria-valuemax={100}
              />
            </div>
          </>
        ) : (
          <span className="training__ctrl-progress-idle">—</span>
        )}
      </div>

      {/* Formular */}
      <div className="training__form">
        <h3 className="training__form-title">Neues Training</h3>

        {/* Referenz */}
        <label className="training__form-label">
          Referenz-Bild
        </label>
        <div className="training__form-row">
          <span className="training__form-path" title={reference}>
            {refBasename || 'kein Bild gewählt'}
          </span>
          <button type="button" className="training__form-btn" onClick={handlePickReference}>
            Bild wählen…
          </button>
        </div>

        {/* Anzahl Läufe */}
        <label className="training__form-label" htmlFor={`runs-${specialist.name}`}>
          Anzahl Läufe
        </label>
        <input
          id={`runs-${specialist.name}`}
          className="training__form-input"
          type="number"
          min={1}
          max={20}
          value={runs}
          onChange={(e) => {
            const v = parseInt(e.target.value, 10)
            if (!isNaN(v) && v >= 1 && v <= 20) setRuns(v)
          }}
        />

        {/* Judge */}
        <label className="training__form-label" htmlFor={`judge-${specialist.name}`}>
          Bewertungs-Modus
        </label>
        <select
          id={`judge-${specialist.name}`}
          className="training__form-select"
          value={judge}
          onChange={(e) => setJudge(e.target.value)}
        >
          <option value="streng-anker">Streng (Anker-geeicht)</option>
          <option value="standard">Standard</option>
        </select>

        {/* Inspiration */}
        <label className="training__form-label">
          Inspirations-Beispiele
        </label>
        {inspiration.length > 0 && (
          <ul className="training__form-inspiration-list">
            {inspiration.map((f, i) => (
              <li key={i} className="training__form-inspiration-item">
                <span className="training__form-path" title={f}>
                  {f.split(/[\\/]/).pop() ?? f}
                </span>
                <button
                  type="button"
                  className="training__form-remove"
                  onClick={() => handleRemoveInspiration(i)}
                  aria-label="Entfernen"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="training__form-btn" onClick={handlePickInspiration}>
          Bilder wählen…
        </button>

        {/* Speichern */}
        <button
          type="button"
          className="training__form-btn training__form-btn--primary"
          onClick={handleSave}
          disabled={!reference}
        >
          Training-Auftrag erstellen
        </button>

        {/* Bestätigungs-Hinweis */}
        {saved && (
          <p className="training__form-confirm">
            {'✓'} Auftrag gespeichert &mdash; sag Claude &bdquo;starte Training&ldquo; (oder &bdquo;weiter&ldquo;)
          </p>
        )}
      </div>
    </div>
  )
}

// ---- Detailansicht ----------------------------------------------------------

interface DetailProps {
  specialist: TrainingSpecialist
  trainingProgress: TrainingProgress | null
  now: number
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x))
}

function SpecialistDetail({ specialist, trainingProgress, now }: DetailProps): JSX.Element {
  const { level, rollingAvg, runs, progress } = computeLevel(specialist.scores)
  const brainHtml = specialist.brain ? md.render(specialist.brain) : ''

  // Balken-Interpolation (grob) — nur während running.
  let overallPercent = 0
  if (trainingProgress?.running) {
    const { current, total, startedAtMs, avgRunMs } = trainingProgress
    const frac = avgRunMs > 0 ? clamp((now - startedAtMs) / avgRunMs, 0, 1) : 0
    const overall = total > 0 ? clamp((current - 1 + frac) / total, 0, 1) : 0
    overallPercent = overall * 100
  }

  return (
    <div className="training__detail">
      {/* Trainings-Steuerung — oben, über allen weiteren Detail-Infos */}
      <TrainingsForm specialist={specialist} trainingProgress={trainingProgress} now={now} />

      <h2 className="training__detail-title">
        {specialist.name}
        <span className="training__detail-domain"> · {specialist.domain}</span>
      </h2>

      {/* Laufendes-Training-Banner */}
      {trainingProgress?.running && (
        <div className="training__progress" role="status">
          <span className="training__progress-label">
            ≈ Lauf {trainingProgress.current}/{trainingProgress.total} · {trainingProgress.label}
          </span>
          <div className="training__progress-track">
            <div
              className="training__progress-bar"
              style={{ width: `${overallPercent.toFixed(1)}%` }}
              role="progressbar"
              aria-valuenow={Math.round(overallPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
        </div>
      )}

      {/* Level + XP-Infos */}
      <div className="training__detail-meta">
        <span className="training__detail-level">
          {level === 0 ? 'untrainiert' : `Level ${level}`}
        </span>
        <span className="training__detail-runs">{runs} Läufe gesamt</span>
        {runs > 0 && (
          <span className="training__detail-avg">
            Ø {rollingAvg.toFixed(1)} (letztes Fenster)
          </span>
        )}
        {level < 5 && level > 0 && (
          <span className="training__detail-progress">
            {(progress * 100).toFixed(0)} % zu L{level + 1}
          </span>
        )}
        {level === 5 && (
          <span className="training__detail-progress training__detail-progress--max">Meister</span>
        )}
      </div>

      {/* Große Verlaufskurve */}
      <div className="training__chart">
        {specialist.scores.length === 0 ? (
          <p className="training__chart-empty">Noch keine Läufe aufgezeichnet.</p>
        ) : (
          <Sparkline scores={specialist.scores} width={400} height={80} />
        )}
      </div>

      {/* Ergebnis-Ordner öffnen */}
      <button
        type="button"
        className="training__open-folder"
        onClick={() => void window.api.training.openFolder?.(specialist.name)}
      >
        📂 Ergebnis-Ordner öffnen
      </button>

      {/* Gehirn-Viewer */}
      <h3 className="training__brain-title">Gehirn</h3>
      {specialist.brain ? (
        <div
          className="training__brain gehirn__content"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: brainHtml }}
        />
      ) : (
        <p className="training__brain-empty">Noch keine Lessons im Gehirn.</p>
      )}
    </div>
  )
}

// ---- Haupt-View -------------------------------------------------------------

export function TrainingView(): JSX.Element {
  const [specialists, setSpecialists] = useState<TrainingSpecialist[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [trainingProgress, setTrainingProgress] = useState<TrainingProgress | null>(null)
  const [now, setNow] = useState<number>(() => Date.now())
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Fortschritt für aktuell gewählten Spezialisten laden. DEFENSIV: fehlt die Preload-Bridge
  // (z. B. nach reinem Renderer-HMR ohne App-Neustart), darf das NICHT die ganze App abstürzen
  // lassen (sonst weißer Screen). Optional-Chaining + Catch -> dann eben kein Banner.
  const loadProgress = (name: string): void => {
    try {
      const p = window.api.training.progress?.(name)
      if (p) void p.then(setTrainingProgress).catch(() => setTrainingProgress(null))
    } catch {
      setTrainingProgress(null)
    }
  }

  useEffect(() => {
    // Initiales Laden.
    void window.api.training.list().then((data) => {
      setSpecialists(data)
      setSelectedIndex(0)
      if (data[0]) loadProgress(data[0].name)
    })

    // Live-Updates: bei Dateiänderungen in ~/.claude/training/ neu laden.
    const unsubscribe = window.api.training.onChange(() => {
      void window.api.training.list().then((data) => {
        setSpecialists(data)
        // Auswahl clampen, falls die Liste schrumpft (gelöschter Spezialist).
        setSelectedIndex((i) => {
          const clamped = Math.min(i, Math.max(0, data.length - 1))
          if (data[clamped]) loadProgress(data[clamped].name)
          return clamped
        })
      })
    })

    return unsubscribe
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fortschritt bei Spezialist-Wechsel neu laden.
  useEffect(() => {
    const s = specialists[selectedIndex]
    if (s) loadProgress(s.name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, specialists])

  // Tick-Interval: läuft nur während eines aktiven Trainings.
  useEffect(() => {
    if (trainingProgress?.running) {
      intervalRef.current = setInterval(() => {
        setNow(Date.now())
      }, 250)
    } else {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [trainingProgress?.running])

  const selected = specialists[selectedIndex]

  // Leerer Zustand: noch keine Spezialisten vorhanden.
  if (specialists.length === 0) {
    return (
      <div className="training">
        <nav className="training__list" aria-label="Spezialisten">
          <h2 className="training__list-title">★ Training</h2>
        </nav>
        <div className="training__empty">
          Noch keine trainierten Spezialisten — starte eine Trainingsrunde.
        </div>
      </div>
    )
  }

  return (
    <div className="training">
      {/* Linke Spalte: Spezialisten-Liste */}
      <nav className="training__list" aria-label="Spezialisten">
        <h2 className="training__list-title">★ Training</h2>
        {specialists.map((s, i) => (
          <SpecialistCard
            key={s.name}
            specialist={s}
            active={i === selectedIndex}
            onClick={() => setSelectedIndex(i)}
          />
        ))}
      </nav>

      {/* Rechter Bereich: Detail */}
      {selected && (
        <SpecialistDetail
          specialist={selected}
          trainingProgress={trainingProgress}
          now={now}
        />
      )}
    </div>
  )
}
