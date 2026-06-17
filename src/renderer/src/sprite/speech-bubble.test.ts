import { describe, it, expect } from 'vitest'
import { BUBBLE_LINES, MOOD_BUBBLE_LINES, THROTTLE_MS, lineFor, moodLineFor, shouldSpeak } from './speech-bubble'
import type { CharacterState } from './types'

describe('shouldSpeak (Sprechblasen-Drosselung 5.4)', () => {
  it('spricht bei echtem Wechsel in einen Pool-Zustand', () => {
    expect(shouldSpeak('idle', 'read', 0, 5000)).toBe(true)
  })

  it('schweigt ohne Wechsel (gleicher Zustand)', () => {
    expect(shouldSpeak('read', 'read', 0, 5000)).toBe(false)
  })

  it('idle schweigt (kein Pool)', () => {
    expect(shouldSpeak('read', 'idle', 0, 5000)).toBe(false)
  })

  it('drosselt: innerhalb THROTTLE_MS keine neue Blase', () => {
    const last = 10_000
    // Wechsel read->write kurz nach der letzten Blase -> unterdrückt
    expect(shouldSpeak('read', 'write', last, last + THROTTLE_MS - 1)).toBe(false)
    // nach Ablauf der Drossel -> wieder erlaubt
    expect(shouldSpeak('read', 'write', last, last + THROTTLE_MS + 1)).toBe(true)
  })

  it('Endzustände success/failure umgehen die Drosselung (wichtigste Info)', () => {
    const last = 10_000
    expect(shouldSpeak('tool', 'success', last, last + 1)).toBe(true)
    expect(shouldSpeak('tool', 'failure', last, last + 1)).toBe(true)
  })

  it('viele schnelle Wechsel -> höchstens eine Blase pro THROTTLE-Fenster (kein Sturm)', () => {
    const seq: CharacterState[] = ['read', 'write', 'tool', 'read', 'write', 'tool', 'read']
    let lastShown = -THROTTLE_MS // erste darf sofort
    let prev: CharacterState = 'idle'
    let count = 0
    seq.forEach((next, k) => {
      const now = k * 100 // alle 100 ms ein Event (schnell)
      if (shouldSpeak(prev, next, lastShown, now)) {
        count++
        lastShown = now
      }
      prev = next
    })
    // 7 Events in 600 ms, THROTTLE_MS=1600 -> nur die allererste Blase
    expect(count).toBe(1)
  })
})

describe('lineFor', () => {
  it('liefert eine Zeile aus dem Pool des Zustands', () => {
    const line = lineFor('success', 0)
    expect(BUBBLE_LINES.success).toContain(line)
  })

  it('r am oberen Rand bleibt im Pool (kein Off-by-one)', () => {
    const line = lineFor('think', 0.999999)
    expect(BUBBLE_LINES.think).toContain(line)
  })

  it('idle hat keinen Pool -> null', () => {
    expect(lineFor('idle', 0.5)).toBeNull()
  })
})

describe('moodLineFor (7.26a Stimmungs-Blasen)', () => {
  it('liefert eine Zeile aus dem Pool der Stimmung', () => {
    expect(MOOD_BUBBLE_LINES.worried).toContain(moodLineFor('worried', 0))
    expect(MOOD_BUBBLE_LINES.happy).toContain(moodLineFor('happy', 0.999999))
  })
  it('neutral hat keinen Pool -> null (Figur schweigt im Normalzustand)', () => {
    expect(moodLineFor('neutral', 0.5)).toBeNull()
  })
})
