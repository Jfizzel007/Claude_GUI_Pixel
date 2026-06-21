// Zustandsmaschine Charakter (5.2): bildet den AgentEvent-Strom auf die 7 Animations-Zustände ab.
// REINE Funktion (ohne React/Timer) -> ohne SDK/UI testbar. Konzept: vault/concepts/agent-event-mapping.md.
// Die Konzept-Tabelle nennt zusätzlich `hi`/`talk`; beide fließen hier in `think` ein (wir nutzen die
// in 5.1 implementierten 7 Zustände). `aborted` -> `idle` (User-Stop ist kein Fehler).

import { BUILTIN_TOOLS } from '../../../shared/agent'
import type { AgentEvent } from '../../../shared/agent'
import type { CharacterState } from './types'

// Tool-Klassen aus dem zentralen Katalog ableiten (eine Quelle der Wahrheit mit dem Permission-Code).
const READ_TOOLS = new Set(BUILTIN_TOOLS.filter((t) => t.readOnly).map((t) => t.id))
// `Bash` ist readOnly:false, schreibt aber keine Datei → NICHT als write zählen, sondern auf 'tool' fallen
// (s. toolState-Doc: „alles andere (Bash/MCP/…) -> tool"). Sonst zeigt der Charakter die Schreib-Animation.
const WRITE_TOOLS = new Set(
  BUILTIN_TOOLS.filter((t) => !t.readOnly && t.id !== 'Bash').map((t) => t.id)
)

/** Tool-Name -> Zustand: Lese-Tools -> read, Schreib-Tools -> write, alles andere (Bash/MCP/…) -> tool. */
function toolState(name: string): CharacterState {
  if (WRITE_TOOLS.has(name)) return 'write'
  if (READ_TOOLS.has(name)) return 'read'
  return 'tool'
}

/**
 * Nächster Charakter-Zustand für ein Event. `current` wird gebraucht, weil ein erfolgreiches
 * `tool_result` den laufenden Zustand beibehält (kein sichtbarer Sprung). `done`/`error` liefern
 * die Momentan-Zustände `success`/`failure` (der Hook blendet sie nach kurzer Zeit auf `idle` zurück).
 * Unbekannter/abweichender Event-Typ -> `idle` (Robustheitsregel: nie hängen).
 */
export function reduceCharacterState(current: CharacterState, event: AgentEvent): CharacterState {
  switch (event.kind) {
    case 'status':
      return event.status === 'thinking' ? 'think' : 'idle'
    case 'text':
      // Claude streamt seine Chat-Antwort -> sie SCHREIBT auf den Block (write). `think` bleibt der
      // reinen Denkphase (status:'thinking', bevor Text fließt) vorbehalten.
      return 'write'
    case 'tool_use':
      return toolState(event.tool.name)
    case 'tool_result':
      return event.isError ? 'failure' : current
    case 'done':
      return 'success'
    case 'error':
      return 'failure'
    case 'aborted':
      return 'idle'
    default:
      return 'idle'
  }
}

/** Ms, die `success`/`failure` sichtbar bleiben, bevor der Charakter auf `idle` zurückkehrt. */
export const REVERT_MS = 1400

/** Endzustand-Events, die einen sichtbaren `success`/`failure`-Flash auslösen (dann Revert -> idle). */
export function isFlashEnd(event: AgentEvent): boolean {
  return event.kind === 'done' || event.kind === 'error'
}

/**
 * `runQuery` sendet nach `done`/`error` im finally IMMER ein `status:'idle'`. Dieses nachgelagerte
 * Idle darf den laufenden Flash-Revert (success/failure für REVERT_MS) NICHT abbrechen — sonst wäre
 * die Erfolgs-/Fehler-Animation live unsichtbar. Solange ein Revert läuft, hat der Flash Vorrang.
 */
export function revertTakesPriority(event: AgentEvent, revertActive: boolean): boolean {
  return revertActive && event.kind === 'status' && event.status === 'idle'
}

/**
 * Sprecher-Filter für den Zwei-Agenten-Cross-Check (Stufe 2): ohne `filter` passt jedes Event (Single-Figur,
 * wie bisher); mit Filter ('a'|'b'|'synth') nur Events dieses Sprechers. Single-Agent-Chat-Events tragen kein
 * `speaker` → passen bei gesetztem Filter nicht (die gefilterten Figuren reagieren nur auf Cross-Check-Events).
 */
export function matchesSpeaker(event: AgentEvent, filter?: 'a' | 'b' | 'synth'): boolean {
  if (!filter) return true
  return 'speaker' in event && event.speaker === filter
}
