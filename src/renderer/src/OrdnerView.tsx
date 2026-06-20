import { useEffect, useState } from 'react'
import type { OnboardingStatus } from '../../shared/agent'

/** Ein gemerktes Projekt (Ordner). In localStorage persistiert. */
interface Project {
  path: string
  name: string
  lastOpened?: number
  pinned?: boolean
}

const STORAGE_KEY = 'cgp-projects'

function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.filter((p) => p && typeof p.path === 'string') : []
  } catch {
    return []
  }
}

function saveProjects(list: Project[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
}

/** Basename eines Pfads (ohne Node-`path`, plattformneutral über / und \). */
function basename(p: string): string {
  return p.split(/[\\/]/).filter(Boolean).pop() || p
}

/** Sortierung: gepinnte zuerst, dann nach lastOpened desc, Einträge ohne lastOpened ans Ende. */
function sortProjects(list: Project[]): Project[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    const ta = a.lastOpened ?? 0
    const tb = b.lastOpened ?? 0
    return tb - ta
  })
}

/**
 * Ordner-Verwaltung (3.x): merkt sich Projekt-Ordner und lädt einen davon als Arbeitsordner ins
 * Dashboard (setzt `cwd` im Hauptprozess). So greift der Agent dann auf `CLAUDE.md`/`PLAN.md`/Gehirn
 * des Projekts zu. „Hinzufügen" wählt einen Ordner per Dialog (wird zugleich aktiv).
 */
