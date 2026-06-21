import { describe, it, expect } from 'vitest'
import {
  CROSSCHECK_SPEAKERS,
  crossCheckSystem,
  crossCheckTurnPrompt,
  crossCheckPromptSynth,
  crossCheckTranscriptLine,
  clampRounds
} from './crosscheck'

describe('Zwei-Agenten-Cross-Check: Sprecher + Prompts + Runden', () => {
  it('Sprecher-Labels', () => {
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

  it('crossCheckTurnPrompt: erster Beitrag (leeres Transkript) vs Folge-Beitrag', () => {
    const first = crossCheckTurnPrompt('Soll X passieren?', '')
    expect(first).toContain('Soll X passieren?')
    expect(first).not.toContain('BISHERIGE DISKUSSION')

    const follow = crossCheckTurnPrompt('Soll X passieren?', '[Agent A]\nja, weil …')
    expect(follow).toContain('Soll X passieren?')
    expect(follow).toContain('BISHERIGE DISKUSSION')
    expect(follow).toContain('ja, weil …')
    expect(follow.toLowerCase()).toContain('gegenseite')
  })

  it('crossCheckPromptSynth enthält Thema + komplettes Transkript', () => {
    const p = crossCheckPromptSynth('Soll X passieren?', '[Agent A]\nja\n\n[Agent B]\naber Risiko Y')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('ja')
    expect(p).toContain('aber Risiko Y')
  })

  it('crossCheckTranscriptLine: Label + getrimmter Text', () => {
    expect(crossCheckTranscriptLine('a', '  hallo  ')).toBe('[Agent A]\nhallo')
    expect(crossCheckTranscriptLine('b', 'kritik')).toBe('[Agent B]\nkritik')
  })

  it('clampRounds: Default 2, geklemmt auf [1,3]', () => {
    expect(clampRounds(undefined)).toBe(2)
    expect(clampRounds(NaN)).toBe(2)
    expect(clampRounds('x')).toBe(2)
    expect(clampRounds(0)).toBe(1)
    expect(clampRounds(5)).toBe(3)
    expect(clampRounds(1)).toBe(1)
    expect(clampRounds(2)).toBe(2)
    expect(clampRounds(3)).toBe(3)
  })
})
