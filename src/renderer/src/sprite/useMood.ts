import { useEffect, useState } from 'react'
import { deriveMood, outcomeOf, pushOutcome } from './mood-state'
import type { Mood, Outcome } from './mood-state'
import { matchesSpeaker } from './character-state'

/**
 * 7.26a: Live-Stimmung der Figur. Abonniert denselben Agent-Eventstrom wie `useCharacterState` und
 * sammelt nur die End-Ergebnisse (`done`/`error` → success/failure; `aborted`/Zwischen-Events zählen
 * nicht). Die Stimmung folgt rein aus dem gleitenden Ergebnis-Fenster (`deriveMood`, getestet):
 * Erfolgssträhne → happy, ≥2 Fehlschläge in Folge → worried, sonst neutral.
 * (Seeding aus der Self-Steer-/Session-Historie kommt mit 7.26b — hier nur die Live-Reaktion.)
 */
export function useMood(speaker?: 'a' | 'b' | 'synth'): Mood {
  const [recent, setRecent] = useState<readonly Outcome[]>([])

  useEffect(() => {
    const off = window.api.agent.onEvent((event) => {
      if (!matchesSpeaker(event, speaker)) return
      const o = outcomeOf(event)
      if (o) setRecent((r) => pushOutcome(r, o))
    })
    return off
  }, [speaker])

  return deriveMood(recent)
}
