import type { AgentEvent } from '../shared/agent'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Reine, quellen-neutrale Abbildung EINER SDK-Stream-Nachricht auf Content-AgentEvents.
 * Bewusst `unknown` als Eingabe + defensives Narrowing:
 *  - entkoppelt vom (riesigen) SDK-Typgraph,
 *  - ohne SDK/Netz unit-testbar,
 *  - Robustheitsregel: unbekannte/abweichende Form -> [] (niemals Crash).
 * Lifecycle (done/error/aborted/status) erzeugt runQuery, nicht diese Funktion.
 */
export function mapSdkMessage(message: unknown): AgentEvent[] {
  if (!isObject(message) || typeof message['type'] !== 'string') return []

  if (message['type'] === 'stream_event') {
    const event = message['event']
    if (isObject(event) && event['type'] === 'content_block_delta') {
      const delta = event['delta']
      if (isObject(delta) && delta['type'] === 'text_delta') {
        const text = delta['text']
        if (typeof text === 'string') return [{ kind: 'text', text }]
      }
    }
  }
  return []
}

export interface RunQueryOptions {
  onEvent: (event: AgentEvent) => void
  abortController: AbortController
  cwd: string
}

/**
 * Führt eine Claude-Query aus und streamt normalisierte Events an onEvent.
 * Das SDK ist ESM-only -> dynamischer import() aus dem CJS-Hauptprozess (kein require).
 * Auth: Max-Abo (ANTHROPIC_API_KEY wird beim App-Start entfernt). 1.1 = reines Q&A (tools: []).
 */
export async function runQuery(prompt: string, options: RunQueryOptions): Promise<void> {
  const { onEvent, abortController, cwd } = options
  const { query } = await import('@anthropic-ai/claude-agent-sdk')

  onEvent({ kind: 'status', status: 'thinking' })
  try {
    const response = query({
      prompt,
      options: {
        cwd,
        abortController,
        includePartialMessages: true,
        // 1.1: keine Tools -> keine Permission-Flows (kein Hängen ohne UI). Tool-Blöcke: Schritt 1.2.
        tools: []
      }
    })
    for await (const message of response) {
      for (const event of mapSdkMessage(message)) onEvent(event)
    }
    onEvent({ kind: 'done' })
  } catch (error) {
    if (abortController.signal.aborted) {
      onEvent({ kind: 'aborted' })
    } else {
      onEvent({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    onEvent({ kind: 'status', status: 'idle' })
  }
}
