import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  appBrainLessonsDir,
  appRepoRoot,
  appVaultRoot,
  readAppBrainCore,
  readBrainContext,
  readGlobalBrainIndex,
  readProjectBrain,
  readProjectClaudeMd,
  readVaultIndex
} from './brain-fs'

// 7.25b/2: brain-fs ist die electron-freie, kandidaten-parametrisierte Wahrheit fürs Gehirn-Lesen
// (GUI + Headless-CLI teilen sie). Hier mit echten Temp-Ordnern geprüft — Schwerpunkt: dieselben
// Inhalte landen im Kontext wie zuvor inline in ipc.ts, plus Robustheit (fehlende Dateien → leer).

const mk = (...p: string[]): string => path.join(...p)
const write = (file: string, content: string): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content, 'utf8')
}

describe('brain-fs (Temp-Ordner)', () => {
  let appRoot = ''
  let proj = ''
  let home = ''

  beforeEach(() => {
    appRoot = fs.mkdtempSync(mk(os.tmpdir(), 'cgp-bfs-app-'))
    proj = fs.mkdtempSync(mk(os.tmpdir(), 'cgp-bfs-proj-'))
    home = fs.mkdtempSync(mk(os.tmpdir(), 'cgp-bfs-home-'))
    // App-Gehirn (GUI-Repo)
    write(mk(appRoot, 'app-brain', 'core.md'), '# KERN\nIch bin die GUI.')
    write(mk(appRoot, 'app-brain', 'lessons', 'index.md'), '- [[g1]] — globale Lehre')
    write(mk(appRoot, 'vault', 'index.md'), '- [[p1]] — GUI-Projekt-Seite')
    write(mk(appRoot, 'package.json'), '{"name":"x"}')
    fs.mkdirSync(mk(appRoot, '.git'), { recursive: true })
  })

  afterEach(() => {
    for (const d of [appRoot, proj, home]) if (d) fs.rmSync(d, { recursive: true, force: true })
  })

  it('readAppBrainCore: erster Kandidat mit core.md gewinnt, sonst leer', () => {
    expect(readAppBrainCore([appRoot])).toContain('Ich bin die GUI.')
    expect(readAppBrainCore([proj])).toBe('') // proj hat kein app-brain/core.md
    expect(readAppBrainCore(['/does/not/exist', appRoot])).toContain('Ich bin die GUI.') // Fallback-Kandidat
  })

  it('readGlobalBrainIndex / readVaultIndex liefern Inhalt + Wurzel', () => {
    const g = readGlobalBrainIndex([appRoot])
    expect(g.content).toContain('globale Lehre')
    expect(g.root).toBe(mk(appRoot, 'app-brain', 'lessons'))
    const v = readVaultIndex([appRoot])
    expect(v.content).toContain('GUI-Projekt-Seite')
    expect(v.root).toBe(mk(appRoot, 'vault'))
    expect(readGlobalBrainIndex([proj]).content).toBe('')
  })

  it('appBrainLessonsDir / appVaultRoot / appRepoRoot finden die Ordner (sonst null/leer)', () => {
    expect(appBrainLessonsDir([appRoot])).toBe(mk(appRoot, 'app-brain', 'lessons'))
    expect(appBrainLessonsDir([proj])).toBeNull()
    expect(appVaultRoot([appRoot])).toBe(mk(appRoot, 'vault'))
    expect(appVaultRoot([proj])).toBe('')
    expect(appRepoRoot([appRoot])).toBe(appRoot) // package.json + .git
    expect(appRepoRoot([proj])).toBeNull() // kein .git/package.json
  })

  it('readProjectBrain: cwd-eigenes Gehirn gewinnt vor GUI-Fallback', () => {
    write(mk(proj, 'vault', 'index.md'), '- [[x]] — Fremd-Projekt-Seite')
    write(mk(proj, 'PLAN.md'), '# PLAN')
    const pb = readProjectBrain(proj, home, [appRoot])
    expect(pb.content).toContain('Fremd-Projekt-Seite')
    expect(pb.root).toBe(mk(proj, 'vault'))
    expect(pb.planPath).toBe(mk(proj, 'PLAN.md'))
  })

  it('readProjectBrain: ohne cwd-Vault → GUI-Heimatbasis NUR wenn cwd===home', () => {
    // gewählter Fremd-Ordner ohne Vault → kein Projekt-Gehirn
    expect(readProjectBrain(proj, home, [appRoot]).content).toBe('')
    // kein Ordner gewählt (cwd === home) → GUI-eigenes Gehirn als Heimatbasis
    const fallback = readProjectBrain(home, home, [appRoot])
    expect(fallback.content).toContain('GUI-Projekt-Seite')
    expect(fallback.root).toBe(mk(appRoot, 'vault'))
  })

  it('readBrainContext: Kern + GLOBAL + PROJEKT landen alle im Kontext', () => {
    write(mk(proj, 'vault', 'index.md'), '- [[x]] — Fremd-Projekt-Seite')
    const ctx = readBrainContext(proj, home, [appRoot])
    expect(ctx).toContain('Ich bin die GUI.') // Kern
    expect(ctx).toContain('globale Lehre') // GLOBAL-Schicht
    expect(ctx).toContain('Fremd-Projekt-Seite') // PROJEKT-Schicht
    expect(ctx).toContain('Globales Gehirn (projektübergreifend)')
    expect(ctx).toContain('Projekt-Gehirn')
  })

  it('readBrainContext: FP.1 — Projekt-Profil des cwd wird vorangestellt (GUI+CLI, eine Wahrheit)', () => {
    // cwd mit erkennbarem Stack (package.json + electron-Dep + tsconfig) → Profil-Block erscheint VOR dem Kern.
    write(mk(proj, 'package.json'), '{"name":"foo","dependencies":{"electron":"^31"}}')
    write(mk(proj, 'tsconfig.json'), '{}')
    const ctx = readBrainContext(proj, home, [appRoot])
    expect(ctx).toContain('## Projekt-Profil (heuristisch erkannt)')
    expect(ctx).toContain('TypeScript')
    expect(ctx).toContain('Electron')
    expect(ctx.indexOf('Projekt-Profil')).toBeLessThan(ctx.indexOf('Ich bin die GUI.')) // Profil VOR dem Kern
  })

  it('readBrainContext: ohne erkennbaren Stack KEIN Profil-Block (unverändert)', () => {
    const ctx = readBrainContext(proj, home, [appRoot]) // proj leer → kein Manifest
    expect(ctx).not.toContain('Projekt-Profil')
    expect(ctx).toContain('Ich bin die GUI.')
  })

  it('readBrainContext: fehlende Schichten werden weggelassen (nur Kern bleibt)', () => {
    const bare = fs.mkdtempSync(mk(os.tmpdir(), 'cgp-bfs-bare-'))
    try {
      write(mk(bare, 'app-brain', 'core.md'), '# NUR KERN')
      const ctx = readBrainContext(proj, home, [bare]) // kein lessons-index, kein vault
      expect(ctx).toBe('# NUR KERN')
    } finally {
      fs.rmSync(bare, { recursive: true, force: true })
    }
  })
})

describe('readProjectClaudeMd (Sicherheits-Kompensation: CLAUDE.md selbst laden bei settingSources:[])', () => {
  let dir = ''
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-claudemd-')) })
  afterEach(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }) })

  it('liest <cwd>/CLAUDE.md mit Kontext-Kopf; fehlt → leer', () => {
    expect(readProjectClaudeMd(dir)).toBe('')
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'Nutze pnpm, nicht npm.')
    const out = readProjectClaudeMd(dir)
    expect(out).toContain('CLAUDE.md des Projekts')
    expect(out).toContain('Nutze pnpm, nicht npm.')
  })

  it('kappt überlange CLAUDE.md (kein Kontext-Überlauf)', () => {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'x'.repeat(20000))
    const out = readProjectClaudeMd(dir, 5000)
    expect(out).toContain('…(gekürzt)')
    expect(out.length).toBeLessThan(5200)
  })

  it('leere/whitespace-CLAUDE.md → leer (kein sinnloser Header)', () => {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '   \n  \t ')
    expect(readProjectClaudeMd(dir)).toBe('')
  })
})
