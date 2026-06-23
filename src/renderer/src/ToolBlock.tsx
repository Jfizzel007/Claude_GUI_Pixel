import { memo, useEffect, useState } from 'react'
import { parseSpritePaths } from './transcript'
import type { ToolItem } from './transcript'
import { DiffView } from './DiffView'
import { toolInputDiff } from './diffmodel'

/** 7.30c: Inline-Vorschau eines erzeugten Sprites + „Exportieren" (Save-Dialog). */
function SpritePreview({ path }: { path: string }): JSX.Element {
  const [url, setUrl] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let live = true
    void window.api.pixellab.readPng(path).then((u) => {
      if (live) setUrl(u)
    })
    return () => {
      live = false
    }
  }, [path])

  async function doExport(): Promise<void> {
    const r = await window.api.pixellab.exportPng(path)
    setMsg(r.saved ? `✓ ${r.dest}` : r.error ? `Fehler: ${r.error}` : 'abgebrochen')
  }

  return (
    <div className="sprite-export">
      {url ? (
        <img className="sprite-export__img" src={url} alt={path.split(/[\\/]/).pop()} />
      ) : (
        <span className="sprite-export__missing">Vorschau nicht verfügbar</span>
      )}
      <div className="sprite-export__row">
        <span className="sprite-export__name" title={path}>
          {path.split(/[\\/]/).pop()}
        </span>
        <button className="sprite-export__btn" onClick={() => void doExport()} title="Sprite speichern unter…">
          💾 Exportieren
        </button>
        {msg && <span className="sprite-export__msg">{msg}</span>}
      </div>
    </div>
  )
}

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
// memo: re-rendert NUR bei neuer `item`-Referenz (Reducer in transcript.ts halten fertige Items stabil) →
// kein per-Tastendruck/Token-Re-Synth von toolInputDiff/parseSpritePaths für die ganze Historie. Nur die
// `item`-Prop kreuzt die Grenze (kein Callback) → memo bailt sauber aus.
export const ToolBlock = memo(function ToolBlock({ item }: { item: ToolItem }): JSX.Element {
  const [open, setOpen] = useState(false)
  const summary = summarize(item.input)
  const sprites = parseSpritePaths(item) // 7.30c: erzeugte Sprites → Vorschau + Export
  // Sprint A: Edit/Write zeigen ihre Änderung sofort als Diff (sonst null → rohe JSON-Eingabe).
  const editDiff = toolInputDiff(item.name, item.input)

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
      {/* 7.30c: Sprite-Vorschau + Export immer sichtbar (unabhängig vom Aufklappen). */}
      {sprites.length > 0 && (
        <div className="sprite-export__list">
          {sprites.map((p) => (
            <SpritePreview key={p} path={p} />
          ))}
        </div>
      )}
      {open && (
        <div className="tool__detail">
          {editDiff !== null ? (
            <>
              <div className="tool__label">Änderung</div>
              <DiffView diff={editDiff} />
            </>
          ) : (
            <>
              <div className="tool__label">Eingabe</div>
              <pre className="tool__pre">{JSON.stringify(item.input, null, 2)}</pre>
            </>
          )}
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
})
