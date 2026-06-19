// Tests für training.ts (Schritt 6.3/6.4) — parseStats + parseProgress + parseRequest, rein/testbar.
import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { parseStats, parseProgress, parseRequest, parseSpec, parseScore, appendRun } from './training'
import { readPixelLabKey, clampSize } from './pixellab'

describe('parseSpec (Backend-Runner)', () => {
  it('liest JSON aus ```json-Fence', () => {
    const out = 'Hier die Spec:\n```json\n{"description":"chibi catgirl, peach hair","width":96,"height":96,"no_background":false}\n```'
    expect(parseSpec(out)).toEqual({ description: 'chibi catgirl, peach hair', width: 96, height: 96, no_background: false })
  })
  it('liest bloßes {…} ohne Fence; Defaults greifen', () => {
    expect(parseSpec('{"description":"x"}')).toEqual({ description: 'x', width: 64, height: 64, no_background: true })
  })
  it('akzeptiert image_size{width,height}', () => {
    expect(parseSpec('{"description":"y","image_size":{"width":32,"height":48}}')).toMatchObject({ width: 32, height: 48 })
  })
  it('Fallback: kein JSON → ganzer Text als description', () => {
    const s = parseSpec('einfach ein süßes Sprite')
    expect(s.description).toBe('einfach ein süßes Sprite')
    expect(s.width).toBe(64)
  })
})

describe('parseScore (Backend-Runner)', () => {
  it('nimmt das LETZTE SCORE', () => {
    expect(parseScore('SCORE: 80 ... korrigiert ... SCORE: 60')).toBe(60)
  })
  it('case-insensitiv, kein Score → null, außerhalb 0-100 → null', () => {
    expect(parseScore('score: 72')).toBe(72)
    expect(parseScore('kein Urteil')).toBe(null)
    expect(parseScore('SCORE: 150')).toBe(null)
  })
})

describe('clampSize', () => {
  it('begrenzt auf 16–400, rundet, fängt NaN', () => {
    expect(clampSize(5)).toBe(16)
    expect(clampSize(999)).toBe(400)
    expect(clampSize(63.6)).toBe(64)
    expect(clampSize(NaN)).toBe(64)
  })
})

describe('readPixelLabKey', () => {
  let dir = ''
  let savedKey: string | undefined
  beforeEach(() => {
    savedKey = process.env.PIXELLAB_API_KEY
    delete process.env.PIXELLAB_API_KEY
  })
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
    if (savedKey !== undefined) process.env.PIXELLAB_API_KEY = savedKey
    else delete process.env.PIXELLAB_API_KEY
  })
  it('liest aus .mcp.json (Bearer-Präfix entfernt)', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-mcp-'))
    fs.writeFileSync(
      path.join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { pixellab: { headers: { Authorization: 'Bearer abc-123' } } } })
    )
    expect(readPixelLabKey(dir)).toBe('abc-123')
  })
  it('env hat Vorrang; fehlt alles → null', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-mcp-'))
    process.env.PIXELLAB_API_KEY = 'env-key'
    expect(readPixelLabKey(dir)).toBe('env-key')
    delete process.env.PIXELLAB_API_KEY
    expect(readPixelLabKey(dir)).toBe(null)
  })
})

describe('appendRun (Backend-Runner)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })
  it('legt stats.json an und hängt Läufe an', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-stats-'))
    appendRun(dir, 'Pixel-Art / PixelLab', { task: 'A', score: 60, ts: '2026-06-15', note: 'n' })
    appendRun(dir, 'Pixel-Art / PixelLab', { task: 'B', score: 70, ts: '2026-06-15', note: 'm' })
    const data = JSON.parse(fs.readFileSync(path.join(dir, 'stats.json'), 'utf8'))
    expect(data.domain).toBe('Pixel-Art / PixelLab')
    expect(data.runs.map((r: { score: number }) => r.score)).toEqual([60, 70])
  })
})

