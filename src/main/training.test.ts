// Tests für training.ts (Schritt 6.3) — parseStats, rein/testbar.
import { describe, it, expect } from 'vitest'
import { parseStats } from './training'

describe('parseStats', () => {
  it('parst gültiges JSON mit domain und scores', () => {
    const json = JSON.stringify({
      domain: 'Pixel-Art / Aseprite',
      runs: [
        { task: 'A', score: 72, ts: '2026-01-01' },
        { task: 'B', score: 85 }
      ]
    })
    const result = parseStats(json)
    expect(result.domain).toBe('Pixel-Art / Aseprite')
    expect(result.scores).toEqual([72, 85])
  })

  it('gibt domain:"" und scores:[] bei fehlendem JSON zurück', () => {
    const result = parseStats('')
    expect(result).toEqual({ domain: '', scores: [] })
  })

  it('gibt domain:"" und scores:[] bei kaputtem JSON zurück', () => {
    const result = parseStats('{nicht:json')
    expect(result).toEqual({ domain: '', scores: [] })
  })

  it('filtert Einträge mit nicht-numerischem score heraus', () => {
    const json = JSON.stringify({
      domain: 'Code',
      runs: [
        { task: 'A', score: 50 },
        { task: 'B', score: 'hoch' },
        { task: 'C', score: null },
        { task: 'D', score: 70 }
      ]
    })
    const result = parseStats(json)
    expect(result.domain).toBe('Code')
    expect(result.scores).toEqual([50, 70])
  })

  it('gibt scores:[] zurück wenn runs leer ist', () => {
    const json = JSON.stringify({ domain: 'Test', runs: [] })
    const result = parseStats(json)
    expect(result.domain).toBe('Test')
    expect(result.scores).toEqual([])
  })

  it('gibt scores:[] zurück wenn runs fehlt', () => {
    const json = JSON.stringify({ domain: 'X' })
    const result = parseStats(json)
    expect(result.domain).toBe('X')
    expect(result.scores).toEqual([])
  })

  it('gibt domain:"" zurück wenn domain kein String ist', () => {
    const json = JSON.stringify({ domain: 42, runs: [{ task: 'A', score: 60 }] })
    const result = parseStats(json)
    expect(result.domain).toBe('')
    expect(result.scores).toEqual([60])
  })

  it('gibt domain:"" und scores:[] zurück wenn JSON kein Objekt ist', () => {
    expect(parseStats('null')).toEqual({ domain: '', scores: [] })
    expect(parseStats('"string"')).toEqual({ domain: '', scores: [] })
    expect(parseStats('42')).toEqual({ domain: '', scores: [] })
  })
})
