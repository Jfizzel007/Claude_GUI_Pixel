import { useState } from 'react'
import type { ToolItem } from './transcript'

/** Erstes vorhandenes String-Feld als Kurzfassung — deckt die gängigen Tools + Unbekanntes ab. */
function summarize(input: Record<string, unknown>): string {
  for (const key of ['file_path', 'command', 'pattern', 'url', 'query', 'path', 'prompt']) {
    const value = input[key]
    if (typeof value === 'string' && value !== '') return value
  }
  return ''
}

/** Grobes Emoji-Icon je Tool-Familie (Rohstil bis Meilenstein 2 — dann Pixel-Icons). */
function icon(name: string): string {
  if (name === 'Read') return '📖'
  if (name === 'Write' || name === 'Edit') return '✏️'
  if (name === 'Bash') return '▶️'
  if (name === 'Glob' || name === 'Grep') return '🔎'
  if (name === 'WebFetch' || name === 'WebSearch') return '🌐'
  return '🔧'
}

const STATUS_LABEL: Record<ToolItem['state'], string> = {
  pending: 'läuft…',
  done: 'fertig',
  error: 'fehlgeschlagen'
}

/**
 * Grafischer, ein-/ausklappbarer Block für einen Tool-Aufruf. Kopf = Icon + Name + Kurzfassung +
 * Status; aufgeklappt = vollständige Eingabe (JSON) und Ergebnis. Unbekannte Tool-Namen erhalten
 * ein generisches Icon und denselben Aufbau (kein Sonderweg, Robustheitsregel).
 */
export function ToolBlock({ item }: { item: ToolItem }): JSX.Element {
  const [open, setOpen] = useState(false)
  const summary = summarize(item.input)

  return (
    <div className={`tool tool--${item.state}`}>
      <button
        type="button"
        className="tool__head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tool__chevron">{open ? '▾' : '▸'}</span>
        <span className="tool__icon">{icon(item.name)}</span>
        <span className="tool__name">{item.name}</span>
        {summary && <span className="tool__summary">{summary}</span>}
        <span className={`tool__status tool__status--${item.state}`}>{STATUS_LABEL[item.state]}</span>
      </button>
      {open && (
        <div className="tool__detail">
          <div className="tool__label">Eingabe</div>
          <pre className="tool__pre">{JSON.stringify(item.input, null, 2)}</pre>
          {item.state !== 'pending' && (
            <>
              <div className="tool__label">Ergebnis</div>
              <pre className="tool__pre">{item.result || '(leer)'}</pre>
            </>
          )}
        </div>
      )}
    </div>
  )
}