describe('parseStats', () => {
  it('parst gültiges JSON mit domain und scores', () => {
    const json = JSON.stringify({
      domain: 'Pixel-Art / Aseprite',
      runs: [
        { task: 'A', score: 72, ts: '2026-01-01' },
        { task: 'B', score: 85 }
      ]
    })
    const result = parseStats(json)
    expect(result.domain).toBe('Pixel-Art / Aseprite')
    expect(result.scores).toEqual([72, 85])
  })

  it('gibt domain:"" und scores:[] bei fehlendem JSON zurück', () => {
    const result = parseStats('')
    expect(result).toEqual({ domain: '', scores: [] })
  })

  it('gibt domain:"" und scores:[] bei kaputtem JSON zurück', () => {
    const result = parseStats('{nicht:json')
    expect(result).toEqual({ domain: '', scores: [] })
  })

  it('filtert Einträge mit nicht-numerischem score heraus', () => {
    const json = JSON.stringify({
      domain: 'Code',
      runs: [
        { task: 'A', score: 50 },
        { task: 'B', score: 'hoch' },
        { task: 'C', score: null },
        { task: 'D', score: 70 }
      ]
    })
    const result = parseStats(json)
    expect(result.domain).toBe('Code')
    expect(result.scores).toEqual([50, 70])
  })

  it('gibt scores:[] zurück wenn runs leer ist', () => {
    const json = JSON.stringify({ domain: 'Test', runs: [] })
    const result = parseStats(json)
    expect(result.domain).toBe('Test')
    expect(result.scores).toEqual([])
  })

  it('gibt scores:[] zurück wenn runs fehlt', () => {
    const json = JSON.stringify({ domain: 'X' })
    const result = parseStats(json)
    expect(result.domain).toBe('X')
    expect(result.scores).toEqual([])
  })

  it('gibt domain:"" zurück wenn domain kein String ist', () => {
    const json = JSON.stringify({ domain: 42, runs: [{ task: 'A', score: 60 }] })
    const result = parseStats(json)
    expect(result.domain).toBe('')
    expect(result.scores).toEqual([60])
  })

  it('gibt domain:"" und scores:[] zurück wenn JSON kein Objekt ist', () => {
    expect(parseStats('null')).toEqual({ domain: '', scores: [] })
    expect(parseStats('"string"')).toEqual({ domain: '', scores: [] })
    expect(parseStats('42')).toEqual({ domain: '', scores: [] })
  })
})

describe('parseProgress', () => {
  const validJson = JSON.stringify({
    running: true,
    current: 2,
    total: 5,
    label: 'Iteration 2: Schattierung',
    startedAtMs: 1718360000000,
    avgRunMs: 90000
  })

  it('parst gültiges JSON korrekt', () => {
    const result = parseProgress(validJson)
    expect(result).not.toBeNull()
    expect(result?.running).toBe(true)
    expect(result?.current).toBe(2)
    expect(result?.total).toBe(5)
    expect(result?.label).toBe('Iteration 2: Schattierung')
    expect(result?.startedAtMs).toBe(1718360000000)
    expect(result?.avgRunMs).toBe(90000)
  })

  it('gibt null bei kaputtem JSON zurück', () => {
    expect(parseProgress('{kaputt')).toBeNull()
  })

  it('gibt null bei leerem String zurück', () => {
    expect(parseProgress('')).toBeNull()
  })

  it('gibt null bei Array zurück', () => {
    expect(parseProgress('[]')).toBeNull()
  })

  it('gibt null bei String-Primitiv zurück', () => {
    expect(parseProgress('"x"')).toBeNull()
  })

  it('gibt null bei null zurück', () => {
    expect(parseProgress('null')).toBeNull()
  })

  it('gibt null bei Zahl zurück', () => {
    expect(parseProgress('42')).toBeNull()
  })

  it('gibt null zurück wenn running fehlt', () => {
    const json = JSON.stringify({ current: 1, total: 3, label: 'x', startedAtMs: 0, avgRunMs: 0 })
    expect(parseProgress(json)).toBeNull()
  })

  it('gibt null zurück wenn running kein boolean ist', () => {
    const json = JSON.stringify({ running: 'yes', current: 1, total: 3, label: 'x', startedAtMs: 0, avgRunMs: 0 })
    expect(parseProgress(json)).toBeNull()
  })

  it('setzt nicht-numerische Zahlenfelder auf 0', () => {
    const json = JSON.stringify({ running: false, current: 'a', total: null, label: 'x', startedAtMs: undefined, avgRunMs: NaN })
    const result = parseProgress(json)
    expect(result).not.toBeNull()
    expect(result?.current).toBe(0)
    expect(result?.total).toBe(0)
    expect(result?.startedAtMs).toBe(0)
    expect(result?.avgRunMs).toBe(0)
  })

  it('setzt fehlendes label auf leeren String', () => {
    const json = JSON.stringify({ running: true, current: 1, total: 2, startedAtMs: 0, avgRunMs: 0 })
    const result = parseProgress(json)
    expect(result).not.toBeNull()
    expect(result?.label).toBe('')
  })
})

