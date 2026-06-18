// Companion-Auswahl (welche Figur als Maskottchen): persistent in localStorage, app-weit reaktiv.
// Der Umschalt-Button (Sidebar, neben „Design") und der Renderer (SpriteDebug) teilen sich diesen Zustand.
import { useEffect, useState } from 'react'

export type CompanionId = 'nun-maid' | 'character-1'

/** Auswahlbare Figuren (für den Umschalt-Button). Reihenfolge = Zyklus-Reihenfolge. */
export const COMPANIONS: { id: CompanionId; label: string }[] = [
  { id: 'nun-maid', label: 'Nonne' },
  { id: 'character-1', label: 'Chibi' }
]

const KEY = 'cgp-companion'
const EVENT = 'cgp-companion-change'

/** Aktuelle Auswahl (Default nun-maid). Unbekannter/leerer Wert → Default. */
export function getCompanion(): CompanionId {
  return localStorage.getItem(KEY) === 'character-1' ? 'character-1' : 'nun-maid'
}

/** Auswahl setzen + alle Hörer (auch andere Komponenten) benachrichtigen. */
export function setCompanion(id: CompanionId): void {
  localStorage.setItem(KEY, id)
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** Zur jeweils anderen Figur umschalten (2er-Zyklus). */
export function toggleCompanion(): void {
  setCompanion(getCompanion() === 'nun-maid' ? 'character-1' : 'nun-maid')
}

/** Reaktiver Hook: liefert die aktuelle Auswahl, aktualisiert bei Wechsel (eigenes Event + storage). */
export function useCompanion(): CompanionId {
  const [id, setId] = useState<CompanionId>(() => getCompanion())
  useEffect(() => {
    const on = (): void => setId(getCompanion())
    window.addEventListener(EVENT, on)
    window.addEventListener('storage', on)
    return () => {
      window.removeEventListener(EVENT, on)
      window.removeEventListener('storage', on)
    }
  }, [])
  return id
}
