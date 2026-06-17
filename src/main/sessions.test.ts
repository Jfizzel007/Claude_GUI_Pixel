import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  sanitizeSessionId,
  parseSession,
  toMeta,
  listSessions,
  loadSession,
  saveSession,
  deleteSession
} from './sessions'

// sanitizeSessionId + parseSession sind rein — der Schwerpunkt: Pfadsicherheit (id wird Dateiname)
// und defensive Validierung (Daten kommen von Platte UND vom Renderer).
describe('sanitizeSessionId (Pfadsicherheit)', () => {
  it('lässt unbedenkliche ids durch', () => {
    expect(sanitizeSessionId('s-1718000000000-ab12')).toBe('s-1718000000000-ab12')
    expect(sanitizeSessionId('ABC_def-123')).toBe('ABC_def-123')
  })
  it('lehnt Traversal/Sonderzeichen/leeres/zu langes ab', () => {
    expect(sanitizeSessionId('../escape')).toBeNull()
    expect(sanitizeSessionId('a/b')).toBeNull()
    expect(sanitizeSessionId('a.b')).toBeNull() // kein Punkt → keine Doppel-Endung
    expect(sanitizeSessionId('')).toBeNull()
    expect(sanitizeSessionId('a'.repeat(129))).toBeNull()
    expect(sanitizeSessionId(42)).toBeNull()
  })
})

describe('parseSession (defensiv)', () => {
  it('akzeptiert ein gültiges Objekt + füllt Defaults', () => {
    const s = parseSession({ id: 'abc', items: [], createdAt: '2026-06-15T10:00:00Z' })
    expect(s).not.toBeNull()
    expect(s?.title).toBe('Chat') // Default
    expect(s?.updatedAt).toBe('2026-06-15T10:00:00Z') // Fallback auf createdAt
  })
  it('übernimmt optionale Felder + kappt langen Titel', () => {
    const s = parseSession({
      id: 'abc',
      title: 'x'.repeat(500),
      items: [{ type: 'message' }],
      createdAt: 'c',
      updatedAt: 'u',
      sdkSessionId: 'sdk-1',
      cwd: 'C:/repo',
      usage: { inputTokens: 1500, outputTokens: 320, costUsd: 0.0123 }
    })
    expect(s?.title.length).toBe(200)
    expect(s?.sdkSessionId).toBe('sdk-1')
    expect(s?.cwd).toBe('C:/repo')
    expect(s?.items.length).toBe(1)
    expect(s?.usage).toEqual({ inputTokens: 1500, outputTokens: 320, costUsd: 0.0123 }) // 7.30a
  })
  it('7.30a: usage defensiv (fehlende/falsche Felder → 0; kein usage → undefined)', () => {
    expect(parseSession({ id: 'abc', items: [], usage: { inputTokens: 'x' } })?.usage).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0
    })
    expect(parseSession({ id: 'abc', items: [] })?.usage).toBeUndefined()
  })
  it('lehnt ungültige id / fehlende items ab', () => {
    expect(parseSession({ id: '../x', items: [] })).toBeNull()
    expect(parseSession({ id: 'abc' })).toBeNull() // items fehlt
    expect(parseSession({ id: 'abc', items: 'nope' })).toBeNull()
    expect(parseSession(null)).toBeNull()
  })
  it('toMeta entfernt items', () => {
    const s = parseSession({ id: 'abc', items: [1, 2, 3], createdAt: 'c' })!
    const meta = toMeta(s)
    expect('items' in meta).toBe(false)
    expect(meta.id).toBe('abc')
  })
})

describe('Session-IO (save/load/list/delete)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('save → load Roundtrip (legt Ordner an)', () => {
    dir = path.join(os.tmpdir(), 'cgp-sess-' + Math.random().toString(36).slice(2))
    const ok = saveSession(dir, { id: 'abc', title: 'Hallo', items: [{ type: 'message', text: 'hi' }], createdAt: 'c', updatedAt: 'u', sdkSessionId: 'sdk-9', usage: { inputTokens: 1500, outputTokens: 320, costUsd: 0.0123 } })
    expect(ok).toBe(true)
    const loaded = loadSession(dir, 'abc')
    expect(loaded?.title).toBe('Hallo')
    expect(loaded?.sdkSessionId).toBe('sdk-9')
    expect((loaded?.items[0] as { text: string }).text).toBe('hi')
    expect(loaded?.usage).toEqual({ inputTokens: 1500, outputTokens: 320, costUsd: 0.0123 }) // 7.30a: Verbrauch überlebt Disk-Roundtrip
  })

  it('save lehnt ungültige Daten ab (kein Schreiben)', () => {
    dir = path.join(os.tmpdir(), 'cgp-sess-' + Math.random().toString(36).slice(2))
    expect(saveSession(dir, { id: '../evil', items: [] })).toBe(false)
    expect(saveSession(dir, { id: 'abc' })).toBe(false) // items fehlt
    expect(listSessions(dir)).toEqual([])
  })

  it('list sortiert neueste zuerst + überspringt Defektes', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-sess-'))
    saveSession(dir, { id: 'alt', title: 'Alt', items: [], createdAt: '2026-06-10T00:00:00Z', updatedAt: '2026-06-10T00:00:00Z' })
    saveSession(dir, { id: 'neu', title: 'Neu', items: [], createdAt: '2026-06-15T00:00:00Z', updatedAt: '2026-06-15T00:00:00Z' })
    fs.writeFileSync(path.join(dir, 'kaputt.json'), '{ nicht json', 'utf8')
    fs.writeFileSync(path.join(dir, 'ignoriert.txt'), 'kein json', 'utf8')
    const metas = listSessions(dir)
    expect(metas.map((m) => m.id)).toEqual(['neu', 'alt'])
  })

  it('delete entfernt; ungültige id / fehlende Datei → kein Crash', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-sess-'))
    saveSession(dir, { id: 'abc', items: [], createdAt: 'c', updatedAt: 'c' })
    deleteSession(dir, 'abc')
    expect(loadSession(dir, 'abc')).toBeNull()
    expect(() => deleteSession(dir, '../evil')).not.toThrow()
    expect(() => deleteSession(dir, 'gibtsnicht')).not.toThrow()
  })

  it('fehlender Ordner → leere Liste, load → null', () => {
    const missing = path.join(os.tmpdir(), 'cgp-sess-missing-' + Math.random().toString(36).slice(2))
    expect(listSessions(missing)).toEqual([])
    expect(loadSession(missing, 'abc')).toBeNull()
  })
})
