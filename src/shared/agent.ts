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

/** Permission-Modus der Session — steuert, ob/wie vor Tool-Ausführungen gefragt wird. */
export type PermissionMode = 'default' | 'acceptEdits' | 'plan' | 'bypassPermissions'

export type PermissionDecision = 'allow' | 'deny'

/** Anfrage des Hauptprozesses an die UI: darf dieses (mutierende) Tool laufen? `id` korreliert die Antwort. */
export interface PermissionRequest {
  id: string
  toolName: string
  input: Record<string, unknown>
  title?: string
}

export interface PermissionApi {
  get: () => Promise<PermissionMode>
  set: (mode: PermissionMode) => Promise<void>
  onRequest: (callback: (request: PermissionRequest) => void) => () => void
  respond: (id: string, decision: PermissionDecision) => void
}

/** Schmale Terminal-Oberfläche: ein eingebettetes Shell-Panel (node-pty + xterm.js, Schritt 1.5). */
export interface TerminalApi {
  start: (cols: number, rows: number) => Promise<void>
  onData: (callback: (data: string) => void) => () => void
  input: (data: string) => void
  resize: (cols: number, rows: number) => void
  kill: () => Promise<void>
}

export interface ExposedApi {
  agent: AgentApi
  folder: FolderApi
  permission: PermissionApi
  terminal: TerminalApi
}

/** IPC-Kanalnamen zentral — main und preload teilen sie, kein Vertippen. */
export const IPC = {
  agentSend: 'agent:send',
  agentStop: 'agent:stop',
  agentEvent: 'agent:event',
  folderGet: 'folder:get',
  folderChoose: 'folder:choose',
  permissionGet: 'permission:get',
  permissionSet: 'permission:set',
  permissionRequest: 'permission:request',
  permissionRespond: 'permission:respond',
  terminalStart: 'terminal:start',
  terminalData: 'terminal:data',
  terminalInput: 'terminal:input',
  terminalResize: 'terminal:resize',
  terminalKill: 'terminal:kill'
} as const
