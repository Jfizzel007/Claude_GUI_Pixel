// Vault-Link-Utilities (Schritt 4.1): reine, testbare Funktionen (kein React/DOM/Node).
import type { VaultFile } from '../../shared/agent'

/**
 * Teilt den Rohinhalt eines `[[...]]`-Wikilinks am ersten `|` auf.
 * Beispiel: "ziel|alias" → { target: "ziel", alias: "alias" }
 * Ohne `|`: target und alias identisch.
 */
export function splitWikilink(raw: string): { target: string; alias: string } {
  const pipe = raw.indexOf('|')
  if (pipe === -1) {
    const trimmed = raw.trim()
    return { target: trimmed, alias: trimmed }
  }
  return {
    target: raw.slice(0, pipe).trim(),
    alias: raw.slice(pipe + 1).trim()
  }
}

/**
 * Löst einen Wikilink-Ziel-String zu einem relativen POSIX-Pfad in `files` auf.
 * Auflösungsreihenfolge (erste Übereinstimmung gewinnt, case-insensitiv):
 *   1. Relativ zum Ordner der aktuellen Datei (`fromPath`)
 *   2. Ab Vault-Wurzel (rawTarget + ".md")
 *   3. Basename-Match (Dateiname ohne Pfad)
 * Gibt `null` zurück, wenn kein Treffer.
 */
export function resolveWikilink(
  files: VaultFile[],
  fromPath: string,
  rawTarget: string
): string | null {
  // .md-Endung optional abstreifen, damit "foo.md" und "foo" gleich behandelt werden.
  const target = rawTarget.endsWith('.md') ? rawTarget.slice(0, -3) : rawTarget

  // Ordner der aktuell geöffneten Datei (POSIX).
  const fromDir = fromPath.includes('/') ? fromPath.slice(0, fromPath.lastIndexOf('/')) : ''

  // 1. Relativ zum aktuellen Ordner + ".md".
  const relCandidate = normalizePosix(fromDir ? `${fromDir}/${target}.md` : `${target}.md`)
  const relMatch = files.find((f) => f.path.toLowerCase() === relCandidate.toLowerCase())
  if (relMatch) return relMatch.path

  // 2. Ab Vault-Wurzel.
  const rootCandidate = normalizePosix(`${target}.md`)
  const rootMatch = files.find((f) => f.path.toLowerCase() === rootCandidate.toLowerCase())
  if (rootMatch) return rootMatch.path

  // 3. Basename-Match (nur der letzte Pfadsegment, ohne Ordner).
  const basename = target.includes('/') ? target.slice(target.lastIndexOf('/') + 1) : target
  const nameMatch = files.find((f) => f.name.toLowerCase() === basename.toLowerCase())
  if (nameMatch) return nameMatch.path

  return null
}

/**
 * Ersetzt alle `[[ziel|alias]]`/`[[ziel]]` im Markdown-Text durch standard-Markdown-Links
 * `[alias](wikilink:<encodeURIComponent(target)>)`.
 * Das Schema `wikilink:` wird dann vom Click-Handler in GehirnView abgefangen.
 */
export function preprocessWikilinks(md: string): string {
  return md.replace(/\[\[([^\]]+?)\]\]/g, (_match, inner: string) => {
    const { target, alias } = splitWikilink(inner)
    return `[${alias}](wikilink:${encodeURIComponent(target)})`
  })
}

/** Normalisiert einen POSIX-Pfad: löst `..` und `./` auf (einfache Implementierung). */
function normalizePosix(posixPath: string): string {
  const parts = posixPath.split('/')
  const result: string[] = []
  for (const part of parts) {
    if (part === '..') {
      result.pop()
    } else if (part !== '.') {
      result.push(part)
    }
  }
  return result.join('/')
}
