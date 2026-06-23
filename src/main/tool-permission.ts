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
import { GEHIRN_TOOL_IDS } from './gehirn-tools'
import { CODEMAP_TOOL_IDS } from './codemap-tools'
import { MEASURE_TOOL_IDS } from './measure-tools'

/** allow = ohne Nachfrage · deny = gesperrt · prompt = Renderer fragt (wie Write/Edit). */
export type ToolDecision = 'allow' | 'deny' | 'prompt'

const READ_ONLY_IN_PROC = [...CODEMAP_TOOL_IDS, ...MEASURE_TOOL_IDS]
const GATED_IN_PROC = [...PIXELLAB_TOOL_IDS, ...GEHIRN_TOOL_IDS]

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
