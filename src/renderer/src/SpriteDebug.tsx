import { useEffect, useState } from 'react'
import { SpritePlayer } from './SpritePlayer'
import { useCharacterState } from './sprite/useCharacterState'
import { useMood } from './sprite/useMood'
import { useSpeechBubble } from './sprite/useSpeechBubble'
import { useIdleReminder, useRecentTrouble } from './sprite/useIdleReminder'
import { CHARACTER_STATES } from './sprite/types'
import type { CharacterState, SpriteSheetData } from './sprite/types'
import { useCompanion } from './sprite/companion'
// Beide Companion-Figuren als Assets; die Auswahl (umschaltbar in der Sidebar neben „Design") entscheidet,
// welche gerendert wird. nun-maid läuft scale 1 (große Figur), character-1 scale 2 (kleiner Chibi).
import nunSheet from './assets/nun-maid.png'
import nunData from './assets/nun-maid.json'
import c1Sheet from './assets/character-1.png'
import c1Data from './assets/character-1.json'

const COMPANION_ASSETS = {
  'nun-maid': { sheetUrl: nunSheet, data: nunData as SpriteSheetData, scale: 1 },
  'character-1': { sheetUrl: c1Sheet, data: c1Data as SpriteSheetData, scale: 2 }
} as const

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
  const companion = useCompanion() // umschaltbare Figur (Sidebar)
  const asset = COMPANION_ASSETS[companion]
  const [override, setOverride] = useState<CharacterState | null>(null)

  // Jedes echte Agent-Event verwirft den manuellen Override -> live steuert.
  useEffect(() => {
    setOverride(null)
  }, [tick])

  const shown = override ?? liveState
  const bubble = useSpeechBubble(shown, mood)
  const trouble = useRecentTrouble() // 7.26b: Kontext für den Idle-Erinnerungs-Hinweis
  const reminder = useIdleReminder(shown, trouble)
  // State-/Mood-Blase hat Vorrang; nur im stillen Leerlauf erscheint der Erinnerungs-Hinweis.
  const activeBubble = bubble ?? reminder

  return (
    <div className="sprite-debug">
      <div className="mascot">
        {activeBubble && (
          <div
            key={activeBubble.key}
            className={`speech-bubble${activeBubble.out ? ' speech-bubble--out' : ''}`}
          >
            {activeBubble.text}
          </div>
        )}
        <SpritePlayer sheetUrl={asset.sheetUrl} data={asset.data} state={shown} mood={mood} scale={asset.scale} />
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