export function OrdnerView({ onOpened }: { onOpened: () => void }): JSX.Element {
  const [projects, setProjects] = useState<Project[]>(loadProjects)
  const [activeCwd, setActiveCwd] = useState<string>('')
  const [hint, setHint] = useState<string>('')
  const [pathInput, setPathInput] = useState<string>('')
  const [onboard, setOnboard] = useState<OnboardingStatus | null>(null)
  const [onboardMsg, setOnboardMsg] = useState('')

  async function refreshOnboard(): Promise<void> {
    setOnboard(await window.api.project.onboardStatus())
  }

  useEffect(() => {
    void window.api.folder.get().then(setActiveCwd)
    void refreshOnboard()
  }, [])

  async function addProject(): Promise<void> {
    const result = await window.api.folder.choose()
    if (result.status === 'busy') {
      setHint('Ordnerwechsel während einer laufenden Antwort nicht möglich.')
      return
    }
    if (result.status !== 'changed') return
    const now = Date.now()
    setActiveCwd(result.cwd)
    setProjects((prev) => {
      const exists = prev.some((p) => p.path === result.cwd)
      const next = exists
        ? prev.map((p) => (p.path === result.cwd ? { ...p, lastOpened: now } : p))
        : [...prev, { path: result.cwd, name: basename(result.cwd), lastOpened: now }]
      saveProjects(next)
      return next
    })
    setHint('')
    onOpened()
    await refreshOnboard()
  }

  async function openProject(path: string): Promise<void> {
    const result = await window.api.folder.set(path)
    if (result.status === 'busy') {
      setHint('Ordnerwechsel während einer laufenden Antwort nicht möglich.')
      return
    }
    if (result.status === 'notfound') {
      setHint(`Ordner nicht gefunden: ${path}`)
      return
    }
    const now = Date.now()
    setActiveCwd(result.cwd)
    setProjects((prev) => {
      const next = prev.map((p) => (p.path === path ? { ...p, lastOpened: now } : p))
      saveProjects(next)
      return next
    })
    setHint('')
    onOpened()
    await refreshOnboard()
  }

  async function loadPath(): Promise<void> {
    const trimmed = pathInput.trim()
    if (!trimmed) {
      setHint('Bitte einen Pfad eingeben.')
      return
    }
    const result = await window.api.folder.set(trimmed)
    if (result.status === 'busy') {
      setHint('Ordnerwechsel während einer laufenden Antwort nicht möglich.')
      return
    }
    if (result.status === 'notfound') {
      setHint(`Ordner nicht gefunden: ${trimmed}`)
      return
    }
    // status === 'changed'
    const now = Date.now()
    setActiveCwd(result.cwd)
    setProjects((prev) => {
      const exists = prev.some((p) => p.path === result.cwd)
      const next = exists
        ? prev.map((p) => (p.path === result.cwd ? { ...p, lastOpened: now } : p))
        : [...prev, { path: result.cwd, name: basename(result.cwd), lastOpened: now }]
      saveProjects(next)
      return next
    })
    setPathInput('')
    setHint('')
    onOpened()
    await refreshOnboard()
  }

  function removeProject(path: string): void {
    setProjects((prev) => {
      const next = prev.filter((p) => p.path !== path)
      saveProjects(next)
      return next
    })
  }

  function togglePin(path: string): void {
    setProjects((prev) => {
      const next = prev.map((p) => (p.path === path ? { ...p, pinned: !p.pinned } : p))
      saveProjects(next)
      return next
    })
  }

  const sorted = sortProjects(projects)

  return (
    <div className="catalog" data-verify="ordner">
      <header className="catalog__head">
        <h2 className="catalog__title">📁 Ordner</h2>
        <button className="ordner__add" onClick={() => void addProject()}>
          + Projekt hinzufügen
        </button>
      </header>

      <p className="ordner__active">
        Aktiver Ordner: <strong>{activeCwd || '…'}</strong>
      </p>

      {onboard?.applicable && (
        <div className="ordner__onboard" data-verify="onboarding">
          <p className="ordner__onboard-hint">
            Dieses Projekt ist noch nicht für die GUI eingerichtet (kein <code>vault/</code>).
            Optional einrichten — nichts wird überschrieben.
          </p>
          {onboard.gateSuggestion && (
            <p className="ordner__onboard-hint">
              Erkannter Gate-Befehl: <code>{onboard.gateSuggestion}</code>
            </p>
          )}
          {onboard.envWarning && (
            <p className="ordner__onboard-hint ordner__onboard-warn">
              ⚠ <code>.env</code> ist nicht in <code>.gitignore</code> — vor Commits absichern.
            </p>
          )}
          <button
            className="selfsteer__btn"
            onClick={async () => {
              const r = await window.api.project.onboard({ createVault: true, setGate: true })
              const parts: string[] = []
              if (r.vaultCreated) parts.push('✓ vault/ angelegt')
              if (r.planCreated) parts.push('+ PLAN.md')
              if (r.gateSet) parts.push(`+ Gate-Befehl gesetzt`)
              setOnboardMsg(parts.length > 0 ? parts.join(', ') : 'Nichts zu tun.')
              await refreshOnboard()
            }}
          >
            Projekt einrichten
          </button>
          {onboardMsg && <p className="ordner__onboard-hint">{onboardMsg}</p>}
        </div>
      )}

      <div className="ordner__path-row">
        <input
          className="ordner__path-input"
          type="text"
          placeholder="Pfad eingeben oder einfügen…"
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void loadPath()
          }}
        />
        <button className="ordner__path-btn" onClick={() => void loadPath()}>
          Laden
        </button>
      </div>

      {hint && <p className="ordner__hint">{hint}</p>}

      {sorted.length === 0 ? (
        <p className="catalog__empty">
          {`Noch keine Projekte. Lege oben mit „+ Projekt hinzufügen" einen an — der Agent greift dann auf dessen Dateien (CLAUDE.md, PLAN.md, Gehirn…) zu.`}
        </p>
      ) : (
        <ul className="catalog__list">
          {sorted.map((p) => {
            const active = p.path === activeCwd
            return (
              <li
                key={p.path}
                className={`catalog__row catalog__row--clickable${active ? ' ordner__row--active' : ''}`}
                title={`${p.path}\n→ als Arbeitsordner ins Dashboard laden`}
                role="button"
                tabIndex={0}
                onClick={() => void openProject(p.path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    void openProject(p.path)
                  }
                }}
              >
                <div className="catalog__info">
                  <span className="catalog__name">
                    {p.pinned && <span className="ordner__pin-badge">📌</span>}
                    {p.name}
                    {active && <span className="ordner__badge">aktiv</span>}
                  </span>
                  <span className="catalog__desc">{p.path}</span>
                </div>
                <span className="catalog__pick">Im Dashboard öffnen →</span>
                <button
                  className={`ordner__remove ordner__pin${p.pinned ? ' ordner__pin--on' : ''}`}
                  title={p.pinned ? 'Anpinnen aufheben' : 'Anpinnen'}
                  aria-label={p.pinned ? 'Anpinnen aufheben' : 'Anpinnen'}
                  onClick={(e) => {
                    e.stopPropagation()
                    togglePin(p.path)
                  }}
                >
                  📌
                </button>
                <button
                  className="ordner__remove"
                  title="Aus der Liste entfernen"
                  aria-label="Aus der Liste entfernen"
                  onClick={(e) => {
                    e.stopPropagation()
                    removeProject(p.path)
                  }}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
