import { describe, it, expect } from 'vitest'
import { FONT_SETS, SIZES } from './prefs'

describe('prefs: kuratierte Schrift-Sets + Größen (rein)', () => {
  it('FONT_SETS: erwartete IDs; jeder Stack nicht-leer + MIT Fallback (Komma → fehlende Glyphe ≠ nackter Default)', () => {
    expect(FONT_SETS.map((f) => f.id)).toEqual(['pixel', 'lesbar', 'schlicht', 'soft'])
    for (const f of FONT_SETS) {
      expect(f.ui).toContain(',') // voller Stack, nie nur ein Schriftname
      expect(f.pixel).toContain(',')
      expect(f.label.length).toBeGreaterThan(0)
    }
  })

  it('SIZES: „normal" = Zoom 1; Zoom-Werte aufsteigend', () => {
    expect(SIZES.find((s) => s.id === 'normal')?.zoom).toBe(1)
    const zooms = SIZES.map((s) => s.zoom)
    expect([...zooms].sort((a, b) => a - b)).toEqual(zooms)
  })
})
