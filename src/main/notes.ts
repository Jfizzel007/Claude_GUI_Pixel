// Persistenz für TODOs und Notizen (Schritt 3.3). KEIN Electron-Import — nur fs/path
// und Typen aus shared/agent. Pfade als Parameter -> vitest-testbar ohne App-Kontext.
import * as fs from 'fs'
import * as path from 'path'
import type { TodoItem } from '../shared/agent'

/** Parst eine Markdown-Datei und gibt die enthaltenen Checklist-Einträge zurück.
 *  Andere Zeilen (Header, Leerzeilen, Freitext) werden ignoriert. */
export function parseTodos(md: string): TodoItem[] {
  const result: TodoItem[] = []
  for (const raw of md.split('\n')) {
    const line = raw.trimEnd()
    const trimmed = line.trimStart()
    if (trimmed.startsWith('- [ ] ')) {
      result.push({ text: trimmed.slice(6).trim(), done: false })
    } else if (trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
      result.push({ text: trimmed.slice(6).trim(), done: true })
    }
    // Alle anderen Zeilen (Header, Leerzeilen, Freitext) ignorieren.
  }
  return result
}

/** Serialisiert TODO-Items als Markdown-Datei mit Kopfzeile. */
export function serializeTodos(items: TodoItem[]): string {
  const lines = ['# TODOs', '']
  for (const item of items) {
    lines.push(item.done ? `- [x] ${item.text}` : `- [ ] ${item.text}`)
  }
  return lines.join('\n') + '\n'
}

/** Liest TODO-Items aus einer Markdown-Datei (bei Fehler/fehlender Datei: leere Liste). */
export function readTodos(filePath: string): TodoItem[] {
  try {
    const content = fs.readFileSync(filePath, 'utf8')
    return parseTodos(content)
  } catch {
    return []
  }
}

/** Schreibt TODO-Items als Markdown-Datei; erstellt den Ordner falls nötig. */
export function writeTodos(filePath: string, items: TodoItem[]): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, serializeTodos(items), 'utf8')
}

/** Liest den Notizen-Text (bei Fehler/fehlender Datei: leerer String). */
export function readNote(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return ''
  }
}

/** Schreibt den Notizen-Text; erstellt den Ordner falls nötig. */
export function writeNote(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content, 'utf8')
}
