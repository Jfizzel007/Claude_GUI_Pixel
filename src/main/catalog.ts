// Katalog-Logik für Agents und Skills (Schritt 3.2).
// KEIN electron-Import — nur node built-ins (fs, path) + Typen aus shared/agent.
// Damit ist diese Datei in vitest ohne Electron ladbar.

import * as fs from 'fs'
import * as path from 'path'
import type { CatalogEntry, CatalogKind, CatalogScope } from '../shared/agent'

/**
 * Liest den YAML-Frontmatter-Block einer Markdown-Datei und extrahiert `name` und `description`.
 * Rein funktional, ohne externe Abhängigkeit — direkt in vitest testbar.
 *
 * Regeln:
 * - Startet der Text nicht mit `---` (erste Zeile) → leeres Objekt zurück.
 * - Block zwischen erstem `---` und dem nächsten `---` zeilenweise lesen.
 * - Je Zeile am ersten `:` trennen; key links (getrimmt), value rechts (getrimmt).
 * - Umschließende einfache oder doppelte Anführungszeichen am value entfernen.
 * - Nur `name` und `description` zurückgeben; erstes Vorkommen gewinnt.
 */
export function parseFrontmatter(text: string): { name?: string; description?: string } {
  const lines = text.split(/\r?\n/)
  // Erste Zeile muss exakt `---` sein (getrimmt).
  if (lines[0].trim() !== '---') return {}

  const result: { name?: string; description?: string } = {}

  // Schließendes `---` suchen (ab Zeile 1).
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (line.trim() === '---') break

    // Am ersten `:` aufteilen.
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue

    const key = line.slice(0, colonIdx).trim()
    if (key !== 'name' && key !== 'description') continue

    // Nur die noch nicht gesetzten Felder übernehmen (erstes Vorkommen gewinnt).
    if (result[key] !== undefined) continue

    let value = line.slice(colonIdx + 1).trim()
    // Umschließende Anführungszeichen entfernen (einfach oder doppelt).
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    result[key] = value
  }

  return result
}

// ── Interne Hilfsfunktionen ──────────────────────────────────────────────────

/**
 * Liest alle `*.md`-Dateien (keine Rekursion) aus `dir` und gibt CatalogEntry-Einträge zurück.
 * Fehler pro Datei werden abgefangen, der Rest weiterverarbeitet.
 */
function readAgentsFromDir(dir: string, scope: CatalogScope): CatalogEntry[] {
  let files: string[]
  try {
    files = fs.readdirSync(dir)
  } catch {
    return []
  }

  const entries: CatalogEntry[] = []
  for (const file of files) {
    if (!file.endsWith('.md')) continue
    const filePath = path.join(dir, file)
    try {
      const stat = fs.statSync(filePath)
      if (!stat.isFile()) continue
      const text = fs.readFileSync(filePath, 'utf8')
      const fm = parseFrontmatter(text)
      const name = fm.name ?? file.slice(0, -3) // Dateiname ohne .md als Fallback
      entries.push({
        name,
        description: fm.description ?? '',
        scope,
        kind: 'agent' as CatalogKind,
        source: filePath
      })
    } catch {
      // Einzelnen Lesefehler ignorieren, nächste Datei verarbeiten.
    }
  }

  // Alphabetisch nach Name sortieren (locale, case-insensitive).
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  return entries
}

/**
 * Liest alle Unterordner aus `dir` und sucht je Unterordner nach `SKILL.md`.
 * Unterordner ohne SKILL.md werden übersprungen.
 */
function readSkillsFromDir(dir: string, scope: CatalogScope): CatalogEntry[] {
  let subdirs: string[]
  try {
    subdirs = fs.readdirSync(dir)
  } catch {
    return []
  }

  const entries: CatalogEntry[] = []
  for (const sub of subdirs) {
    const subPath = path.join(dir, sub)
    try {
      const stat = fs.statSync(subPath)
      if (!stat.isDirectory()) continue
      const skillFile = path.join(subPath, 'SKILL.md')
      let text: string
      try {
        text = fs.readFileSync(skillFile, 'utf8')
      } catch {
        // Kein SKILL.md → Unterordner überspringen.
        continue
      }
      const fm = parseFrontmatter(text)
      const name = fm.name ?? sub // Ordnername als Fallback
      entries.push({
        name,
        description: fm.description ?? '',
        scope,
        kind: 'skill' as CatalogKind,
        source: skillFile
      })
    } catch {
      // Einzelnen Fehler ignorieren, weiter.
    }
  }

  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  return entries
}

// ── Öffentliche API ──────────────────────────────────────────────────────────

/**
 * Listet alle Agents aus Benutzer-Ebene (`~/.claude/agents`) und Projekt-Ebene
 * (`<projectDir>/.claude/agents`). Dedupliziert, wenn beide Pfade identisch sind
 * (tritt auf, wenn das cwd gleich dem Home-Verzeichnis ist).
 */
