// Quellen-neutraler, normalisierter Eventstrom — Seed des zentralen Event-Mappers
// (vault/concepts/agent-event-mapping.md). Wächst mit (Tool-Events folgen in 1.2 etc.).
// PURE Typen/Konstanten, KEIN Node-/Electron-Import — von main, preload und renderer nutzbar.

export type AgentStatus = 'thinking' | 'idle'

/** Normalisiertes Event aus dem Hauptprozess an alle UI-Verbraucher. */
export type AgentEvent =
  | { kind: 'status'; status: AgentStatus }
  | { kind: 'text'; text: string }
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

export interface ExposedApi {
  agent: AgentApi
}

/** IPC-Kanalnamen zentral — main und preload teilen sie, kein Vertippen. */
export const IPC = {
  agentSend: 'agent:send',
  agentStop: 'agent:stop',
  agentEvent: 'agent:event'
} as const
