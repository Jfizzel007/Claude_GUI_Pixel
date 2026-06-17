import { useEffect, useState } from 'react'
import { SpritePlayer } from './SpritePlayer'
import { useCharacterState } from './sprite/useCharacterState'
import { useMood } from './sprite/useMood'
import { useSpeechBubble } from './sprite/useSpeechBubble'
import { CHARACTER_STATES } from './sprite/types'
import type { CharacterState, SpriteSheetData } from './sprite/types'
import sheetUrl from './assets/character-1.png'
import testData from './assets/character-1.json'

/**
 * Charakter-Leiste (5.1 Player / 5.2 Live-Events).
 * Der Charakter reagiert LIVE auf den Agent-Eventstrom (`useCharacterState`). Die Button-Reihe ist
 * ein manueller Debug-Override zum Durchschalten aller Zustände; jedes echte Event (tick) verwirft
 * den Override wieder, damit die laufende Session die Steuerung übernimmt. (5.3 ersetzt das
 * Test-Sprite durch die echte Figur.)
 */
export function SpriteDebug(): JSX.Element {
  const { state: liveState, tick } = useCharacterState()
  const mood = useMood() // 7.26a: Live-Stimmung (Erfolgs-/Fehler-Strähne)
  const [override, setOverride] = useState<CharacterState | null>(null)

  // Jedes echte Agent-Event verwirft den manuellen Override -> live steuert.
  useEffect(() => {
    setOverride(null)
  }, [tick])

  const shown = override ?? liveState
  const bubble = useSpeechBubble(shown, mood)

  return (
    <div className="sprite-debug">
      <div className="mascot">
        {bubble && (
          <div
            key={bubble.key}
            className={`speech-bubble${bubble.out ? ' speech-bubble--out' : ''}`}
          >
            {bubble.text}
          </div>
        )}
        <SpritePlayer sheetUrl={sheetUrl} data={testData as SpriteSheetData} state={shown} mood={mood} scale={2} />
      </div>
      <div className="sprite-debug__controls">
        {CHARACTER_STATES.map((s) => (
          <button
            key={s}
            className={`sprite-debug__btn${shown === s ? ' sprite-debug__btn--active' : ''}`}
            onClick={() => setOverride(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <span className="sprite-debug__label">
        {shown}
        {mood !== 'neutral' ? ` · ${mood}` : ''}
        {override ? ' (manuell)' : ''}
      </span>
    </div>
  )
}
