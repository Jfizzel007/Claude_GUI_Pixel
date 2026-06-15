// Tests für pixellab.ts — reine Teile (kein Netz): Maße, base64-Roundtrip, Richtung, Größe.
import { describe, it, expect } from 'vitest'
import { pngDimensions, b64ToBuffer, normDirection, clampSize } from './pixellab'

// Minimal-PNG (1×1) — IHDR-Maße prüfbar.
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

describe('pngDimensions', () => {
  it('liest Breite/Höhe aus dem IHDR', () => {
    expect(pngDimensions(PNG_1x1)).toEqual({ width: 1, height: 1 })
  })
  it('Nicht-PNG → null', () => {
    expect(pngDimensions(Buffer.from('keinpng'))).toBeNull()
  })
})

describe('b64ToBuffer', () => {
  it('rohes base64 → Buffer', () => {
    expect(b64ToBuffer(PNG_1x1.toString('base64'))[0]).toBe(0x89)
  })
  it('schneidet data:-Prefix ab', () => {
    const dataUrl = 'data:image/png;base64,' + PNG_1x1.toString('base64')
    expect(b64ToBuffer(dataUrl)[0]).toBe(0x89)
  })
})

describe('normDirection', () => {
  it('gültige Richtung bleibt; Leerzeichen → Bindestrich; ungültig → Fallback', () => {
    expect(normDirection('east')).toBe('east')
    expect(normDirection('North East')).toBe('north-east')
    expect(normDirection('blah')).toBe('south')
    expect(normDirection('blah', 'east')).toBe('east')
  })
})

describe('clampSize', () => {
  it('16..400, rundet, NaN→64', () => {
    expect(clampSize(8)).toBe(16)
    expect(clampSize(500)).toBe(400)
    expect(clampSize(NaN)).toBe(64)
  })
})
