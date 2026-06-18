// Companion-Auswahl (welche Figur als Maskottchen): persistent in localStorage, app-weit reaktiv.
// Der Umschalt-Button (Sidebar, neben „Design") und der Renderer (SpriteDebug) teilen sich diesen Zustand.
import { useEffect, useState } from 'react'

export type CompanionId = 'character-1' | 'character-2'

/** Auswahlbare Figuren (für den Umschalt-Button). Reihenfolge = Zyklus-Reihenfolge. */
export const COMPANIONS: { id: CompanionId; label: string }[] = [
  { id: 'character-1', label: 'Teufel' },
  { id: 'character-2', label: 'Catgirl' }
]

const KEY = 'cgp-companion'
const EVENT = 'cgp-companion-change'

/** Aktuelle Auswahl (Default character-1). Unbekannter/leerer Wert → Default. */
export function getCompanion(): CompanionId {
  return localStorage.getItem(KEY) === 'character-2' ? 'character-2' : 'character-1'
}

/** Auswahl setzen + alle Hörer (auch andere Komponenten) benachrichtigen. */
export function setCompanion(id: CompanionId): void {
  localStorage.setItem(KEY, id)
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** Zur jeweils anderen Figur umschalten (2er-Zyklus). */
export function toggleCompanion(): void {
  setCompanion(getCompanion() === 'character-1' ? 'character-2' : 'character-1')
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
