import { useEffect, useRef, useState } from 'react'
import { EXIT_MS } from './speech-bubble'
import { keywordsFrom, pickReminder, reminderLabel } from './reminder'
import type { SpeechBubble } from './useSpeechBubble'
import type { CharacterState } from './types'
import type { BrainEntry } from '../../../shared/agent'

/** So lange muss die Figur im Leerlauf sein, bevor ein Erinnerungs-Hinweis kommt. */
export const IDLE_REMINDER_MS = 12_000
/** So lange bleibt der Hinweis sichtbar, dann blendet er aus. */
export const REMINDER_HOLD_MS = 7_000

/**
 * 7.26b: Letzter „Ärger"-Text der Session (Fehlermeldung / fehlgeschlagenes Tool) — der Kontext, zu dem die
 * Figur im Leerlauf eine passende Erinnerung sucht. Kein Fehler → '' → später kein Hinweis (Probe).
 */
export function useRecentTrouble(): string {
  const [trouble, setTrouble] = useState('')
  useEffect(() => {
    const off = window.api.agent.onEvent((e) => {
      if (e.kind === 'error') setTrouble(e.message)
      else if (e.kind === 'tool_result' && e.isError) setTrouble(e.content)
    })
    return off
  }, [])
  return trouble
}

/**
 * 7.26b: Idle-Erinnerungs-Hinweis. Ist die Figur länger als IDLE_REMINDER_MS im Leerlauf, blendet sie EINMAL
 * eine zum jüngsten Ärger passende Erinnerung ein — LOKAL gematcht (`pickReminder`), ohne SDK/Kosten. Kein
 * Kontext oder kein guter Treffer → nichts (kein erfundener Hinweis). Jeder Zustands-/Kontextwechsel räumt auf.
 */
export function useIdleReminder(state: CharacterState, context: string): SpeechBubble | null {
  const [bubble, setBubble] = useState<SpeechBubble | null>(null)
  const entriesRef = useRef<BrainEntry[] | null>(null) // Index einmal laden + cachen
  const idleRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let live = true // gegen setState/Timer NACH Cleanup (async Index-Erstladung kann nachlaufen)
    const clearTimers = (): void => {
      for (const r of [idleRef, hideRef, clearRef]) {
        if (r.current) {
          clearTimeout(r.current)
          r.current = null
        }
      }
    }
    const cleanup = (): void => {
      live = false
      clearTimers()
    }
    clearTimers()
    setBubble(null) // jeder Zustands-/Kontextwechsel räumt einen alten Hinweis weg
    if (state !== 'idle') return cleanup

    idleRef.current = setTimeout(() => {
      const kws = keywordsFrom(context)
      if (kws.length === 0) return // kein Kontext → schweigen (Probe)
      const show = (entries: BrainEntry[]): void => {
        if (!live) return // Effekt wurde inzwischen geräumt (Promise lief nach) → nichts mehr zeigen
        const pick = pickReminder(entries, kws)
        if (!pick) return // nichts Passendes → schweigen (Probe)
        setBubble({ text: reminderLabel(pick), out: false, key: performance.now() })
        hideRef.current = setTimeout(() => {
          setBubble((b) => (b ? { ...b, out: true } : b))
          clearRef.current = setTimeout(() => setBubble(null), EXIT_MS)
        }, REMINDER_HOLD_MS)
      }
      if (entriesRef.current) show(entriesRef.current)
      else
        window.api.brain
          .lessons()
          .then((e) => {
            entriesRef.current = e
            show(e)
          })
          .catch(() => {
            entriesRef.current = []
          })
    }, IDLE_REMINDER_MS)

    return cleanup
  }, [state, context])

  return bubble
}
