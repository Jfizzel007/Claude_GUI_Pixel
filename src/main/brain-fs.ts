// 7.25b/2: FS-Reader des Gehirn-Kontexts — **electron-frei** und **kandidaten-parametrisiert**, damit GUI
// (ipc.ts) UND Headless-CLI (selfsteer-cli.ts) DENSELBEN Kontext bauen („eine Wahrheit"). brain.ts bleibt pure
// (kein FS); hier leben die Datei-Zugriffe. `roots` = Basis-Kandidaten, in denen `app-brain/` + `vault/` liegen
// können (GUI: [getAppPath(), __dirname/../.., process.cwd()] für dev↔paketiert; CLI: [appRepoRoot]).
import * as fs from 'fs'
import { join } from 'path'
import type { BrainLayer } from './brain'
import { composeBrainContext, resolveProjectBrain } from './brain'
import { detectProjectProfile, formatProfileForContext, type ProjectProfile } from './project-profile'

/**
 * Sicherheits-Kompensation (Live-Befund 2026-07-06): Läuft der Chat mit `settingSources: []` (damit fremde
 * `permissions.allow`-Regeln canUseTool nicht mehr umgehen), lädt die Engine die CLAUDE.md NICHT mehr
 * automatisch. Diese Funktion holt sie stattdessen selbst (nur `<cwd>/CLAUDE.md`, gekappt) → Projekt-Kontext
 * bleibt, ohne die Permission-Regeln mitzuladen. best-effort: fehlt/unlesbar → ''.
 */
export function readProjectClaudeMd(cwd: string, cap = 12000): string {
  try {
    const raw = fs.readFileSync(join(cwd, 'CLAUDE.md'), 'utf8').trim()
    if (!raw) return ''
    const body = raw.length > cap ? `${raw.slice(0, cap)}\n…(gekürzt)` : raw
    return `# CLAUDE.md des Projekts (Konventionen/Anweisungen des aktuellen Ordners)\n\n${body}`
  } catch {
    return ''
  }
}

/** FP.1: heuristisches Projekt-Profil des `cwd` (Top-Level-Listing + package.json-Inhalt; Rest per Präsenz).
 * best-effort: FS-Fehler → leeres Profil. Wird vom Gehirn-Kontext (FP.1) UND vom Decider (FP.2) genutzt. */
export function readProjectProfile(cwd: string): ProjectProfile {
  let files: string[] = []
  try {
    files = fs.readdirSync(cwd)
  } catch {
    return { languages: [], frameworks: [], manifest: '', gateHints: [] }
  }
  const manifests: Record<string, string> = {}
  if (files.includes('package.json')) {
    try {
      manifests['package.json'] = fs.readFileSync(join(cwd, 'package.json'), 'utf8')
    } catch {
      /* best-effort */
    }
  }
  return detectProjectProfile({ files, manifests })
}

/** FP.1: das Profil als kurzer Markdown-Block für den Gehirn-Kontext ('' bei kein Treffer). */
function readProfileBlock(cwd: string): string {
  return formatProfileForContext(readProjectProfile(cwd))
}

/** Erster lesbarer Kandidat `<root>/<...rel>` → Inhalt, sonst '' (best-effort, fehlerrobust). */
function readFirst(roots: string[], rel: string[]): string {
  for (const r of roots) {
    try {
      return fs.readFileSync(join(r, ...rel), 'utf8')
    } catch {
      // nächster Kandidat
    }
  }
  return ''
}

/** Erster existierender Kandidat-Ordner `<root>/<...rel>` → absoluter Pfad, sonst null. */
function firstDir(roots: string[], rel: string[]): string | null {
  for (const r of roots) {
    const c = join(r, ...rel)
    try {
      if (fs.existsSync(c)) return c
    } catch {
      // nächster Kandidat
    }
  }
  return null
}

/** G4: zentraler Selbst-Kern (app-brain/core.md). '' wenn nicht gefunden. */
export function readAppBrainCore(roots: string[]): string {
  return readFirst(roots, ['app-brain', 'core.md'])
}

/** 7.7: Projekt-Gehirn-Index (vault/index.md) der GUI — Inhalt + Wurzel (für gezieltes Read). */
export function readVaultIndex(roots: string[]): { content: string; root: string } {
  for (const r of roots) {
    const root = join(r, 'vault')
    try {
      return { content: fs.readFileSync(join(root, 'index.md'), 'utf8'), root }
    } catch {
      // nächster Kandidat
    }
  }
  return { content: '', root: '' }
}

