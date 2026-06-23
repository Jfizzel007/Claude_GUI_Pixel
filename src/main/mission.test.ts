import { describe, expect, it } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  emptyLedger,
  markCompleted,
  normalizeLedger,
  priorDoneFor,
  readLedger,
  recordDone,
  recordRestartNeeded,
  writeLedger
} from './mission'

describe('normalizeLedger', () => {
  it('leeres/kaputtes Roh → sichere Defaults', () => {
    expect(normalizeLedger(undefined, '/r')).toEqual({ repo: '/r', done: [], completedAt: null, updatedAt: null })
    expect(normalizeLedger('müll', '/r').done).toEqual([])
    expect(normalizeLedger({ done: 'nope', completedAt: 'x' }, '/r')).toEqual({
      repo: '/r',
      done: [],
      completedAt: null,
      updatedAt: null
    })
  })

  it('filtert Nicht-Strings/Leeres + trimmt + behält Zahlen', () => {
    const l = normalizeLedger({ done: ['  a  ', '', 7, 'b'], completedAt: 5, updatedAt: 9 }, '/r')
    expect(l.done).toEqual(['a', 'b'])
    expect(l.completedAt).toBe(5)
    expect(l.updatedAt).toBe(9)
  })
})

describe('recordDone', () => {
  it('hängt frische Titel an, dedupliziert (case-insensitiv) gegen Bestand', () => {
    const l = recordDone({ ...emptyLedger('/r'), done: ['Alpha'] }, ['alpha', 'Beta', 'Beta'], 100)
    expect(l.done).toEqual(['Alpha', 'Beta'])
    expect(l.updatedAt).toBe(100)
  })

  it('nichts Frisches → exakt dasselbe Ledger-Objekt (kein leeres Schreiben)', () => {
    const before = { ...emptyLedger('/r'), done: ['x'], completedAt: 1, updatedAt: 1 }
    expect(recordDone(before, ['x', '  ', 5 as unknown as string], 999)).toBe(before)
  })

  it('neues Erledigtes hebt den Abschluss-Marker auf', () => {
    const completed = markCompleted({ ...emptyLedger('/r'), done: ['x'] }, 50)
    expect(completed.completedAt).toBe(50)
    const after = recordDone(completed, ['y'], 60)
    expect(after.completedAt).toBeNull()
    expect(after.done).toEqual(['x', 'y'])
  })

  it('kappt auf das Limit (jüngste behalten)', () => {
    const many = Array.from({ length: 250 }, (_, i) => `t${i}`)
    const l = recordDone(emptyLedger('/r'), many, 1)
    expect(l.done.length).toBe(200)
    expect(l.done[l.done.length - 1]).toBe('t249')
    expect(l.done[0]).toBe('t50')
  })
})

describe('recordRestartNeeded (Self-Edit-Affordance-Telemetrie)', () => {
  it('zählt +1 hoch, setzt updatedAt, rührt done/completedAt NICHT an', () => {
    const before = { ...emptyLedger('/r'), done: ['x'], completedAt: 5 }
    const a = recordRestartNeeded(before, 100)
    expect(a.restartNeeded).toBe(1)
    expect(a.updatedAt).toBe(100)
    expect(a.done).toEqual(['x']) // unverändert
    expect(a.completedAt).toBe(5) // Abschluss-Marker bleibt (anders als recordDone)
    const b = recordRestartNeeded(a, 200)
    expect(b.restartNeeded).toBe(2)
  })

  it('Anti-Vergiftung: restartNeeded ist für priorDoneFor unsichtbar (nie in done)', () => {
    const l = recordRestartNeeded({ ...emptyLedger('/r'), done: ['echt erledigt'] }, 1)
    expect(priorDoneFor(l)).toEqual(['echt erledigt']) // Neustart-Zähler taucht nicht auf
  })

  it('normalizeLedger liest restartNeeded zurück (nur >0)', () => {
    expect(normalizeLedger({ done: [], restartNeeded: 3 }, '/r').restartNeeded).toBe(3)
    expect(normalizeLedger({ done: [], restartNeeded: 0 }, '/r').restartNeeded).toBeUndefined()
    expect(normalizeLedger({ done: [], restartNeeded: 'x' }, '/r').restartNeeded).toBeUndefined()
  })
})

describe('markCompleted / priorDoneFor', () => {
  it('markCompleted setzt completedAt + updatedAt', () => {
    const l = markCompleted(emptyLedger('/r'), 42)
    expect(l.completedAt).toBe(42)
    expect(l.updatedAt).toBe(42)
  })

  it('priorDoneFor liefert chronologisch die jüngsten max', () => {
    const l = { ...emptyLedger('/r'), done: ['a', 'b', 'c', 'd'] }
    expect(priorDoneFor(l, 2)).toEqual(['c', 'd'])
    expect(priorDoneFor(l)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('readLedger / writeLedger (fs-Roundtrip, mehrere Repos teilen eine Datei)', () => {
  it('schreiben + lesen erhält das Ledger; fremdes Repo bleibt leer', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-'))
    const file = path.join(dir, 'nested', 'mission-ledger.json') // mkdir -p wird erzwungen
    try {
      const a = recordDone(emptyLedger('/repoA'), ['s1', 's2'], 10)
      const b = recordDone(emptyLedger('/repoB'), ['x1'], 11)
      writeLedger(file, a)
      writeLedger(file, b) // zweites Repo in DIESELBE Datei mergen
      const roundA = readLedger(file, '/repoA')
      expect(roundA.done).toEqual(['s1', 's2'])
      expect(roundA.updatedAt).toBe(10) // Zeitstempel über die fs-Kette erhalten
      expect(roundA.completedAt).toBeNull()
      expect(readLedger(file, '/repoB').done).toEqual(['x1'])
      expect(readLedger(file, '/unbekannt')).toEqual({
        repo: '/unbekannt',
        done: [],
        completedAt: null,
        updatedAt: null
      })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fehlende Datei → leeres Ledger (kein Crash)', () => {
    expect(readLedger(path.join(os.tmpdir(), 'gibt-es-nicht-xyz.json'), '/r').done).toEqual([])
  })
})
