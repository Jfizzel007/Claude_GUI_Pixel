// Quellen-neutraler, normalisierter Eventstrom — Seed des zentralen Event-Mappers
// (vault/concepts/agent-event-mapping.md). Wächst mit (Tool-Events folgen in 1.2 etc.).
// PURE Typen/Konstanten, KEIN Node-/Electron-Import — von main, preload und renderer nutzbar.

export type AgentStatus = 'thinking' | 'idle'

/**
 * Tool-Aufruf des Agenten (Read/Write/Edit/Bash/Web/…). `input` bleibt roh
 * (`Record<string, unknown>`) — die UI extrahiert sich die Kurzfassung (Dateiname,
 * Befehl …) selbst und kann das volle Objekt im Detail ausklappen. `id` korreliert
 * den späteren `tool_result` (Verzahnung im Verlauf, siehe agent-event-mapping.md).
 */
export interface ToolUse {
  id: string
  name: string
  input: Record<string, unknown>
}

/** Normalisiertes Event aus dem Hauptprozess an alle UI-Verbraucher. */
export type AgentEvent =
  | { kind: 'status'; status: AgentStatus }
  | { kind: 'text'; text: string }
  | { kind: 'tool_use'; tool: ToolUse }
  // `content` ist bereits zu lesbarem Text reduziert (quellen-neutral, UI bleibt simpel).
  | { kind: 'tool_result'; toolUseId: string; content: string; isError: boolean }
  | { kind: 'done' }
  | { kind: 'error'; message: string }
  | { kind: 'aborted' }

/** Endergebnis eines agent:send-Aufrufs (Rückgabe der invoke-Promise). */
export type SendStatus = 'done' | 'error' | 'aborted' | 'busy'

export interface SendResult {
  status: SendStatus
  error?: string
}

/** Schmale, getypte Oberfläche, die der Preload via contextBridge bereitstellt. */
export interface AgentApi {
  send: (prompt: string) => Promise<SendResult>
  stop: () => Promise<boolean>
  onEvent: (callback: (event: AgentEvent) => void) => () => void
}

/** Ergebnis eines Ordner-Wahl-Dialogs. */
export type ChooseFolderResult =
  | { status: 'changed'; cwd: string } // neuer Ordner gesetzt
  | { status: 'canceled'; cwd: string } // Dialog abgebrochen -> cwd unverändert
  | { status: 'busy'; cwd: string } // laufende Query -> Wechsel verweigert

export interface FolderApi {
  get: () => Promise<string>
  choose: () => Promise<ChooseFolderResult>
}

export interface ExposedApi {
  agent: AgentApi
  folder: FolderApi
}

/** IPC-Kanalnamen zentral — main und preload teilen sie, kein Vertippen. */
export const IPC = {
  agentSend: 'agent:send',
  agentStop: 'agent:stop',
  agentEvent: 'agent:event',
  folderGet: 'folder:get',
  folderChoose: 'folder:choose'
} as const
