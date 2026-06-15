// 7.12: Working-Tree-Review für den Chat-Arbeitsordner — geänderte Dateien sehen + pro Datei zurücknehmen
// (wie VSCodes Source-Control, aber auf `currentCwd`). KEIN Electron-Import (ipc.ts reicht den cwd rein).
// `parseStatus` ist rein/testbar; die git/fs-Wrapper kapseln die Seiteneffekte. Anders als selfsteer.ts
// (Worktree/Branch) arbeitet das hier direkt auf dem Live-Ordner — Rücknahme ist deshalb pro Datei + im UI
// bestätigungspflichtig.
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import type { ChangedFile } from '../shared/agent'

function git(cwd: string, args: string[]): { ok: boolean; out: string; err: string } {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' }
}

/**
 * PURE: `git status --porcelain`-Ausgabe → strukturierte Liste. Format je Zeile: `XY PATH` (X=Index/staged,
 * Y=Worktree), Rename als `R  ORIG -> NEW` (wir nehmen NEW), Untracked als `?? PATH`. Quotepath wird beim
 * Aufruf abgeschaltet, daher i. d. R. literale Pfade; umschließende Quotes werden defensiv entfernt.
 */
export function parseStatus(porcelain: string): ChangedFile[] {
  const files: ChangedFile[] = []
  for (const raw of porcelain.split('\n')) {
    if (raw.length < 4) continue
    const x = raw[0]
    const y = raw[1]
    let p = raw.slice(3)
    const arrow = p.indexOf(' -> ')
    if (arrow !== -1) p = p.slice(arrow + 4) // Rename/Copy: neuen Pfad nehmen
    p = p.trim().replace(/^"(.*)"$/, '$1')
    if (!p) continue
    let status: ChangedFile['status']
    if (x === '?' && y === '?') status = 'untracked'
    else if (x === 'R' || y === 'R') status = 'renamed'
    else if (x === 'A' || y === 'A') status = 'added'
    else if (x === 'D' || y === 'D') status = 'deleted'
    else status = 'modified'
    files.push({ path: p, status, staged: x !== ' ' && x !== '?' })
  }
  return files
}

/** Ist `cwd` ein Git-Arbeitsbaum? (sonst gibt es keinen Diff zu zeigen). */
export function isGitRepo(cwd: string): boolean {
  return git(cwd, ['rev-parse', '--is-inside-work-tree']).out.trim() === 'true'
}

/** Geänderte Dateien im Arbeitsordner (leer, wenn kein Repo / sauber). */
export function changedFiles(cwd: string): ChangedFile[] {
  const r = git(cwd, ['-c', 'core.quotepath=false', 'status', '--porcelain'])
  return r.ok ? parseStatus(r.out) : []
}

/** Ist die Datei git-getrackt (im Index/HEAD)? */
function isTracked(cwd: string, relPath: string): boolean {
  return git(cwd, ['ls-files', '--error-unmatch', '--', relPath]).ok
}

/**
 * Unified-Diff EINER Datei. Getrackt → `diff HEAD` (alle Änderungen seit letztem Commit, inkl. Löschung).
 * Untracked (neu) → `diff --no-index` gegen /dev/null = komplett als „neu hinzugefügt" (Exit 1 ist normal).
 */
export function fileDiff(cwd: string, relPath: string): string {
  if (isTracked(cwd, relPath)) {
    return git(cwd, ['diff', 'HEAD', '--', relPath]).out
  }
  return git(cwd, ['diff', '--no-index', '/dev/null', relPath]).out
}

/**
 * Eine Datei zurücknehmen. Getrackt (modified/deleted) → `checkout HEAD -- <datei>` (auf letzten Commit).
 * Untracked (neu vom Agenten angelegt) → Datei löschen, pfadgeprüft (muss innerhalb cwd liegen).
 * DESTRUKTIV — das UI fragt vorher nach.
 */
export function discardFile(cwd: string, relPath: string): { ok: boolean; err: string } {
  if (typeof relPath !== 'string' || relPath.trim() === '') return { ok: false, err: 'Kein Pfad.' }
  if (isTracked(cwd, relPath)) {
    const r = git(cwd, ['checkout', 'HEAD', '--', relPath])
    return { ok: r.ok, err: r.ok ? '' : r.err || r.out }
  }
  // Untracked → löschen, aber nur innerhalb des Arbeitsordners (kein Ausbruch via ../).
  const root = path.resolve(cwd)
  const abs = path.resolve(cwd, relPath)
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    return { ok: false, err: 'Pfad außerhalb des Arbeitsordners.' }
  }
  try {
    fs.rmSync(abs, { force: true })
    return { ok: true, err: '' }
  } catch (e) {
    return { ok: false, err: e instanceof Error ? e.message : String(e) }
  }
}
