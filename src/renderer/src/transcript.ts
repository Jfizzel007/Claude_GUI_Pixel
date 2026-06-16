import type { ToolUse } from '../../shared/agent'

// Reines Verlaufsmodell + Reducer — vom React-Rendering getrennt, damit die heikle Verzahnung
// (Text ↔ Tool-Reihenfolge, Schließen offener Bubbles, Endzustände) ohne GUI unit-testbar ist.
// Alle Funktionen sind rein: prev -> next; neue ids kommen als Parameter (React liefert sie).

export type MessageState = 'streaming' | 'done' | 'error' | 'aborted'

export interface MessageItem {
  type: 'message'
  id: string
  role: 'user' | 'assistant'
  text: string
  state?: MessageState
}

/** Ein Tool-Aufruf im Verlauf. `id` = tool_use.id des SDK (korreliert das Ergebnis). */
export interface ToolItem {
  type: 'tool'
  id: string
  name: string
  input: Record<string, unknown>
  result: string
  state: 'pending' | 'done' | 'error'
}

// Der Verlauf ist EINE geordnete Folge aus Text-Nachrichten und Tool-Blöcken — so bleibt die
// Reihenfolge (Text → Tool → Ergebnis → Text) sichtbar, wie der eine Eventstrom sie liefert.
export type TranscriptItem = MessageItem | ToolItem

function isOpenAssistant(item: TranscriptItem): boolean {
  return item.type === 'message' && item.role === 'assistant' && item.state === 'streaming'
}

function isEmptyAssistant(item: TranscriptItem): boolean {
  return item.type === 'message' && item.role === 'assistant' && item.text === ''
}

/** Text an die letzte offene Assistant-Bubble anhängen, sonst eine neue beginnen. */
export function appendText(items: TranscriptItem[], text: string, newId: string): TranscriptItem[] {
  const last = items[items.length - 1]
  if (last && isOpenAssistant(last)) {
    const next = items.slice()
    next[next.length - 1] = { ...(last as MessageItem), text: (last as MessageItem).text + text }
    return next
  }
  return [...items, { type: 'message', id: newId, role: 'assistant', text, state: 'streaming' }]
}

/**
 * Tool-Aufruf anhängen. Vorher offene Assistant-Bubbles schließen (das Modell ist zum Tool
 * gewechselt) und leere Bubbles wegwerfen — danach startet neuer Text eine frische Bubble.
 */
export function startTool(items: TranscriptItem[], tool: ToolUse): TranscriptItem[] {
  const closed = items
    .map((item) => (isOpenAssistant(item) ? { ...(item as MessageItem), state: 'done' as const } : item))
    .filter((item) => !isEmptyAssistant(item))
  return [...closed, { type: 'tool', id: tool.id, name: tool.name, input: tool.input, result: '', state: 'pending' }]
}

/** Tool-Ergebnis dem passenden pending-Block zuordnen. Unbekannte id → unverändert (kein Crash). */
export function finishTool(
  items: TranscriptItem[],
  toolUseId: string,
  content: string,
  isError: boolean
): TranscriptItem[] {
  return items.map((item) =>
    item.type === 'tool' && item.id === toolUseId
      ? { ...item, result: content, state: isError ? 'error' : 'done' }
      : item
  )
}

/**
 * Lauf beenden: offene Bubbles und pending-Tools in einen Endzustand bringen (nie „hängend").
 * Bei error/aborted die Notiz an die offene Bubble hängen (oder als neue anlegen, wenn keine offen
 * ist — z. B. mitten im Tool-Lauf). Leere Platzhalter-Bubbles am Ende werden entfernt.
 */
export function finalize(
  items: TranscriptItem[],
  terminal: 'done' | 'error' | 'aborted',
  note?: string,
  noteId?: string
): TranscriptItem[] {
  let noteAttached = false
  const mapped: TranscriptItem[] = items.map((item) => {
    if (isOpenAssistant(item)) {
      const message = item as MessageItem
      if (note) {
        noteAttached = true
        return { ...message, state: terminal, text: message.text ? `${message.text}\n${note}` : note }
      }
      return { ...message, state: terminal }
    }
    if (item.type === 'tool' && item.state === 'pending') {
      return {
        ...item,
        state: terminal === 'done' ? ('done' as const) : ('error' as const),
        result: item.result || (note ?? '')
      }
    }
    return item
  })

  const cleaned = mapped.filter((item) => !isEmptyAssistant(item))

  if (note && !noteAttached) {
    cleaned.push({ type: 'message', id: noteId ?? 'note', role: 'assistant', text: note, state: terminal })
  }
  return cleaned
}

/**
 * 7.22c: Verlauf → Klartext für die Lesson-Extraktion. Nachrichten als „User:/Claude:", Tool-Aufrufe
 * kompakt als `[Tool name]`. Leere Nachrichten werden übersprungen. Rein/testbar.
 */
export function transcriptToText(items: TranscriptItem[]): string {
  return items
    .map((it) => {
      if (it.type === 'message') {
        const t = it.text.trim()
        return t ? `${it.role === 'user' ? 'User' : 'Claude'}: ${t}` : ''
      }
      return `[Tool ${it.name}]`
    })
    .filter((line) => line !== '')
    .join('\n\n')
}
