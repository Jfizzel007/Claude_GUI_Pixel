import { describe, it, expect } from 'vitest'
import { computeLevel } from './level'

describe('computeLevel', () => {
  it('leere Score-Liste → Level 0, rollingAvg 0, progress 0 — kein NaN', () => {
    const r = computeLevel([])
    expect(r.level).toBe(0)
    expect(r.rollingAvg).toBe(0)
    expect(r.progress).toBe(0)
    expect(r.runs).toBe(0)
    expect(Number.isNaN(r.rollingAvg)).toBe(false)
    expect(Number.isNaN(r.progress)).toBe(false)
  })

  it('weniger als 5 Läufe → Level 0 unabhängig vom Score', () => {
    // 3 sehr hohe Scores → trotzdem Level 0 (Fenster noch nicht voll)
    const r = computeLevel([95, 92, 98])
    expect(r.level).toBe(0)
    expect(r.runs).toBe(3)
  })

  it('genau 5 Läufe mit Schnitt 70 → L3', () => {
    // Schnitt = (68 + 70 + 72 + 68 + 72) / 5 = 70 ≥ 40, 55, 68 → L3
    const r = computeLevel([68, 70, 72, 68, 72])
    const avg = (68 + 70 + 72 + 68 + 72) / 5
    expect(avg).toBeCloseTo(70, 5)
    expect(r.level).toBe(3)
    expect(r.rollingAvg).toBeCloseTo(70, 5)
  })

  it('Schnitt ≥ 90 → L5, progress = 1', () => {
    const r = computeLevel([92, 91, 95, 93, 94])
    expect(r.level).toBe(5)
    expect(r.progress).toBe(1)
  })

  it('Regression: erst hohe dann niedrige Läufe → Level sinkt', () => {
    // Erste 5 Läufe: Schnitt ~85 → L4
    const highScores = [82, 83, 85, 86, 89]
    const high = computeLevel(highScores)
    expect(high.level).toBe(4)

    // Dann 5 schlechte Läufe hinzufügen → neues Fenster: Schnitt ~35 → L0
    const mixed = [...highScores, 30, 32, 35, 38, 36]
    const low = computeLevel(mixed)
    expect(low.level).toBe(0)
    // Level ist tatsächlich gesunken
    expect(low.level).toBeLessThan(high.level)
  })

  it('progress immer in [0, 1]', () => {
    const testCases = [
      [],
      [0],
      [10, 20, 30, 40, 50],
      [40, 55, 68, 80, 90],
      [100, 100, 100, 100, 100],
      [0, 0, 0, 0, 0],
    ]
    for (const scores of testCases) {
      const { progress } = computeLevel(scores)
      expect(progress).toBeGreaterThanOrEqual(0)
      expect(progress).toBeLessThanOrEqual(1)
      expect(Number.isNaN(progress)).toBe(false)
    }
  })

  it('1 Lauf → Level 0, rollingAvg = der eine Score', () => {
    const r = computeLevel([75])
    expect(r.level).toBe(0)
    expect(r.rollingAvg).toBe(75)
  })

  it('Fenster berücksichtigt nur letzte 5 von vielen Läufen', () => {
    // 10 Läufe, letzten 5 alle 0 → Level 0 trotz früher hoher Scores
    const scores = [90, 90, 90, 90, 90, 0, 0, 0, 0, 0]
    const r = computeLevel(scores)
    expect(r.level).toBe(0)
    expect(r.rollingAvg).toBe(0)
  })
})
