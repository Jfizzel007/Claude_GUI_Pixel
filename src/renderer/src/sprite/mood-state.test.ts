import { describe, it, expect } from 'vitest'
import { deriveMood, outcomeOf, pushOutcome, MOOD_WINDOW, WORRY_STREAK } from './mood-state'
import type { Outcome } from './mood-state'

// 7.26a: Stimmung ist rein aus der Ergebnis-Folge ableitbar → ohne React/FS testbar.
// Schwerpunkt Gate 7.26: mehrere Fails → besorgt; Erfolg → fröhlich; Probe: nichts/uneindeutig → neutral.

describe('outcomeOf (AgentEvent → Ergebnis)', () => {
  it('done → success, error → failure', () => {
    expect(outcomeOf({ kind: 'done' })).toBe('success')
    expect(outcomeOf({ kind: 'error', message: 'boom' })).toBe('failure')
  })
  it('aborted (User-Stop) + Zwischen-Events zählen NICHT', () => {
    expect(outcomeOf({ kind: 'aborted' })).toBeNull()
    expect(outcomeOf({ kind: 'text', text: 'hi' })).toBeNull()
    expect(outcomeOf({ kind: 'status', status: 'thinking' })).toBeNull()
    expect(outcomeOf({ kind: 'tool_result', toolUseId: 'x', content: '', isError: true })).toBeNull()
  })
})

describe('deriveMood (Stimmung aus Verlauf)', () => {
  it('leer → neutral (Probe: kein Verlauf, nichts erfinden)', () => {
    expect(deriveMood([])).toBe('neutral')
  })
  it('einzelner Fehler → noch NICHT besorgt (neutral)', () => {
    expect(deriveMood(['failure'])).toBe('neutral')
  })
  it('mehrere Fails in Folge → besorgt', () => {
    expect(deriveMood(['failure', 'failure'])).toBe('worried')
    expect(deriveMood(['success', 'failure', 'failure', 'failure'])).toBe('worried')
  })
  it('Erfolg zuletzt → fröhlich (bricht den Sorge-Streak)', () => {
    expect(deriveMood(['success'])).toBe('happy')
    expect(deriveMood(['failure', 'failure', 'success'])).toBe('happy')
  })
  it('gemischt, endet ohne Erfolg/ohne Streak → neutral', () => {
    expect(deriveMood(['success', 'failure'])).toBe('neutral') // 1 Fehler nach Erfolg
  })
  it('WORRY_STREAK ist die Schwelle (1 < Schwelle ≤ 2)', () => {
    expect(WORRY_STREAK).toBe(2)
    const justUnder = Array<Outcome>(WORRY_STREAK - 1).fill('failure')
    const atThreshold = Array<Outcome>(WORRY_STREAK).fill('failure')
    expect(deriveMood(justUnder)).not.toBe('worried')
    expect(deriveMood(atThreshold)).toBe('worried')
  })
})

describe('pushOutcome (gleitendes Fenster)', () => {
  it('hängt an und kappt auf MOOD_WINDOW', () => {
    let recent: Outcome[] = []
    for (let i = 0; i < MOOD_WINDOW + 3; i++) recent = pushOutcome(recent, 'success')
    expect(recent.length).toBe(MOOD_WINDOW)
    expect(recent.every((o) => o === 'success')).toBe(true)
  })
  it('alte Pannen verblassen aus dem Fenster → wieder fröhlich möglich', () => {
    let recent: Outcome[] = ['failure', 'failure']
    expect(deriveMood(recent)).toBe('worried')
    for (let i = 0; i < MOOD_WINDOW; i++) recent = pushOutcome(recent, 'success')
    expect(recent.includes('failure')).toBe(false)
    expect(deriveMood(recent)).toBe('happy')
  })
})
