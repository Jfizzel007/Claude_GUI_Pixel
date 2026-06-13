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
