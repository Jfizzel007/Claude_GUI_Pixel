import { describe, it, expect, afterEach } from 'vitest'
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { parseStatus, isGitRepo, changedFiles, fileDiff, discardFile } from './gitwork'

// parseStatus ist rein — Schwerpunkt: alle Status-Varianten + Rename + Quotes robust parsen.
describe('parseStatus (git status --porcelain)', () => {
  it('erkennt modified (staged/unstaged), added, untracked, deleted, renamed', () => {
    const out = [
      ' M src/a.ts',
      'M  src/b.ts',
      'A  neu.ts',
      '?? wild.txt',
      ' D weg.ts',
      'R  alt.ts -> neu2.ts'
    ].join('\n')
    const f = parseStatus(out)
    expect(f).toEqual([
      { path: 'src/a.ts', status: 'modified', staged: false },
      { path: 'src/b.ts', status: 'modified', staged: true },
      { path: 'neu.ts', status: 'added', staged: true },
      { path: 'wild.txt', status: 'untracked', staged: false },
      { path: 'weg.ts', status: 'deleted', staged: false },
      { path: 'neu2.ts', status: 'renamed', staged: true }
    ])
  })

  it('entfernt umschließende Quotes + ignoriert leere/zu kurze Zeilen', () => {
    const f = parseStatus('?? "mit zeichen.ts"\n\n x\n')
    expect(f).toEqual([{ path: 'mit zeichen.ts', status: 'untracked', staged: false }])
  })
})

// Integration mit einem echten Temp-Git-Repo (das Modul ruft echtes git auf).
describe('gitwork IO (Temp-Repo)', () => {
  let dir = ''
  function g(args: string[]): void {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
    if (r.status !== 0 && !args.includes('--no-index')) throw new Error('git ' + args.join(' ') + ': ' + r.stderr)
  }
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('isGitRepo false außerhalb, true im Repo', async () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-plain-'))
    try {
      expect(await isGitRepo(plain)).toBe(false)
    } finally {
      fs.rmSync(plain, { recursive: true, force: true })
    }
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    g(['init'])
    expect(await isGitRepo(dir)).toBe(true)
  })

  it('changedFiles + fileDiff + discard: modifizierte (tracked) Datei zurücknehmen', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    g(['init']); g(['config', 'user.email', 't@e.st']); g(['config', 'user.name', 'Test'])
    fs.writeFileSync(path.join(dir, 'a.txt'), 'eins\n')
    g(['add', '-A']); g(['commit', '-m', 'init'])
    // Agent-Edit simulieren:
    fs.writeFileSync(path.join(dir, 'a.txt'), 'eins\nzwei\n')
    const files = await changedFiles(dir)
    expect(files).toEqual([{ path: 'a.txt', status: 'modified', staged: false }])
    expect(await fileDiff(dir, 'a.txt')).toContain('+zwei')
    // Zurücknehmen → wieder auf den Commit-Stand (Zeilenenden via autocrlf normalisieren)
    expect((await discardFile(dir, 'a.txt')).ok).toBe(true)
    expect(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8').replace(/\r\n/g, '\n')).toBe('eins\n')
    expect(await changedFiles(dir)).toEqual([])
  })

  it('untracked (neu angelegte) Datei: Diff zeigt sie, discard löscht sie', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    g(['init']); g(['config', 'user.email', 't@e.st']); g(['config', 'user.name', 'Test'])
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'x\n')
    g(['add', '-A']); g(['commit', '-m', 'init'])
    fs.writeFileSync(path.join(dir, 'neu.txt'), 'hallo\n')
    expect(await changedFiles(dir)).toEqual([{ path: 'neu.txt', status: 'untracked', staged: false }])
    expect(await fileDiff(dir, 'neu.txt')).toContain('+hallo')
    expect((await discardFile(dir, 'neu.txt')).ok).toBe(true)
    expect(fs.existsSync(path.join(dir, 'neu.txt'))).toBe(false)
  })

  it('discard verweigert Pfad-Ausbruch (../) für untracked', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-git-'))
    g(['init'])
    const res = await discardFile(dir, '../escape.txt')
    expect(res.ok).toBe(false)
  })
})
