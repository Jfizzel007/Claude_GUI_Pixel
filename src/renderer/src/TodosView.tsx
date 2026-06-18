import { useEffect, useRef, useState } from 'react'
import type { TodoItem } from '../../shared/agent'

/** Internes Item mit lokaler id (nur für React-Keys — wird nie persistiert). */
interface TodoRow extends TodoItem {
  id: string
}

function toRow(item: TodoItem): TodoRow {
  return { ...item, id: crypto.randomUUID() }
}

/**
 * TODOs-Tab (Schritt 3.3): persistierte Checkliste im userData-Ordner. Jede Mutation
 * löst sofort ein writeTodos aus -> Daten überleben App-Neustarts. Kein Node-Zugriff.
 */
export function TodosView(): JSX.Element {
  const [rows, setRows] = useState<TodoRow[]>([])
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  // Beim Mount aus Datei laden.
  useEffect(() => {
    void window.api.notes.readTodos().then((items) => setRows(items.map(toRow)))
  }, [])

  function persist(next: TodoRow[]): void {
    void window.api.notes.writeTodos(next.map(({ text, done }) => ({ text, done })))
  }

  function add(): void {
    const text = input.trim()
    if (!text) return
    const next = [...rows, toRow({ text, done: false })]
    setRows(next)
    persist(next)
    setInput('')
    inputRef.current?.focus()
  }

  function toggle(id: string): void {
    const next = rows.map((r) => (r.id === id ? { ...r, done: !r.done } : r))
    setRows(next)
    persist(next)
  }

  function remove(id: string): void {
    const next = rows.filter((r) => r.id !== id)
    setRows(next)
    persist(next)
  }

  return (
    <div className="todos" data-verify="todos">
      <header className="todos__head">
        <h2 className="todos__title">☑ TODOs</h2>
        <p className="todos__hint">Einträge bleiben nach einem Neustart erhalten.</p>
      </header>

      <div className="todos__add">
        <input
          ref={inputRef}
          className="todos__input"
          type="text"
          placeholder="Neue Aufgabe …"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add() }}
        />
        <button type="button" className="todos__add-btn" onClick={add}>
          Hinzufügen
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="todos__empty">Noch keine Aufgaben — trage oben eine ein.</p>
      ) : (
        <ul className="todos__list">
          {rows.map((row) => (
            <li key={row.id} className={`todos__row${row.done ? ' todos__row--done' : ''}`}>
              <input
                type="checkbox"
                className="todos__check"
                checked={row.done}
                onChange={() => toggle(row.id)}
                aria-label={row.done ? `Erledigt: ${row.text}` : `Offen: ${row.text}`}
              />
              <span className="todos__text">{row.text}</span>
              <button
                type="button"
                className="todos__del"
                onClick={() => remove(row.id)}
                title="Löschen"
                aria-label={`Aufgabe löschen: ${row.text}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
