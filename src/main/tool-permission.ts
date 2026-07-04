// Permission-Klassifikation der in-process-MCP-Tools für den Chat/Cross-Check-Pfad. Rein/testbar (kein
// Electron) — die Entscheidung ist sicherheitsrelevant, darum als pure Funktion mit eigenem Test.
//
// Doktrin (aus der Cross-Check-Debatte): READ-ONLY-Tools (codemap/measure) dürfen ohne Nachfrage laufen.
// SCHREIBEND/EXTERN — `gehirn:merke_global` (schreibt ins projektübergreifende Selbst-Gehirn, in jedem
// Projekt sichtbar, ohne Re-Verifikation abgerufen) und `pixellab` (kostet Geld, irreversibel) — bekommen
// denselben Renderer-Prompt wie Write/Edit. Das bringt den Code in Deckung mit „Mensch kuratiert das
// Gedächtnis / keine heimlichen Kosten". Deaktivierte (Werkzeuge-Ansicht) werden gesperrt — in-process-MCP
// läuft NICHT durch buildToolOptions, darum hier explizit.
import { PIXELLAB_TOOL_IDS } from './pixellab-tools'
import { GEHIRN_GATED_IDS, GEHIRN_READONLY_IDS } from './gehirn-tools'
import { CODEMAP_TOOL_IDS } from './codemap-tools'
import { MEASURE_TOOL_IDS } from './measure-tools'

/** allow = ohne Nachfrage · deny = gesperrt · prompt = Renderer fragt (wie Write/Edit). */
export type ToolDecision = 'allow' | 'deny' | 'prompt'

const READ_ONLY_IN_PROC = [...CODEMAP_TOOL_IDS, ...MEASURE_TOOL_IDS, ...GEHIRN_READONLY_IDS]
const GATED_IN_PROC = [...PIXELLAB_TOOL_IDS, ...GEHIRN_GATED_IDS]

/**
 * Entscheidet, wie ein in-process-MCP-Tool behandelt wird. Built-ins / unbekannte Namen → `'prompt'`
 * (sie laufen über den normalen Renderer-Prompt-Pfad; deaktivierte Built-ins erreichen canUseTool ohnehin
 * nicht, weil buildToolOptions sie vorher entfernt). `disabled` = ist die ID in der Werkzeuge-Ansicht aus?
 */
export function classifyInProcessTool(toolName: string, disabled: boolean): ToolDecision {
  const isReadOnly = READ_ONLY_IN_PROC.includes(toolName)
  const isGated = GATED_IN_PROC.includes(toolName)
  if (!isReadOnly && !isGated) return 'prompt' // kein in-process-Tool → normaler Pfad
  if (disabled) return 'deny' // abgeschaltetes Werkzeug: kein Prompt, hart sperren
  return isReadOnly ? 'allow' : 'prompt' // read-only auto; schreibend/extern → Renderer fragt
}

// ── Bash-Session-Allowlist (Daily-Driver-Ergonomie) ────────────────────────────────────────────────
// Analyse-Läufe feuern viele gleichartige Befehle (`python analyse_x.py`, `python analyse_y.py` …) —
// jeder einzeln bestätigen nervt. Der Nutzer kann im Permission-Prompt „<exe> immer erlauben" wählen:
// ab dann laufen Befehle mit DIESEM ersten Token ohne Nachfrage — aber NUR einfache Befehle. Alles mit
// Verkettung/Umleitung/Subshell (`&&`, `;`, `|`, `>`, `<`, Backtick, `$`, Klammern, Zeilenumbruch —
// Union der bash- UND PowerShell-Metazeichen) fällt auf den Prompt zurück: `python x.py && del *`
// wird also NICHT still erlaubt. Rein/testbar; Speicher lebt in ipc.ts (in-memory, bis App-Neustart).

/** Metazeichen, die einen Befehl verketten/umleiten/auswerten können (bash ∪ PowerShell). */
const SHELL_META = /[;&|<>`$()\r\n]/

/** Erster Token eines Befehls (auch `"C:\Pfad mit Leerzeichen\python.exe"`), lowercased. Kein String/leer → ''. */
export function bashSessionKey(command: unknown): string {
  if (typeof command !== 'string') return ''
  const m = command.match(/^\s*(?:"([^"]+)"|'([^']+)'|(\S+))/)
  if (!m) return ''
  return (m[1] ?? m[2] ?? m[3] ?? '').toLowerCase()
}

/** Einfacher Befehl ohne Verkettungs-/Umleitungs-/Auswertungs-Metazeichen? Nur solche sind auto-erlaubbar. */
export function isPlainCommand(command: string): boolean {
  return !SHELL_META.test(command)
}

/**
 * Deckt die Session-Allowlist diesen Bash-Aufruf ab? TRUE nur wenn: String + einfacher Befehl (keine
 * Metazeichen) + erster Token in `allowed`. Alles andere → false (der normale Prompt bleibt).
 */
export function sessionAllowCovers(command: unknown, allowed: ReadonlySet<string>): boolean {
  if (typeof command !== 'string' || !isPlainCommand(command)) return false
  const key = bashSessionKey(command)
  return key !== '' && allowed.has(key)
}
