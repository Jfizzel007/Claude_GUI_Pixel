// Vault-Helfer (Schritt 4.1): Dateiliste + sicheres Lesen. KEIN Electron-Import —
// nur fs/path und Typen aus shared/agent — vitest-testbar ohne App-Kontext.
import * as fs from 'fs'
import * as path from 'path'
import type { VaultFile, VaultReadResult } from '../shared/agent'

/**
 * Löst einen relativen Pfad vom Renderer innerhalb der Vault-Wurzel auf.
 * Path-Traversal-Schutz: das Ergebnis muss innerhalb von `root` liegen UND auf `.md` enden.
 * Gibt den absoluten Pfad zurück — oder `null` bei Verletzung.
 */
export function resolveVaultPath(root: string, relPath: string): string | null {
  // Absoluter Pfad wäre ein direkter Ausbruchsversuch.
  if (path.isAbsolute(relPath)) return null

  const resolvedRoot = path.resolve(root)
  const resolved = path.resolve(root, relPath)

  // Sicherstellen, dass der Pfad innerhalb der Wurzel liegt.
  const inside = resolved === resolvedRoot || resolved.startsWith(resolvedRoot + path.sep)
  if (!inside) return null

  // Nur .md-Dateien erlauben.
  if (!resolved.endsWith('.md')) return null

  return resolved
}

/**
 * Listet alle .md-Dateien rekursiv. Versteckte Ordner (Name beginnt mit `.`) werden
 * übersprungen. Pfade als POSIX-Relativpfade (Backslash → `/`). Sortiert (dir, name).
 * Fehler/fehlende Wurzel → leere Liste.
 */
export function listMarkdownFiles(root: string): VaultFile[] {
  const result: VaultFile[] = []

  function walk(dir: string): void {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      // Versteckte Ordner überspringen (.git, .obsidian usw.)
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) {
          walk(path.join(dir, entry.name))
        }
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const abs = path.join(dir, entry.name)
        // Relativer Pfad ab root, immer POSIX-Trennzeichen.
        const rel = path.relative(root, abs).split(path.sep).join('/')
        const dirPart = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
        const namePart = entry.name.slice(0, -3) // ohne .md
        result.push({ path: rel, name: namePart, dir: dirPart })
      }
    }
  }

  try {
    if (!fs.existsSync(root)) return []
    walk(root)
  } catch {
    return []
  }

  result.sort((a, b) => {
    if (a.dir !== b.dir) return a.dir.localeCompare(b.dir)
    return a.name.localeCompare(b.name)
  })

  return result
}

/**
 * Liest eine Vault-Datei sicher (via `resolveVaultPath`).
 * Bei ungültigem Pfad oder Lesefehler: status='error'.
 */
export function readVaultFile(root: string, relPath: string): VaultReadResult {
  const abs = resolveVaultPath(root, relPath)
  if (abs === null) {
    return { status: 'error', message: 'Ungültiger Pfad.' }
  }
  try {
    const content = fs.readFileSync(abs, 'utf8')
    return { status: 'ok', content }
  } catch {
    return { status: 'error', message: 'Datei nicht lesbar.' }
  }
}
