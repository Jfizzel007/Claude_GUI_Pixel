import { SpritePlayer } from './SpritePlayer'
import { useCharacterState } from './sprite/useCharacterState'
import { useMood } from './sprite/useMood'
import { COMPANION_ASSETS } from './sprite/companion-assets'
import { CROSSCHECK_SPEAKERS } from '../../shared/crosscheck'

/**
 * Zwei-Agenten-Cross-Check, Stufe 2: zwei Pixel-Figuren nebeneinander — Figur 1 (Teufel/character-1) = Agent A,
 * Figur 2 (Catgirl/character-2) = Agent B. Jede Figur reagiert NUR auf Events ihres Sprechers (gefilterte Hooks).
 * Während Runde A animiert links, während Runde B rechts; die Synthese ('synth') trifft keinen Filter → beide idle.
 * Wird im Chat statt der einzelnen Figur gezeigt, solange der Cross-Check-Modus an ist.
 */
export function CrossCheckStage(): JSX.Element {
  const a = useCharacterState('a')
  const aMood = useMood('a')
  const b = useCharacterState('b')
  const bMood = useMood('b')
  const aAsset = COMPANION_ASSETS['character-1']
  const bAsset = COMPANION_ASSETS['character-2']

  return (
    <div className="crosscheck-stage" data-verify="cross-check-stage">
      <div className="crosscheck-fig crosscheck-fig--a" data-verify-speaker-a={a.state}>
        <SpritePlayer sheetUrl={aAsset.sheetUrl} data={aAsset.data} state={a.state} mood={aMood} scale={aAsset.scale} />
        <span className="crosscheck-fig__label">{CROSSCHECK_SPEAKERS.a.label}</span>
      </div>
      <div className="crosscheck-fig crosscheck-fig--b" data-verify-speaker-b={b.state}>
        <SpritePlayer sheetUrl={bAsset.sheetUrl} data={bAsset.data} state={b.state} mood={bMood} scale={bAsset.scale} />
        <span className="crosscheck-fig__label">{CROSSCHECK_SPEAKERS.b.label}</span>
      </div>
    </div>
  )
}
