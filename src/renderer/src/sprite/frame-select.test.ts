import { describe, it, expect } from 'vitest'
import { tagFrames, framesForState, selectFrameIndex } from './frame-select'
import type { SpriteSheetData, SpriteFrame } from './types'

// Minimales Test-Sheet: 3 Tags mit je 2-4 Frames
const sheet: SpriteSheetData = {
  frames: [
    { frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 100 },
    { frame: { x: 32, y: 0, w: 32, h: 32 }, duration: 200 },
    { frame: { x: 64, y: 0, w: 32, h: 32 }, duration: 150 },
    { frame: { x: 96, y: 0, w: 32, h: 32 }, duration: 150 },
    { frame: { x: 0, y: 32, w: 32, h: 32 }, duration: 120 },
    { frame: { x: 32, y: 32, w: 32, h: 32 }, duration: 120 },
  ],
  meta: {
    frameTags: [
      { name: 'idle', from: 0, to: 1 },
      { name: 'walk', from: 2, to: 3 },
      { name: 'run', from: 4, to: 5 },
    ],
  },
}

describe('tagFrames', () => {
  it('gibt den richtigen Frame-Bereich für einen bekannten Zustand zurück', () => {
    const frames = tagFrames(sheet, 'idle')
    expect(frames).toHaveLength(2)
    expect(frames[0].frame.x).toBe(0)
    expect(frames[1].frame.x).toBe(32)
  })

  it('gibt den richtigen Bereich für den mittleren Tag zurück', () => {
    const frames = tagFrames(sheet, 'walk')
    expect(frames).toHaveLength(2)
    expect(frames[0].frame.x).toBe(64)
    expect(frames[1].frame.x).toBe(96)
  })

  it('gibt leeres Array für unbekannten Zustand zurück', () => {
    expect(tagFrames(sheet, 'unbekannt')).toEqual([])
  })

  it('gibt leeres Array für leeren String zurück', () => {
    expect(tagFrames(sheet, '')).toEqual([])
  })
})

describe('framesForState (Idle-Fallback)', () => {
  it('bekannter State → dessen Frames (kein Fallback)', () => {
    expect(framesForState(sheet, 'walk')).toHaveLength(2)
    expect(framesForState(sheet, 'walk')[0].frame.x).toBe(64)
  })

  it('fehlender State → Fallback auf idle', () => {
    const f = framesForState(sheet, 'think') // gibt es nicht
    expect(f).toHaveLength(2)
    expect(f[0].frame.x).toBe(0) // = idle-Frames
  })

  it('fehlender State UND kein idle → leeres Array (kein Crash)', () => {
    const noIdle: SpriteSheetData = {
      frames: [{ frame: { x: 0, y: 0, w: 8, h: 8 }, duration: 100 }],
      meta: { frameTags: [{ name: 'walk', from: 0, to: 0 }] }
    }
    expect(framesForState(noIdle, 'think')).toEqual([])
  })
})

describe('selectFrameIndex', () => {
  // 2 Frames: duration 100 + 200 = total 300
  const frames: SpriteFrame[] = [
    { frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 100 },
    { frame: { x: 32, y: 0, w: 32, h: 32 }, duration: 200 },
  ]

  it('t=0 → erster Frame (Index 0)', () => {
    expect(selectFrameIndex(frames, 0)).toBe(0)
  })

  it('t=50 → noch im ersten Frame', () => {
    expect(selectFrameIndex(frames, 50)).toBe(0)
  })

  it('t=100 → zweiter Frame beginnt', () => {
    expect(selectFrameIndex(frames, 100)).toBe(1)
  })

  it('t=250 → noch im zweiten Frame', () => {
    expect(selectFrameIndex(frames, 250)).toBe(1)
  })

  it('t=300 (Gesamtdauer) → Loop: wieder erster Frame', () => {
    expect(selectFrameIndex(frames, 300)).toBe(0)
  })

  it('t=400 → Loop korrekt (400 % 300 = 100 → zweiter Frame)', () => {
    expect(selectFrameIndex(frames, 400)).toBe(1)
  })

  it('leere Frame-Liste → 0', () => {
    expect(selectFrameIndex([], 500)).toBe(0)
  })

  it('Frame mit duration=0: Gesamtdauer ≤ 0 → 0', () => {
    const zero: SpriteFrame[] = [{ frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 0 }]
    expect(selectFrameIndex(zero, 100)).toBe(0)
  })

  it('variable durations — korrekte Auswahl bei ungleichen Längen', () => {
    const varied: SpriteFrame[] = [
      { frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 50 },
      { frame: { x: 32, y: 0, w: 32, h: 32 }, duration: 300 },
      { frame: { x: 64, y: 0, w: 32, h: 32 }, duration: 150 },
    ]
    // total = 500
    expect(selectFrameIndex(varied, 0)).toBe(0)   // 0-49: Frame 0
    expect(selectFrameIndex(varied, 49)).toBe(0)
    expect(selectFrameIndex(varied, 50)).toBe(1)  // 50-349: Frame 1
    expect(selectFrameIndex(varied, 349)).toBe(1)
    expect(selectFrameIndex(varied, 350)).toBe(2) // 350-499: Frame 2
    expect(selectFrameIndex(varied, 499)).toBe(2)
    expect(selectFrameIndex(varied, 500)).toBe(0) // Loop
  })
})
