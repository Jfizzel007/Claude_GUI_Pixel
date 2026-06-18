import { useEffect, useRef, useState } from 'react'

/**
 * Notizen-Tab (Schritt 3.3): freies Textfeld mit Autosave (~500 ms Debounce).
 * Daten als Markdown-Datei im userData-Ordner -> überleben App-Neustarts. Kein Node-Zugriff.
 *
 * Speichern wird NUR durch echte Nutzereingabe (handleChange) ausgelöst — nie durch das initiale
 * Laden (sonst würde der geladene Inhalt sinnlos zurückgeschrieben). `pendingRef` hält ungespeicherte
 * Eingabe; bei Unmount (Tab-Wechsel) wird sie sofort geflusht -> die letzten <500 ms gehen nicht verloren.
 */
export function NotesView(): JSX.Element {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingRef = useRef<string | null>(null) // ungespeicherte Eingabe (null = nichts offen)

  useEffect(() => {
    void window.api.notes.readNote().then(setText)
    // Bei Unmount (Tab-Wechsel) ausstehende Eingabe sichern -> kein Verlust der letzten <500 ms.
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
      if (pendingRef.current !== null) void window.api.notes.writeNote(pendingRef.current)
    }
  }, [])

  function handleChange(value: string): void {
    setText(value)
    pendingRef.current = value
    setStatus('saving')
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void window.api.notes.writeNote(value).then(() => {
        // Nur als gespeichert markieren, wenn seither nichts Neueres getippt wurde.
        if (pendingRef.current === value) pendingRef.current = null
        setStatus('saved')
      })
    }, 500)
  }

  return (
    <div className="notes" data-verify="notizen">
      <header className="notes__head">
        <h2 className="notes__title">✎ Notizen</h2>
        <span className="notes__status" aria-live="polite">
          {status === 'saving' && 'Speichert…'}
          {status === 'saved' && 'Gespeichert ✓'}
        </span>
      </header>
      <textarea
        className="notes__area"
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Markdown-Notizen …"
        spellCheck={false}
      />
    </div>
  )
}
