import { describe, it, expect, afterEach } from 'vitest'
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  slugify,
  branchName,
  isClean,
  parseVerdict,
  readHistory,
  appendHistory,
  touchesProtectedPaths
} from './selfsteer'

describe('slugify', () => {
  it('macht kebab-case, ersetzt Umlaute', () => {
    expect(slugify('Füge Zeile hinzu')).toBe('fuege-zeile-hinzu')
  })
  it('entfernt Sonderzeichen + Rand-Bindestriche', () => {
    expect(slugify('  Hallo! (Welt) ')).toBe('hallo-welt')
  })
  it('leer/nur-Sonderzeichen → "task"', () => {
    expect(slugify('!!!')).toBe('task')
    expect(slugify('')).toBe('task')
  })
  it('kappt auf 40 Zeichen', () => {
    expect(slugify('a'.repeat(60)).length).toBe(40)
  })
})

describe('branchName', () => {
  it('baut self-steer/<slug>-<id>', () => {
    expect(branchName('Neue Funktion', 'abc12')).toBe('self-steer/neue-funktion-abc12')
  })
})

describe('parseVerdict (G5.2)', () => {
  it('liest VERDICT: PASS', () => {
    expect(parseVerdict('Alles sauber.\nVERDICT: PASS')).toBe('pass')
  })
  it('liest VERDICT: FAIL (case-insensitiv)', () => {
    expect(parseVerdict('Bug gefunden\nverdict: fail\n')).toBe('fail')
  })
  it('nimmt das LETZTE Verdict (autoregressiv: Urteil zuletzt)', () => {
    expect(parseVerdict('VERDICT: FAIL ... Korrektur ... VERDICT: PASS')).toBe('pass')
  })
  it('kein Verdict → unknown', () => {
    expect(parseVerdict('Ich bin mir nicht sicher.')).toBe('unknown')
  })
})

describe('readHistory/appendHistory (G5.2)', () => {
  let file = ''
  afterEach(() => {
    if (file) fs.rmSync(path.dirname(file), { recursive: true, force: true })
    file = ''
  })

  it('fehlende Datei → []; appendHistory legt an und stellt neueste nach vorne', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'sub', 'self-steer-history.json') // sub fehlt → mkdir muss greifen
    expect(readHistory(file)).toEqual([])
    appendHistory(file, { task: 'A', outcome: 'applied', verdict: 'pass', ts: 1 })
    appendHistory(file, { task: 'B', outcome: 'discarded', ts: 2 })
    const list = readHistory(file)
    expect(list.map((e) => e.task)).toEqual(['B', 'A'])
    expect(list[1].verdict).toBe('pass')
  })

  it('kappt auf 50 Einträge', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'h.json')
    for (let i = 0; i < 55; i++) appendHistory(file, { task: `t${i}`, outcome: 'applied', ts: i })
    const list = readHistory(file)
    expect(list.length).toBe(50)
    expect(list[0].task).toBe('t54') // neueste zuerst
  })

  it('kaputte JSON → []', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-hist-'))
    file = path.join(dir, 'broken.json')
    fs.writeFileSync(file, '{nicht json', 'utf8')
    expect(readHistory(file)).toEqual([])
  })
})

describe('touchesProtectedPaths (G5.3)', () => {
  const diffFor = (...files: string[]): string =>
    files
      .map((f) => `diff --git a/${f} b/${f}\nindex 111..222 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+x\n`)
      .join('')

  it('sauberer Diff (nur app-brain) → false', () => {
    expect(touchesProtectedPaths(diffFor('app-brain/capabilities.md'))).toBe(false)
  })
  it('Self-Steering-/Build-Dateien → true', () => {
    expect(touchesProtectedPaths(diffFor('src/main/ipc.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/main/selfsteer.ts'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('package.json'))).toBe(true)
  })
  it('Secrets (.env*) und .mcp.json → true', () => {
    expect(touchesProtectedPaths(diffFor('.env'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('src/x/.env.local'))).toBe(true)
    expect(touchesProtectedPaths(diffFor('.mcp.json'))).toBe(true)
  })
  it('tsconfig*.json → true', () => {
    expect(touchesProtectedPaths(diffFor('tsconfig.web.json'))).toBe(true)
  })
  it('gemischter Diff mit EINER Schutzdatei → true', () => {
    expect(touchesProtectedPaths(diffFor('app-brain/core.md', 'src/main/platform.ts'))).toBe(true)
  })
  it('leerer Diff → false', () => {
    expect(touchesProtectedPaths('')).toBe(false)
  })
  it('ähnlicher, aber nicht geschützter Name → false', () => {
    expect(touchesProtectedPaths(diffFor('src/renderer/src/ipc-helper.ts'))).toBe(false)
  })
})

describe('isClean (Temp-Git-Repo)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('frisches Repo ohne Änderungen → clean; untracked Datei → nicht clean', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    spawnSync('git', ['-C', dir, 'init'], { encoding: 'utf8' })
    expect(isClean(dir)).toBe(true)
    fs.writeFileSync(path.join(dir, 'x.txt'), 'hi')
    expect(isClean(dir)).toBe(false)
  })
})
