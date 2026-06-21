import { useEffect, useRef, useState } from 'react'
import { isFlashEnd, matchesSpeaker, reduceCharacterState, revertTakesPriority, REVERT_MS } from './character-state'
import type { CharacterState } from './types'

/**
 * Live-Charakter-Zustand (5.2): abonniert den EINEN Agent-Eventstrom und führt die
 * Zustandsmaschine (`reduceCharacterState`). `done`/`error` zeigen kurz `success`/`failure`
 * und blenden dann auf `idle` zurück — so bleibt der Charakter NIE in einem Endzustand hängen.
 *
 * `tick` zählt jedes verarbeitete Event (für Verbraucher, die bei echter Aktivität einen
 * manuellen Debug-Override verwerfen wollen).
 */
export function useCharacterState(speaker?: 'a' | 'b' | 'synth'): { state: CharacterState; tick: number } {
  const [state, setState] = useState<CharacterState>('idle')
  const [tick, setTick] = useState(0)
  const revertRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function clearRevert(): void {
      if (revertRef.current !== null) {
        clearTimeout(revertRef.current)
        revertRef.current = null
      }
    }

    const off = window.api.agent.onEvent((event) => {
      // Stufe 2: nur Events des gefilterten Sprechers (ohne Filter: alle Events — Single-Figur unverändert).
      if (!matchesSpeaker(event, speaker)) return
      // Das nachgelagerte status:'idle' (runQuery-finally) darf einen laufenden Flash nicht killen.
      if (revertTakesPriority(event, revertRef.current !== null)) return
      // Jedes andere neue Event hebt einen ausstehenden success/failure->idle-Timer auf.
      clearRevert()
      // Funktionales Update -> der Reducer sieht immer den aktuellen Zustand (kein Stale-Closure).
      setState((prev) => reduceCharacterState(prev, event))
      // Endzustände (done/error) nur kurz als success/failure zeigen, dann zurück zu idle.
      if (isFlashEnd(event)) {
        revertRef.current = setTimeout(() => setState('idle'), REVERT_MS)
      }
      setTick((t) => t + 1)
    })

    return () => {
      off()
      clearRevert()
    }
  }, [speaker])

  return { state, tick }
}
