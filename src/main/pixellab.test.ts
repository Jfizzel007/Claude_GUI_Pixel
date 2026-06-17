// Tests für pixellab.ts — reine Teile (kein Netz): Maße, base64-Roundtrip, Richtung, Größe.
import { describe, it, expect } from 'vitest'
import { pngDimensions, b64ToBuffer, normDirection, clampSize, isPixellabSpritePath } from './pixellab'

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

describe('isPixellabSpritePath (7.30c Pfad-Sicherheit)', () => {
  // Forward-Slashes → path.resolve verhält sich auf Windows UND POSIX deterministisch (vgl. 8.3-CI-Lesson:
  // Backslashes sind auf POSIX KEINE Trenner; daher hier bewusst `/`).
  it('echtes Sprite unter pixellab-out/*.png → true', () => {
    expect(isPixellabSpritePath('/home/x/repo/pixellab-out/run-1/gen-1.png')).toBe(true)
  })
  it('Traversal wird neutralisiert (resolve entfernt `..`) → false', () => {
    expect(isPixellabSpritePath('/x/pixellab-out/../../etc/passwd.png')).toBe(false)
  })
  it('Geschwister-/Präfix-Ordner (Substring-Falle) → false', () => {
    expect(isPixellabSpritePath('/x/foo-pixellab-out/bild.png')).toBe(false)
  })
  it('falsche Endung / Nicht-String → false', () => {
    expect(isPixellabSpritePath('/x/pixellab-out/run/g.txt')).toBe(false)
    expect(isPixellabSpritePath('/x/pixellab-out/run/g.png.exe')).toBe(false)
    expect(isPixellabSpritePath(42)).toBe(false)
    expect(isPixellabSpritePath('')).toBe(false)
  })
})
