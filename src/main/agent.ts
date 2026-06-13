import type { AgentEvent } from '../shared/agent'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * tool_result.content ist entweder ein String oder ein Block-Array
 * (`[{type:'text',text}, {type:'image',…}, …]`) -> zu lesbarem Text reduzieren.
 * Nicht-Text-Blöcke werden als `[typ]`-Marker angedeutet (kein Roh-Dump in die UI).
 */
function resultContentToText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (!isObject(block) || typeof block['type'] !== 'string') return ''
        if (block['type'] === 'text' && typeof block['text'] === 'string') return block['text']
        return `[${block['type']}]`
      })
      .filter((part) => part !== '')
      .join('\n')
  }
  return ''
}

/**
 * Reine, quellen-neutrale Abbildung EINER SDK-Stream-Nachricht auf AgentEvents.
 * Bewusst `unknown` als Eingabe + defensives Narrowing:
 *  - entkoppelt vom (riesigen) SDK-Typgraph,
 *  - ohne SDK/Netz unit-testbar,
 *  - Robustheitsregel: unbekannte/abweichende Form -> [] (niemals Crash).
 * Lifecycle (done/error/aborted/status) erzeugt runQuery, nicht diese Funktion.
 */
export function mapSdkMessage(message: unknown): AgentEvent[] {
  if (!isObject(message) || typeof message['type'] !== 'string') return []
  const type = message['type']

  // 1) Text-Deltas streamen feingranular. Tool-Use-Deltas hier BEWUSST nicht mappen — sie kämen
  //    sonst doppelt zum vollständigen assistant-Block (der `input` dort liegt fertig geparst vor).
  if (type === 'stream_event') {
    const event = message['event']
    if (isObject(event) && event['type'] === 'content_block_delta') {
      const delta = event['delta']
      if (isObject(delta) && delta['type'] === 'text_delta' && typeof delta['text'] === 'string') {
        return [{ kind: 'text', text: delta['text'] }]
      }
    }
    return []
  }

  // 2) Vollständige Assistant-Message -> Tool-Aufrufe. Text-Blöcke hier ignorieren (schon via Deltas).
  if (type === 'assistant') {
    const inner = message['message']
    if (!isObject(inner) || !Array.isArray(inner['content'])) return []
    const events: AgentEvent[] = []
    for (const block of inner['content']) {
      if (
        isObject(block) &&
        block['type'] === 'tool_use' &&
        typeof block['id'] === 'string' &&
        typeof block['name'] === 'string'
      ) {
        const input = isObject(block['input']) ? block['input'] : {}
        events.push({ kind: 'tool_use', tool: { id: block['id'], name: block['name'], input } })
      }
    }
    return events
  }

  // 3) User-Message -> Tool-Ergebnisse (Korrelation per tool_use_id schließt den pending-Block).
  if (type === 'user') {
    const inner = message['message']
    if (!isObject(inner) || !Array.isArray(inner['content'])) return []
    const events: AgentEvent[] = []
    for (const block of inner['content']) {
      if (isObject(block) && block['type'] === 'tool_result' && typeof block['tool_use_id'] === 'string') {
        events.push({
          kind: 'tool_result',
          toolUseId: block['tool_use_id'],
          content: resultContentToText(block['content']),
          isError: block['is_error'] === true
        })
      }
    }
    return events
  }

  // 4) Verweigertes Tool (Permission-Regel / dontAsk) -> schließt den pending-Block als Fehler,
  //    statt ihn hängen zu lassen (Robustheitsregel agent-event-mapping.md).
  if (
    type === 'system' &&
    message['subtype'] === 'permission_denied' &&
    typeof message['tool_use_id'] === 'string'
  ) {
    const reason = typeof message['message'] === 'string' ? message['message'] : 'Tool verweigert.'
    return [{ kind: 'tool_result', toolUseId: message['tool_use_id'], content: reason, isError: true }]
  }

  return []
}

export interface RunQueryOptions {
  onEvent: (event: AgentEvent) => void
  abortController: AbortController
  cwd: string
}

// 1.2: NUR lesende Tools. So entstehen echte Tool-Blöcke (Read/Glob/Grep/Web) fürs Gate, ohne
// dass je eine Permission-Frage offen bleibt — der umschaltbare Schalter (default/acceptEdits/
// plan/bypass + Warnung) ist Schritt 1.4 und ersetzt diese feste Liste dann.
const READ_ONLY_TOOLS = ['Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch']

/**
 * Führt eine Claude-Query aus und streamt normalisierte Events an onEvent.
 * Das SDK ist ESM-only -> dynamischer import() aus dem CJS-Hauptprozess (kein require).
 * Auth: Max-Abo (ANTHROPIC_API_KEY wird beim App-Start entfernt).
 *
 * Nicht-Hängen-Garantie (ohne Permission-UI, die erst 1.4 bringt):
 *  - `tools` = `allowedTools` = nur lesende Tools -> jedes sichtbare Tool ist vorab genehmigt,
 *    läuft also ohne Prompt.
 *  - `permissionMode: 'dontAsk'` -> sollte doch etwas nicht vorab genehmigt sein, wird es SOFORT
 *    verweigert (kein interaktiver Prompt, auf den niemand antworten könnte). Strukturell
 *    unmöglich, dass eine Tool-Anfrage hängen bleibt.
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
        tools: READ_ONLY_TOOLS,
        allowedTools: READ_ONLY_TOOLS,
        permissionMode: 'dontAsk'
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
