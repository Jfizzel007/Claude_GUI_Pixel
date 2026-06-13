import { useState } from 'react'
import { SpritePlayer } from './SpritePlayer'
import { CHARACTER_STATES } from './sprite/types'
import type { CharacterState, SpriteSheetData } from './sprite/types'
import sheetUrl from './assets/character-test.png'
import testData from './assets/character-test.json'

/**
 * Debug-Harness für den Sprite-Player (5.1).
 * Zeigt den Charakter mit Button-Reihe zum manuellen Zustandswechsel.
 * Wird in 5.2 durch echte Agent-Events ersetzt.
 */
export function SpriteDebug(): JSX.Element {
  const [state, setState] = useState<CharacterState>('idle')

  return (
    <div className="sprite-debug">
      <SpritePlayer
        sheetUrl={sheetUrl}
        data={testData as SpriteSheetData}
        state={state}
      />
      <div className="sprite-debug__controls">
        {CHARACTER_STATES.map((s) => (
          <button
            key={s}
            className={`sprite-debug__btn${state === s ? ' sprite-debug__btn--active' : ''}`}
            onClick={() => setState(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <span className="sprite-debug__label">{state}</span>
    </div>
  )
}
