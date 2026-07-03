// Verifikations-Schiedsrichter (Cross-Check): in-process-MCP „measure" — READ-ONLY Mess-Primitiven, damit
// Diskutanten/Faktencheck ihre Behauptungen QUANTIFIZIEREN können, ohne Bash (die Agenten sind shell-frei,
// READ_ONLY_DISABLED). Genau die Lücke aus dem Live-Befund: „daily/ ist leer" / „~60 % über Limit" waren
// unquantifizierte/ungegencheckte Tool-Ergebnisse. file_stats + list_dir schließen sie — read-only, nie
// schreibend, path-traversal-geschützt (nur innerhalb root). Pure Helfer (resolveWithinRoot/format*) testbar;
// fs-Zugriffe dünn in den Tool-Handlern. SDK ESM-only → dynamischer import().
import * as fs from 'fs'
import * as path from 'path'
import { runProbe } from './selfsteer'
import { formatProbeToolResult } from './steer-tools'

/** Tool-IDs (Auto-Erlauben/Schalter analog codemap/gehirn). */
export const MEASURE_TOOL_IDS = ['mcp__measure__file_stats', 'mcp__measure__list_dir', 'mcp__measure__run_probe']

/** Anzeige-Katalog für die Werkzeuge-Ansicht (3.1) — echt schaltbar. */
export const MEASURE_TOOL_CATALOG: { id: string; label: string; description: string }[] = [
  {
    id: 'mcp__measure__file_stats',
    label: 'Messen: Datei-Kennzahlen',
    description: 'Größe einer Datei in Bytes / Zeichen / Zeilen (+ existiert ja/nein) — für quantitative Belege.'
  },
  {
    id: 'mcp__measure__list_dir',
    label: 'Messen: Verzeichnis zählen',
    description: 'Zählt die Einträge eines Verzeichnisses (+ Namensliste, gekappt) — z. B. „wie viele Dateien?".'
  },
  {
    id: 'mcp__measure__run_probe',
    label: 'Messen: Analyse-Befehl (Probe)',
    description:
      'Führt den im Self-Steering-Tab gesetzten READ-ONLY Probe-Befehl im Projektordner aus (fixiert, keine ' +
      'Argumente) — damit Chat/Cross-Check-Debatten echte Messungen fahren können statt zu schätzen. ' +
      'Läuft OHNE Nachfrage im echten Projektordner: nur wirklich lesende Befehle als Probe eintragen.'
  }
]

/** Pfad relativ zur Projekt-Wurzel sicher auflösen — nur INNERHALB root, sonst null (Path-Traversal-Schutz). */
export function resolveWithinRoot(root: string, rel: string): string | null {
  const abs = path.resolve(root, rel)
  const rootResolved = path.resolve(root)
  if (abs === rootResolved || abs.startsWith(rootResolved + path.sep)) return abs
  return null
}

export interface FileStats {
  exists: boolean
  bytes: number
  chars: number
  lines: number
}

/** Reiner Report aus Datei-Kennzahlen (testbar ohne fs). */
export function formatFileStats(rel: string, s: FileStats): string {
  if (!s.exists) return `${rel}: existiert NICHT (keine Datei).`
  return `${rel}: existiert · ${s.bytes} Bytes · ${s.chars} Zeichen · ${s.lines} Zeilen.`
}

/** Reiner Report aus Verzeichnis-Inhalt (Namen gekappt). */
export function formatDirListing(rel: string, entries: string[], cap = 50): string {
  const total = entries.length
  if (total === 0) return `${rel}: 0 Einträge (leer).`
  const shown = entries.slice(0, cap)
  const more = total > cap ? ` … (+${total - cap} weitere)` : ''
  return `${rel}: ${total} Einträge — ${shown.join(', ')}${more}`
}

type ToolText = { content: Array<{ type: 'text'; text: string }> }
const txt = (s: string): ToolText => ({ content: [{ type: 'text', text: s }] })

