import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { createLogger, formatLine, shouldRotate } from './logger'

// logger.ts ist FS-isoliert (Pfad als Parameter) → mit Temp-Ordner testbar. Schwerpunkt: JSONL-Form,
// Rotations-Entscheidung (Probe „Log läuft nicht voll") + echte Datei-Rotation.

describe('formatLine (JSONL)', () => {
  it('baut ein gültiges JSON-Objekt mit ts/level/msg + meta', () => {
    const line = formatLine('2026-06-17T10:00:00Z', 'error', 'boom', { code: 42 })
    expect(line.endsWith('\n')).toBe(true)
    expect(JSON.parse(line)).toEqual({ ts: '2026-06-17T10:00:00Z', level: 'error', msg: 'boom', code: 42 })
  })
  it('reservierte Felder gewinnen vor gleichnamigem meta', () => {
    const o = JSON.parse(formatLine('T', 'info', 'echt', { msg: 'fake', level: 'fake' }))
    expect(o.msg).toBe('echt')
    expect(o.level).toBe('info')
  })
})

describe('shouldRotate', () => {
  it('rotiert erst, wenn die Datei sonst das Limit überschritte (und nicht leer ist)', () => {
    expect(shouldRotate(0, 500, 1000)).toBe(false) // leere Datei nie rotieren
    expect(shouldRotate(600, 300, 1000)).toBe(false) // passt noch
    expect(shouldRotate(800, 300, 1000)).toBe(true) // 1100 > 1000
  })
})

describe('createLogger: Rotation hält den Platz beschränkt (Probe)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
  })

  it('rotiert bei Überlauf und behält höchstens maxFiles Dateien', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-log-'))
    const logger = createLogger(dir, 200, 3) // 200 B/Datei, max 3 Dateien
    // viele Zeilen schreiben → mehrfach rotieren
    for (let i = 0; i < 50; i++) logger.log('info', `Zeile-${i}-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`)
    const files = fs.readdirSync(dir).filter((f) => f.startsWith('app.log'))
    expect(files.length).toBeLessThanOrEqual(3) // app.log + .1 + .2 — läuft NICHT voll
    expect(files).toContain('app.log')
    // die aktuelle Datei ist gültiges JSONL
    const last = fs.readFileSync(path.join(dir, 'app.log'), 'utf8').trim().split('\n')
    expect(() => last.forEach((l) => JSON.parse(l))).not.toThrow()
  })
})
