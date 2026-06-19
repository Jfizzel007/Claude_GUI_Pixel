import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getCompanion, setCompanion, toggleCompanion } from './companion'

// companion.ts braucht localStorage + window.dispatchEvent (browser-APIs) —
// im node-Environment als Stubs eingehängt (Node >= 20: CustomEvent ist global verfügbar).

const store: Record<string, string> = {}
const localStorageMock = {
  getItem: (key: string): string | null => store[key] ?? null,
  setItem: (key: string, value: string): void => {
    store[key] = value
  },
  removeItem: (key: string): void => {
    delete store[key]
  },
  clear: (): void => {
    for (const k in store) delete store[k]
  }
}

const dispatchSpy = vi.fn()

beforeEach(() => {
  localStorageMock.clear()
  vi.stubGlobal('localStorage', localStorageMock)
  vi.stubGlobal('window', {
    dispatchEvent: dispatchSpy,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  })
  dispatchSpy.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getCompanion (Default-Verhalten)', () => {
  it('leerer localStorage → Default character-1', () => {
    expect(getCompanion()).toBe('character-1')
  })

  it('unbekannter Wert → Default character-1 (kein Crash, kein erfundener Wert)', () => {
    localStorageMock.setItem('cgp-companion', 'irgendwas-unbekanntes')
    expect(getCompanion()).toBe('character-1')
  })

  it('gespeicherter Wert character-2 → character-2', () => {
    localStorageMock.setItem('cgp-companion', 'character-2')
    expect(getCompanion()).toBe('character-2')
  })

  it('gespeicherter Wert character-1 → character-1', () => {
    localStorageMock.setItem('cgp-companion', 'character-1')
    expect(getCompanion()).toBe('character-1')
  })
})

describe('setCompanion', () => {
  it('speichert Auswahl unter dem richtigen localStorage-Key', () => {
    setCompanion('character-2')
    expect(localStorageMock.getItem('cgp-companion')).toBe('character-2')
  })

  it('dispatch wird genau einmal ausgelöst', () => {
    setCompanion('character-1')
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
  })

  it('dispatch: Event-Typ ist cgp-companion-change', () => {
    setCompanion('character-2')
    const event = dispatchSpy.mock.calls[0][0] as CustomEvent
    expect(event.type).toBe('cgp-companion-change')
  })

  it('getCompanion liefert nach setCompanion den neuen Wert', () => {
    setCompanion('character-2')
    expect(getCompanion()).toBe('character-2')
    setCompanion('character-1')
    expect(getCompanion()).toBe('character-1')
  })
})

describe('toggleCompanion', () => {
  it('Default (character-1) → wechselt zu character-2', () => {
    toggleCompanion()
    expect(getCompanion()).toBe('character-2')
  })

  it('character-2 → wechselt zu character-1', () => {
    localStorageMock.setItem('cgp-companion', 'character-2')
    toggleCompanion()
    expect(getCompanion()).toBe('character-1')
  })

  it('zweifaches Umschalten → Ausgangswert wieder hergestellt', () => {
    toggleCompanion()
    toggleCompanion()
    expect(getCompanion()).toBe('character-1')
  })

  it('toggle dispatcht genau ein Event', () => {
    toggleCompanion()
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
  })
})