describe('parseRequest', () => {
  const validJson = JSON.stringify({
    reference: '/home/user/ref.png',
    runs: 7,
    judge: 'streng-anker',
    inspiration: ['/home/user/a.png', '/home/user/b.png'],
    requestedAtMs: 1718360000000,
    status: 'queued'
  })

  it('parst gültiges JSON korrekt', () => {
    const result = parseRequest(validJson)
    expect(result).not.toBeNull()
    expect(result?.reference).toBe('/home/user/ref.png')
    expect(result?.runs).toBe(7)
    expect(result?.judge).toBe('streng-anker')
    expect(result?.inspiration).toEqual(['/home/user/a.png', '/home/user/b.png'])
    expect(result?.requestedAtMs).toBe(1718360000000)
    expect(result?.status).toBe('queued')
  })

  it('gibt null bei kaputtem JSON zurück', () => {
    expect(parseRequest('{kaputt')).toBeNull()
  })

  it('liest width/height/notes (gültig)', () => {
    const json = JSON.stringify({ reference: 'x', runs: 1, judge: 'streng-anker', inspiration: [], requestedAtMs: 0, status: 'queued', width: 96, height: 128, notes: 'Fokus aufs Gesicht' })
    const r = parseRequest(json)
    expect(r?.width).toBe(96)
    expect(r?.height).toBe(128)
    expect(r?.notes).toBe('Fokus aufs Gesicht')
  })

  it('width/height außerhalb 16..400 oder fehlend → undefined; notes fehlend → undefined', () => {
    const json = JSON.stringify({ reference: 'x', runs: 1, judge: 'standard', inspiration: [], requestedAtMs: 0, status: 'queued', width: 9, height: 9999 })
    const r = parseRequest(json)
    expect(r?.width).toBeUndefined()
    expect(r?.height).toBeUndefined()
    expect(r?.notes).toBeUndefined()
  })

  it('gibt null bei leerem String zurück', () => {
    expect(parseRequest('')).toBeNull()
  })

  it('setzt runs auf 5 wenn außerhalb 1..20 (zu groß)', () => {
    const json = JSON.stringify({ reference: 'x', runs: 99, judge: 'standard', inspiration: [], requestedAtMs: 0, status: 'queued' })
    const result = parseRequest(json)
    expect(result?.runs).toBe(5)
  })

  it('setzt runs auf 5 wenn außerhalb 1..20 (0)', () => {
    const json = JSON.stringify({ reference: 'x', runs: 0, judge: 'standard', inspiration: [], requestedAtMs: 0, status: 'queued' })
    const result = parseRequest(json)
    expect(result?.runs).toBe(5)
  })

  it('setzt fehlende Felder auf Defaults', () => {
    const json = JSON.stringify({ reference: 'r' })
    const result = parseRequest(json)
    expect(result).not.toBeNull()
    expect(result?.runs).toBe(5)
    expect(result?.judge).toBe('')
    expect(result?.inspiration).toEqual([])
    expect(result?.requestedAtMs).toBe(0)
    expect(result?.status).toBe('queued')
  })

  it('gibt null bei Nicht-Objekt zurück', () => {
    expect(parseRequest('null')).toBeNull()
    expect(parseRequest('"string"')).toBeNull()
    expect(parseRequest('42')).toBeNull()
    expect(parseRequest('[]')).toBeNull()
  })

  it('filtert Nicht-Strings aus inspiration heraus', () => {
    const json = JSON.stringify({ reference: 'r', runs: 3, judge: 'standard', inspiration: ['a.png', 42, null, 'b.png'], requestedAtMs: 0, status: 'queued' })
    const result = parseRequest(json)
    expect(result?.inspiration).toEqual(['a.png', 'b.png'])
  })
})
