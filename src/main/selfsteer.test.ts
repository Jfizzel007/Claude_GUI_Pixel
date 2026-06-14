import { describe, it, expect, afterEach } from 'vitest'
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { slugify, branchName, isClean } from './selfsteer'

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
