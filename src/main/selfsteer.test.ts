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
  touchesProtectedPaths,
  touchesSecrets,
  parsePlan,
  parseNextStep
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

describe('touchesSecrets (Apply-Leitplanke)', () => {
  const diffFor = (...files: string[]): string =>
    files
      .map((f) => `diff --git a/${f} b/${f}\nindex 111..222 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+x\n`)
      .join('')

  it('nur Secrets (.env*/.mcp.json) → true', () => {
    expect(touchesSecrets(diffFor('.env'))).toBe(true)
    expect(touchesSecrets(diffFor('src/x/.env.local'))).toBe(true)
    expect(touchesSecrets(diffFor('.mcp.json'))).toBe(true)
  })
  it('App-/Build-Code ist KEIN Secret → false (Secrets sind enger als Schutzpfade)', () => {
    expect(touchesSecrets(diffFor('src/main/ipc.ts'))).toBe(false)
    expect(touchesSecrets(diffFor('package.json'))).toBe(false)
    expect(touchesSecrets(diffFor('tsconfig.web.json'))).toBe(false)
  })
  it('gemischter Diff mit EINER Secret-Datei → true', () => {
    expect(touchesSecrets(diffFor('src/main/agent.ts', '.env'))).toBe(true)
  })
  it('leerer Diff → false', () => {
    expect(touchesSecrets('')).toBe(false)
  })
})

describe('parsePlan (G5.4)', () => {
  it('nummerierte Liste (1. / 2.)', () => {
    expect(parsePlan('1. Erster Schritt\n2. Zweiter Schritt')).toEqual(['Erster Schritt', 'Zweiter Schritt'])
  })
  it('akzeptiert 1) und 1: und Bullets', () => {
    expect(parsePlan('1) A\n2: B\n- C\n* D')).toEqual(['A', 'B', 'C', 'D'])
  })
  it('ignoriert Einleitung + Leerzeilen', () => {
    expect(parsePlan('Hier mein Plan:\n\n1. Tu X\n\n2. Tu Y\n\nViel Erfolg!')).toEqual(['Tu X', 'Tu Y'])
  })
  it('kappt auf max (Default 5)', () => {
    const text = Array.from({ length: 8 }, (_, i) => `${i + 1}. Schritt ${i + 1}`).join('\n')
    expect(parsePlan(text).length).toBe(5)
    expect(parsePlan(text, 3).length).toBe(3)
  })
  it('kein Listenpunkt → []', () => {
    expect(parsePlan('Ich bin mir unsicher, was zu tun ist.')).toEqual([])
    expect(parsePlan('')).toEqual([])
  })
})

describe('parseNextStep (G5.5)', () => {
  it('DONE / FERTIG / ZIEL ERREICHT → done', () => {
    expect(parseNextStep('DONE')).toEqual({ done: true })
    expect(parseNextStep('fertig')).toEqual({ done: true })
    expect(parseNextStep('Ziel erreicht')).toEqual({ done: true })
    expect(parseNextStep('- **DONE**')).toEqual({ done: true })
  })
  it('nächster Schritt als Liste oder Zeile', () => {
    expect(parseNextStep('1. Füge X in datei.ts hinzu')).toEqual({ done: false, step: 'Füge X in datei.ts hinzu' })
    expect(parseNextStep('Ergänze die Hilfe-Seite')).toEqual({ done: false, step: 'Ergänze die Hilfe-Seite' })
  })
  it('nimmt die ERSTE Schritt-Zeile', () => {
    expect(parseNextStep('Als nächstes:\n1. Tu A\n2. Tu B')).toEqual({ done: false, step: 'Tu A' })
  })
  it('leer → done (sicherer Abbruch)', () => {
    expect(parseNextStep('')).toEqual({ done: true })
    expect(parseNextStep('   \n  ')).toEqual({ done: true })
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
