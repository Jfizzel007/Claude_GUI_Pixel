// FP.6: In-process-MCP „codemap" für den Chat-Agenten — READ-ONLY Codebase-Verständnis auf GROSSEN Repos:
//   find_symbol  → wo ist ein Symbol definiert/benutzt? (via `git grep`, respektiert .gitignore → schnell)
//   file_imports → Abhängigkeits-Skizze EINER Datei (Import-Zeilen)
// Deterministisch (kein Embedding-RAG, Simplicity First). SICHERHEIT: Symbol-Name streng validiert
// (kein Regex-/Shell-Injection; execFile ohne shell), file_imports path-traversal-geschützt (nur innerhalb
// root). Pure Logik in codemap.ts. SDK ESM-only → dynamischer import().
// PERF/STOP: `git grep` läuft ASYNCHRON (execFile, nicht spawnSync) → der Electron-Main-Thread friert nicht
// ein, während es auf einem großen Repo sucht; das durchgereichte AbortSignal (der Chat-Query) killt das
// git-Kind beim STOP. `maxBuffer` bleibt erhalten (execFile kappt, sonst Großrepo-OOM).
import { execFile } from 'child_process'
import { promisify } from 'util'
import * as fs from 'fs'
import * as path from 'path'
import { parseGitGrep, buildSymbolReport, extractImportLines } from './codemap'

const execFileAsync = promisify(execFile)

/** Tool-IDs (Auto-Erlauben/Schalter analog gehirn/pixellab). */
export const CODEMAP_TOOL_IDS = ['mcp__codemap__find_symbol', 'mcp__codemap__file_imports']

/** Anzeige-Katalog für die Werkzeuge-Ansicht (3.1) — echt schaltbar (canUseTool prüft disabledTools). */
export const CODEMAP_TOOL_CATALOG: { id: string; label: string; description: string }[] = [
  {
    id: 'mcp__codemap__find_symbol',
    label: 'Codemap: Symbol finden',
    description: 'Wo ist ein Symbol (Funktion/Klasse/…) definiert + überall benutzt? Projektweit via git grep.'
  },
  {
    id: 'mcp__codemap__file_imports',
    label: 'Codemap: Datei-Importe',
    description: 'Abhängigkeits-Skizze einer Datei (Import-/require-/include-Zeilen).'
  }
]

/** Nur einfache Bezeichner zulassen → sicher in `git grep -E` interpolierbar (kein Regex-/Shell-Meta). */
const VALID_SYMBOL = /^[A-Za-z_][A-Za-z0-9_]*$/

type ToolText = { content: Array<{ type: 'text'; text: string }> }
const txt = (s: string): ToolText => ({ content: [{ type: 'text', text: s }] })

/**
 * `git grep -nIE '\b<name>\b'` im Repo-Root (Wort-Grenzen, Zeilennummern, Binär-Dateien überspringen).
 * Async (execFile) → blockiert den Main-Thread nicht; `signal` killt das git-Kind bei Abbruch (STOP).
 */
async function gitGrepWord(root: string, name: string, signal?: AbortSignal): Promise<{ out: string; err: string }> {
  try {
    const { stdout } = await execFileAsync('git', ['-C', root, 'grep', '-nIE', `\\b${name}\\b`], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      signal
    })
    return { out: stdout ?? '', err: '' } // Exit 0 = Treffer
  } catch (e: unknown) {
    // git grep: Exit 1 = „nichts gefunden" (kein Fehler, stdout leer), >1 = echter Fehler.
    // Abbruch (signal) → ABORT_ERR; als Fehler melden (das Ergebnis wird ohnehin verworfen).
    const err = e as { code?: number; stdout?: string; stderr?: string; name?: string }
    if (err.code === 1) return { out: err.stdout ?? '', err: '' }
    if (err.name === 'AbortError') return { out: '', err: 'Abgebrochen.' }
    return { out: err.stdout ?? '', err: err.stderr || 'git grep fehlgeschlagen' }
  }
}

/**
 * Baut den in-process-MCP „codemap". `root` = Repo-Wurzel des aktiven Projekts (per Closure fixiert) →
 * das Modell wählt weder Befehl noch Ort. Async wegen ESM-only SDK/zod. Electron-frei → wiederverwendbar.
 */
export async function createCodemapMcp(opts: { root: string; signal?: AbortSignal }): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  const { z } = await import('zod')
  const root = opts.root
  const signal = opts.signal // Chat-Query-Abbruch → killt das git grep-Kind
  return createSdkMcpServer({
    name: 'codemap',
    version: '1.0.0',
    tools: [
      tool(
        'find_symbol',
        'Findet projektweit, WO ein Symbol (Funktion/Klasse/Typ/Konstante) definiert UND wo es benutzt wird ' +
          '(via git grep, respektiert .gitignore). Für Multi-Datei-Verständnis/Refactoring auf großen Repos — ' +
          'spart viele einzelne Grep/Read-Runden. `name` = einfacher Bezeichner (Buchstaben/Ziffern/_).',
        { name: z.string() },
        async (a): Promise<ToolText> => {
          const name = (a.name ?? '').trim()
          if (!VALID_SYMBOL.test(name)) {
            return txt('Ungültiger Symbol-Name — nur einfache Bezeichner ([A-Za-z_][A-Za-z0-9_]*). ' +
              'Für freie Muster das eingebaute Grep-Werkzeug nutzen.')
          }
          const { out, err } = await gitGrepWord(root, name, signal)
          if (err) return txt(`Codemap-Fehler: ${err}`)
          return txt(buildSymbolReport(name, parseGitGrep(out)))
        }
      ),
      tool(
        'file_imports',
        'Listet die Import-/Abhängigkeits-Zeilen EINER Datei (import/from…import/require/#include/using/use) — ' +
          'eine schnelle „wovon hängt diese Datei ab?"-Skizze. `relPath` = Pfad relativ zur Projekt-Wurzel.',
        { relPath: z.string() },
        async (a): Promise<ToolText> => {
          const rel = (a.relPath ?? '').trim()
          if (rel === '') return txt('Kein Pfad angegeben.')
          const abs = path.resolve(root, rel)
          const rootResolved = path.resolve(root)
          // Path-Traversal-Schutz: nur innerhalb der Projekt-Wurzel lesen.
          if (abs !== rootResolved && !abs.startsWith(rootResolved + path.sep)) {
            return txt('Pfad liegt außerhalb des Projekts — abgelehnt.')
          }
          let text = ''
          try {
            text = fs.readFileSync(abs, 'utf8')
          } catch {
            return txt(`Datei nicht lesbar: ${rel}`)
          }
          const imports = extractImportLines(text)
          return txt(
            imports.length === 0
              ? `Keine Import-Zeilen erkannt in ${rel}.`
              : `Importe/Abhängigkeiten von ${rel} (${imports.length}):\n` + imports.map((l) => `  ${l}`).join('\n')
          )
        }
      )
    ]
  })
}