export function listAgents(homeDir: string, projectDir: string): CatalogEntry[] {
  const userAgentsDir = path.join(homeDir, '.claude', 'agents')
  const projectAgentsDir = path.join(projectDir, '.claude', 'agents')

  const userEntries = readAgentsFromDir(userAgentsDir, 'user')

  // Deduplizierung: Projekt-Pfad überspringen, wenn er identisch mit User-Pfad ist.
  const sameDir = path.resolve(projectAgentsDir) === path.resolve(userAgentsDir)
  const projectEntries = sameDir ? [] : readAgentsFromDir(projectAgentsDir, 'project')

  return [...userEntries, ...projectEntries]
}

/**
 * Command-Sichtbarkeit: Namen der EIGENEN Slash-Befehle (`.claude/commands/*.md`, User- + Projekt-Ebene,
 * dedupliziert). Diese sind dem Nutzer wichtiger als die vielen Built-ins → der Composer zeigt sie zuerst;
 * außerdem Fallback, falls die SDK-init-Liste sie nicht führt (getippt expandieren sie trotzdem).
 */
export function listCommandNames(homeDir: string, projectDir: string): string[] {
  const dirs = [path.join(homeDir, '.claude', 'commands')]
  const projDir = path.join(projectDir, '.claude', 'commands')
  if (path.resolve(projDir) !== path.resolve(dirs[0])) dirs.push(projDir)
  const names = new Set<string>()
  for (const dir of dirs) {
    let files: string[]
    try {
      files = fs.readdirSync(dir)
    } catch {
      continue
    }
    for (const f of files) {
      if (f.toLowerCase().endsWith('.md')) names.add(f.slice(0, -3))
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

/**
 * Reine Ordnung für die Composer-Befehlsliste: EIGENE Befehle (custom) zuerst (alphabetisch), dann die
 * restlichen aus der SDK-init-Liste (alphabetisch). Union + Dedupe (case-insensitiv, führender `/` egal)
 * — eigene Befehle erscheinen auch dann, wenn die init-Liste sie nicht führt.
 */
export function orderCommands(fromInit: readonly string[], custom: readonly string[]): string[] {
  const norm = (s: string): string => s.replace(/^\//, '').trim()
  const customNorm = [...new Set(custom.map(norm).filter((s) => s !== ''))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  )
  const customKeys = new Set(customNorm.map((s) => s.toLowerCase()))
  const seen = new Set<string>(customKeys)
  const rest: string[] = []
  for (const raw of fromInit) {
    const s = norm(raw)
    const key = s.toLowerCase()
    if (s === '' || seen.has(key)) continue
    seen.add(key)
    rest.push(s)
  }
  rest.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  return [...customNorm, ...rest]
}

/** System-Prompt (Markdown-Body ohne Frontmatter) + optionales Modell eines Agenten. */
export interface AgentDefinition {
  systemPrompt: string
  model?: string
}

/** Entfernt den `--- … ---`-Frontmatter-Block und gibt den restlichen Body (getrimmt) zurück. */
export function stripFrontmatter(text: string): string {
  const lines = text.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return text.trim()
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') return lines.slice(i + 1).join('\n').trim()
  }
  return text.trim()
}

/** Liest einen beliebigen Frontmatter-Wert (z. B. `model`); undefined, wenn nicht vorhanden. */
export function parseFrontmatterValue(text: string, key: string): string | undefined {
  const lines = text.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return undefined
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') break
    const idx = lines[i].indexOf(':')
    if (idx === -1) continue
    if (lines[i].slice(0, idx).trim() !== key) continue
    let value = lines[i].slice(idx + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    return value || undefined
  }
  return undefined
}

/**
 * Findet einen Agenten per Name (Benutzer- + Projekt-Ebene) und lädt seinen System-Prompt (Body)
 * + Modell aus der Quelldatei. `null`, wenn nicht gefunden oder ohne Body. Für den Dashboard-Flow
 * (3.x): der Body wird als `append` an den `claude_code`-Preset gehängt.
 */
export function loadAgentDefinition(
  homeDir: string,
  projectDir: string,
  name: string
): AgentDefinition | null {
  const entry = listAgents(homeDir, projectDir).find((e) => e.name === name)
  if (!entry) return null
  let text: string
  try {
    text = fs.readFileSync(entry.source, 'utf8')
  } catch {
    return null
  }
  const systemPrompt = stripFrontmatter(text)
  if (!systemPrompt) return null
  return { systemPrompt, model: parseFrontmatterValue(text, 'model') }
}

/**
 * Listet alle Skills aus Benutzer-Ebene (`~/.claude/skills`) und Projekt-Ebene
 * (`<projectDir>/.claude/skills`). Dedupliziert, wenn beide Pfade identisch sind.
 */
export function listSkills(homeDir: string, projectDir: string): CatalogEntry[] {
  const userSkillsDir = path.join(homeDir, '.claude', 'skills')
  const projectSkillsDir = path.join(projectDir, '.claude', 'skills')

  const userEntries = readSkillsFromDir(userSkillsDir, 'user')

  const sameDir = path.resolve(projectSkillsDir) === path.resolve(userSkillsDir)
  const projectEntries = sameDir ? [] : readSkillsFromDir(projectSkillsDir, 'project')

  return [...userEntries, ...projectEntries]
}