/** 7.20: globaler (projektübergreifender) Index = app-brain/lessons/index.md — Inhalt + Wurzel. */
export function readGlobalBrainIndex(roots: string[]): { content: string; root: string } {
  for (const r of roots) {
    const root = join(r, 'app-brain', 'lessons')
    try {
      return { content: fs.readFileSync(join(root, 'index.md'), 'utf8'), root }
    } catch {
      // nächster Kandidat
    }
  }
  return { content: '', root: '' }
}

/** 7.22: Schreibziel für globale Lessons (`merke_global`) = app-brain/lessons; null wenn keiner existiert. */
export function appBrainLessonsDir(roots: string[]): string | null {
  return firstDir(roots, ['app-brain', 'lessons'])
}

/** 7.8: Wurzel des EIGENEN App-Vault (<root>/vault), unabhängig von index.md; '' wenn keiner. */
export function appVaultRoot(roots: string[]): string {
  return firstDir(roots, ['vault']) ?? ''
}

/** G5: Wurzel des EIGENEN App-Repos (muss package.json + .git haben); null wenn keiner. */
export function appRepoRoot(roots: string[]): string | null {
  for (const c of roots) {
    try {
      if (fs.existsSync(join(c, 'package.json')) && fs.existsSync(join(c, '.git'))) return c
    } catch {
      // nächster Kandidat
    }
  }
  return null
}

/**
 * 7.19: Projekt-Index des GEWÄHLTEN Ordners (cwd) — cwd-eigenes Gehirn zuerst, sonst (nur ohne Ordnerwahl,
 * cwd===home) das GUI-eigene als Heimatbasis, sonst keiner. Inhalt + Wurzel + PLAN-Pointer.
 */
export function readProjectBrain(
  cwd: string,
  home: string,
  roots: string[]
): { content: string; root: string; planPath: string } {
  const exists = (p: string): boolean => {
    try {
      fs.accessSync(p)
      return true
    } catch {
      return false
    }
  }
  const choice = resolveProjectBrain(cwd, home, exists)
  if (choice.vaultDir) {
    try {
      const content = fs.readFileSync(join(choice.vaultDir, 'index.md'), 'utf8')
      return { content, root: choice.vaultDir, planPath: choice.planPath }
    } catch {
      // index.md verschwand zwischen Prüfung und Lesen → wie ohne Vault behandeln.
    }
  }
  if (choice.useGuiFallback) {
    const gui = readVaultIndex(roots) // GUI-eigenes Gehirn als Heimatbasis (kein Ordner gewählt)
    return { content: gui.content, root: gui.root, planPath: '' }
  }
  return { content: '', root: '', planPath: '' }
}

/**
 * 7.7/7.19/7.20/7.21: Gehirn-Kontext = Selbst-Kern (immer) + Schichten „Index zuerst": GLOBAL (immer) +
 * PROJEKT (cwd-eigenes Gehirn). `cwd` parametrisiert → der Self-Steering-Reviewer kann den Kontext des
 * WORKTREES bekommen (Diff gegen vergangene Fehler).
 */
export function readBrainContext(
  cwd: string,
  home: string,
  roots: string[],
  query?: string,
  audience: 'chat' | 'autonomous' = 'chat'
): string {
  const layers: BrainLayer[] = []
  const global = readGlobalBrainIndex(roots)
  if (global.content.trim()) {
    layers.push({ title: 'Globales Gehirn (projektübergreifend)', index: global.content, root: global.root })
  }
  const pb = readProjectBrain(cwd, home, roots)
  if (pb.content.trim()) {
    layers.push({ title: 'Projekt-Gehirn', index: pb.content, root: pb.root, planPath: pb.planPath })
  }
  // `query` (Chat-Prompt / Cross-Check-Topic) → relevanz-bewusste Index-Kappung; ohne → recency (autonome Pfade).
  const base = composeBrainContext(readAppBrainCore(roots), layers, query, audience)
  // FP.1: Projekt-Profil VOR den Kontext hängen (eine Wahrheit für GUI + Headless-CLI). Leeres Profil → unverändert.
  const profile = readProfileBlock(cwd)
  if (!profile) return base
  return base ? `${profile}\n\n---\n\n${base}` : profile
}
