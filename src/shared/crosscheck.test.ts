import { describe, it, expect } from 'vitest'
import {
  CROSSCHECK_SPEAKERS,
  crossCheckSystem,
  crossCheckPromptA,
  crossCheckPromptB,
  crossCheckPromptSynth
} from './crosscheck'

describe('Zwei-Agenten-Cross-Check: Sprecher + Prompts', () => {
  it('Sprecher-Labels für a/b/synth', () => {
    expect(CROSSCHECK_SPEAKERS.a.label).toContain('Agent A')
    expect(CROSSCHECK_SPEAKERS.b.label).toContain('Agent B')
    expect(CROSSCHECK_SPEAKERS.synth.label).toContain('Synthese')
  })

  it('System-Prompts: A konstruktiv, B adversarial, alle read-only', () => {
    expect(crossCheckSystem('a').toLowerCase()).toContain('konstruktiv')
    expect(crossCheckSystem('b').toLowerCase()).toContain('adversarial')
    for (const s of ['a', 'b', 'synth'] as const) {
      expect(crossCheckSystem(s).toLowerCase()).toContain('read-only')
    }
  })

  it('promptA enthält das Thema', () => {
    expect(crossCheckPromptA('Soll X passieren?')).toContain('Soll X passieren?')
  })

  it('promptB enthält Thema UND A-Text', () => {
    const p = crossCheckPromptB('Soll X passieren?', 'A meint ja, weil …')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('A meint ja, weil …')
  })

  it('promptSynth enthält Thema UND A-Text UND B-Text', () => {
    const p = crossCheckPromptSynth('Soll X passieren?', 'A: ja', 'B: aber Risiko Y')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('A: ja')
    expect(p).toContain('B: aber Risiko Y')
  })
})
