import { useEffect, useRef, useState } from 'react'
import { EXIT_MS, HOLD_MS, lineFor, moodLineFor, shouldSpeak } from './speech-bubble'
import type { CharacterState } from './types'
import type { Mood } from './mood-state'

/** Eine sichtbare Sprechblase. `out` = in Ausblend-Phase; `key` startet die Einblend-Animation neu. */
export interface SpeechBubble {
  text: string
  out: boolean
  key: number
}

/**
 * Sprechblasen-Steuerung (5.4): leitet aus den Zustands-Wechseln (`useCharacterState`) kurze
 * Kommentare ab. Reine Entscheidung in `shouldSpeak`/`lineFor` (getestet); hier nur die Timer:
 * HOLD_MS sichtbar -> Ausblend-Phase (`out`) -> nach EXIT_MS entfernt. Drosselung in `shouldSpeak`
 * verhindert die Blasen-Flut bei vielen schnellen Events.
 */
export function useSpeechBubble(state: CharacterState, mood: Mood = 'neutral'): SpeechBubble | null {
  const [bubble, setBubble] = useState<SpeechBubble | null>(null)
  const lastAtRef = useRef(0)
  const prevRef = useRef<CharacterState>('idle')
  const prevMoodRef = useRef<Mood>('neutral')
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const prev = prevRef.current
    const prevMood = prevMoodRef.current
    prevRef.current = state
    prevMoodRef.current = mood
    const now = performance.now()

    // 7.26a: Ein Stimmungs-WECHSEL (worried/happy) hat Vorrang und umgeht die Drosselung — selten + wichtig.
    // Sonst die normale Zustands-Blase (gedrosselt). `neutral` (kein Pool) und „kein Wechsel" → schweigen.
    let text: string | null = null
    if (mood !== prevMood) text = moodLineFor(mood, Math.random())
    if (text === null) {
      if (!shouldSpeak(prev, state, lastAtRef.current, now)) return
      text = lineFor(state, Math.random())
    }
    if (text === null) return

    lastAtRef.current = now
    if (hideRef.current !== null) clearTimeout(hideRef.current)
    if (clearRef.current !== null) clearTimeout(clearRef.current)

    setBubble({ text, out: false, key: now })
    hideRef.current = setTimeout(() => {
      setBubble((b) => (b ? { ...b, out: true } : b))
      clearRef.current = setTimeout(() => setBubble(null), EXIT_MS)
    }, HOLD_MS)
  }, [state, mood])

  // Timer beim Unmount aufräumen (kein Leak / kein setState nach Unmount).
  useEffect(
    () => () => {
      if (hideRef.current !== null) clearTimeout(hideRef.current)
      if (clearRef.current !== null) clearTimeout(clearRef.current)
    },
    []
  )

  return bubble
}