/**
 * Baut den in-process-MCP „measure". `root` = Repo-Wurzel des aktiven Projekts (per Closure fixiert) → das
 * Modell wählt weder Ort noch Befehl, nur den (innerhalb root liegenden) relativen Pfad. Async (ESM-only SDK/zod).
 * `probeCommand` (optional) = der vom MENSCHEN im Self-Steering-Tab gesetzte read-only Analyse-Befehl des
 * Projekts — `run_probe` führt GENAU diesen im Live-Repo aus (Closure-fixiert, keine Modell-Argumente; dieselbe
 * Sicherheits-Doktrin wie Builder-run_probe: Befehl menschlich getippt, kein Agent-Pfad). Kein Befehl → Hinweis.
 */
export async function createMeasureMcp(opts: { root: string; probeCommand?: string | null }): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  const { z } = await import('zod')
  const root = opts.root
  return createSdkMcpServer({
    name: 'measure',
    version: '1.0.0',
    tools: [
      tool(
        'run_probe',
        'Führt den vom Nutzer konfigurierten READ-ONLY Analyse-/Probe-Befehl dieses Projekts im Projektordner ' +
          'aus und gibt die Ausgabe zurück (KEINE Argumente — Befehl und Ort sind fixiert). Nutze ihn für echte ' +
          'MESSUNGEN (Statistiken, Datenprüfungen), statt Zahlen zu schätzen. Nicht konfiguriert → Hinweis.',
        {},
        async (): Promise<ToolText> => {
          let output = ''
          const res = await runProbe(root, (t) => (output += t), opts.probeCommand ?? null)
          return txt(formatProbeToolResult({ ok: res.ok, ran: res.ran, output }))
        }
      ),
      tool(
        'file_stats',
        'Misst eine Datei: Bytes, Zeichen, Zeilen (+ existiert ja/nein). Für QUANTITATIVE Belege statt Schätzung ' +
          '(z. B. „ist der Index über dem Limit?"). `relPath` = Pfad relativ zur Projekt-Wurzel (read-only).',
        { relPath: z.string() },
        async (a): Promise<ToolText> => {
          const rel = (a.relPath ?? '').trim()
          if (rel === '') return txt('Kein Pfad angegeben.')
          const abs = resolveWithinRoot(root, rel)
          if (!abs) return txt('Pfad liegt außerhalb des Projekts — abgelehnt.')
          let stats: FileStats
          try {
            const st = fs.statSync(abs)
            if (!st.isFile()) return txt(`${rel}: ist keine Datei (evtl. ein Verzeichnis → list_dir nutzen).`)
            const content = fs.readFileSync(abs, 'utf8')
            stats = {
              exists: true,
              bytes: Buffer.byteLength(content, 'utf8'),
              chars: content.length,
              lines: content === '' ? 0 : content.split('\n').length
            }
          } catch {
            stats = { exists: false, bytes: 0, chars: 0, lines: 0 }
          }
          return txt(formatFileStats(rel, stats))
        }
      ),
      tool(
        'list_dir',
        'Zählt + listet die Einträge eines Verzeichnisses (read-only). Für „wie viele Dateien liegen in X?" — ' +
          'gegen unquantifizierte/leere Glob-Ergebnisse. `relPath` = Verzeichnis relativ zur Projekt-Wurzel.',
        { relPath: z.string() },
        async (a): Promise<ToolText> => {
          const rel = (a.relPath ?? '').trim()
          if (rel === '') return txt('Kein Pfad angegeben.')
          const abs = resolveWithinRoot(root, rel)
          if (!abs) return txt('Pfad liegt außerhalb des Projekts — abgelehnt.')
          let entries: string[]
          try {
            const st = fs.statSync(abs)
            if (!st.isDirectory()) return txt(`${rel}: ist kein Verzeichnis (evtl. eine Datei → file_stats nutzen).`)
            entries = fs.readdirSync(abs).sort()
          } catch {
            return txt(`${rel}: nicht lesbar / existiert nicht.`)
          }
          return txt(formatDirListing(rel, entries))
        }
      )
    ]
  })
}
