import { describe, it, expect } from 'vitest'
import { addUsage, EMPTY_USAGE } from './agent'

describe('EMPTY_USAGE', () => {
  it('enthält Nullwerte', () => {
    expect(EMPTY_USAGE).toEqual({ inputTokens: 0, outputTokens: 0, costUsd: 0 })
  })
})

describe('addUsage', () => {
  it('summiert zwei Verbrauchsobjekte korrekt', () => {
    const a = { inputTokens: 100, outputTokens: 50, costUsd: 0.25 }
    const b = { inputTokens: 200, outputTokens: 75, costUsd: 0.5 }
    expect(addUsage(a, b)).toEqual({ inputTokens: 300, outputTokens: 125, costUsd: 0.75 })
  })

  it('EMPTY_USAGE ist neutrales Element (links)', () => {
    const a = { inputTokens: 42, outputTokens: 7, costUsd: 0.5 }
    expect(addUsage(EMPTY_USAGE, a)).toEqual(a)
  })

  it('EMPTY_USAGE ist neutrales Element (rechts)', () => {
    const a = { inputTokens: 42, outputTokens: 7, costUsd: 0.5 }
    expect(addUsage(a, EMPTY_USAGE)).toEqual(a)
  })

  it('EMPTY_USAGE + EMPTY_USAGE ergibt EMPTY_USAGE', () => {
    expect(addUsage(EMPTY_USAGE, EMPTY_USAGE)).toEqual(EMPTY_USAGE)
  })

  it('akkumuliert über mehrere Turns (Ketten)', () => {
    const turn = { inputTokens: 10, outputTokens: 5, costUsd: 0.5 }
    const total = addUsage(addUsage(turn, turn), turn)
    expect(total).toEqual({ inputTokens: 30, outputTokens: 15, costUsd: 1.5 })
  })

  it('verändert die Eingaben nicht (Immutabilität)', () => {
    const a = { inputTokens: 1, outputTokens: 2, costUsd: 0.25 }
    const b = { inputTokens: 3, outputTokens: 4, costUsd: 0.5 }
    addUsage(a, b)
    expect(a).toEqual({ inputTokens: 1, outputTokens: 2, costUsd: 0.25 })
    expect(b).toEqual({ inputTokens: 3, outputTokens: 4, costUsd: 0.5 })
  })
})
