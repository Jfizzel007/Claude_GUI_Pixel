import { useEffect, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { CatalogEntry } from '../../shared/agent'

interface Props {
  kind: 'agents' | 'skills'
  // 3.x: optional — Klick auf einen Eintrag (Agents) wählt ihn fürs Dashboard aus.
  onPick?: (entry: CatalogEntry) => void
}

const TITLE: Record<Props['kind'], string> = {
  agents: '🤖 Agents',
  skills: '✦ Skills'
}

const EMPTY_MSG: Record<Props['kind'], { user: string; project: string }> = {
  agents: {
    user: 'Keine Agents auf Benutzer-Ebene (~/.claude/agents).',
    project: 'Keine Agents auf Projekt-Ebene in diesem Ordner.'
  },
  skills: {
    user: 'Keine Skills auf Benutzer-Ebene (~/.claude/skills).',
    project: 'Keine Skills auf Projekt-Ebene in diesem Ordner.'
  }
}

/**
 * Agents- und Skills-Tab (Schritt 3.2): zeigt installierte Agents bzw. Skills
 * aus Benutzer-Ebene und Projekt-Ebene — mit Name, Beschreibung und Quellpfad (Tooltip).
 * Kein Node-Zugriff; alles über window.api.
 */
export function CatalogView({ kind, onPick }: Props): JSX.Element {
  const [entries, setEntries] = useState<CatalogEntry[]>([])
  const [cwd, setCwd] = useState<string>('')
  const [loading, setLoading] = useState(true)

  // Eine Eintrags-Zeile — bei vorhandenem onPick anklickbar (Tastatur: Enter/Space).
  function renderRow(entry: CatalogEntry): JSX.Element {
    const clickable = Boolean(onPick)
    return (
      <li
        key={entry.source}
        className={`catalog__row${clickable ? ' catalog__row--clickable' : ''}`}
        title={clickable ? `${entry.source}\n→ im Dashboard mit diesem Agenten schreiben` : entry.source}
        {...(clickable
          ? {
              role: 'button' as const,
              tabIndex: 0,
              onClick: () => onPick?.(entry),
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onPick?.(entry)
                }
              }
            }
          : {})}
      >
        <div className="catalog__info">
          <span className="catalog__name">{entry.name}</span>
          {entry.description && <span className="catalog__desc">{entry.description}</span>}
        </div>
        {clickable && <span className="catalog__pick">Im Dashboard nutzen →</span>}
      </li>
    )
  }

  useEffect(() => {
    setLoading(true)
    Promise.all([window.api.catalog[kind](), window.api.folder.get()])
      .then(([list, folder]) => {
        setEntries(list)
        setCwd(folder)
      })
      .catch(() => {
        setEntries([])
      })
      .finally(() => setLoading(false))
  }, [kind])

  const userEntries = entries.filter((e) => e.scope === 'user')
  const projectEntries = entries.filter((e) => e.scope === 'project')

  const msgs = EMPTY_MSG[kind]

  return (
    <div className="catalog" data-verify={`catalog-${kind}`}>
      <header className="catalog__head">
        <h2 className="catalog__title">{TITLE[kind]}</h2>
      </header>

      {loading ? (
        <p className="catalog__loading">Lade…</p>
      ) : (
        <>
          <section className="catalog__section">
            <h3 className="catalog__section-title">Benutzer-Ebene (~/.claude)</h3>
            {userEntries.length === 0 ? (
              <p className="catalog__empty">{msgs.user}</p>
            ) : (
              <ul className="catalog__list">{userEntries.map(renderRow)}</ul>
            )}
          </section>

          <section className="catalog__section">
            <h3 className="catalog__section-title">
              Projekt-Ebene{cwd ? ` (${cwd})` : ''}
            </h3>
            {projectEntries.length === 0 ? (
              <p className="catalog__empty">{msgs.project}</p>
            ) : (
              <ul className="catalog__list">{projectEntries.map(renderRow)}</ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
