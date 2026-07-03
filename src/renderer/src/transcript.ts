import type { ToolUse } from '../../shared/agent'
import { CROSSCHECK_SPEAKERS } from '../../shared/crosscheck'

// Reines Verlaufsmodell + Reducer — vom React-Rendering getrennt, damit die heikle Verzahnung
// (Text ↔ Tool-Reihenfolge, Schließen offener Bubbles, Endzustände) ohne GUI unit-testbar ist.
// Alle Funktionen sind rein: prev -> next; neue ids kommen als Parameter (React liefert sie).

/** Lebenszyklus-Zustand einer Assistenten-Nachricht (Streaming → Endzustand). */
export type MessageState = 'streaming' | 'done' | 'error' | 'aborted'

/** Textnachricht im Verlauf (Nutzer oder Assistent). */
export interface MessageItem {
  type: 'message'
  id: string
  role: 'user' | 'assistant'
  text: string
  state?: MessageState
  // Zwei-Agenten-Cross-Check: welcher Diskutant ('a'=Vorschlag, 'b'=Gegenprüfung, 'check'=Faktencheck,
  // 'synth'=Synthese). Single-Agent-Chat lässt es weg (undefined).
  speaker?: 'a' | 'b' | 'check' | 'synth'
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

/**
 * Text an die letzte offene Assistant-Bubble anhängen — aber nur, wenn der Sprecher gleich bleibt.
 * Beim Sprecher-Wechsel (Zwei-Agenten-Cross-Check A→B→Synthese) wird die offene Bubble geschlossen und eine
 * neue begonnen, damit die Beiträge nicht ineinanderlaufen. Ohne Sprecher (Single-Agent) verhält es sich wie bisher.
 */
export function appendText(
  items: TranscriptItem[],
  text: string,
  newId: string,
  speaker?: 'a' | 'b' | 'check' | 'synth'
): TranscriptItem[] {
  const last = items[items.length - 1]
  if (last && isOpenAssistant(last) && (last as MessageItem).speaker === speaker) {
    const next = items.slice()
    next[next.length - 1] = { ...(last as MessageItem), text: (last as MessageItem).text + text }
    return next
  }
  // Sprecher-Wechsel oder keine offene Bubble → offene Assistant-Bubble schließen, neue beginnen.
  const closed = items.map((item) =>
    isOpenAssistant(item) ? { ...(item as MessageItem), state: 'done' as const } : item
  )
  return [...closed, { type: 'message', id: newId, role: 'assistant', text, state: 'streaming', speaker }]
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
 * 7.30c: absolute PixelLab-PNG-Pfade aus einem fertigen PixelLab-Tool-Ergebnis ziehen (für Vorschau + Export).
 * Nur `done` + Tool-Name enthält „pixellab" (kein False-Positive auf andere `.png`-Erwähnungen). Dedupliziert. Rein.
 */
const SPRITE_PNG_RE = /[A-Za-z]:[\\/][^\n"]*?pixellab-out[\\/][^\n"]*?\.png/g
/** Extrahiert deduplizierte Sprite-PNG-Pfade aus einem abgeschlossenen pixellab-Tool-Item. */
export function parseSpritePaths(item: ToolItem): string[] {
  if (item.state !== 'done' || !item.name.toLowerCase().includes('pixellab')) return []
  return [...new Set(item.result.match(SPRITE_PNG_RE) ?? [])]
}

/**
 * Auto-Scroll-Guard: Soll der Verlauf bei NEUEM Inhalt automatisch ans Ende scrollen? TRUE, wenn der Nutzer
 * (nahezu) am Boden ist. WICHTIG (Timing): im `onScroll` VOR dem Anhängen messen — nicht im Effekt DANACH,
 * sonst ist der gemessene Abstand ≈ die angehängte Höhe und ein Mehrzeilen-Burst kippt den Guard fälschlich
 * auf „hochgescrollt". Nicht scrollbar (Inhalt < Viewport, Abstand ≤ 0) → immer folgen. Rein/testbar.
 */
export function shouldStickToBottom(
  m: { scrollTop: number; scrollHeight: number; clientHeight: number },
  threshold = 40
): boolean {
  return m.scrollHeight - m.scrollTop - m.clientHeight <= threshold
}

/** 7.27a: deterministische Kennzahlen einer Session (für die lokale Fakten-Erdung des Recaps). */
export interface RecapStats {
  userTurns: number // Nutzer-Anfragen (Nachrichten mit Text)
  assistantTurns: number // Claude-Antworten (Nachrichten mit Text)
  toolCalls: number // Tool-Aufrufe gesamt
  toolErrors: number // davon mit Fehler-Ergebnis
  toolCounts: Record<string, number> // Häufigkeit je Tool-Name
}

/** 7.27a: zählt die Session rein aus dem Verlauf (keine Interpretation). Rein/testbar. */
export function recapStats(items: TranscriptItem[]): RecapStats {
  const s: RecapStats = { userTurns: 0, assistantTurns: 0, toolCalls: 0, toolErrors: 0, toolCounts: {} }
  for (const it of items) {
    if (it.type === 'message') {
      if (it.text.trim() === '') continue
      if (it.role === 'user') s.userTurns++
      else s.assistantTurns++
    } else {
      s.toolCalls++
      if (it.state === 'error') s.toolErrors++
      s.toolCounts[it.name] = (s.toolCounts[it.name] ?? 0) + 1
    }
  }
  return s
}

/** 7.27a: leere/triviale Session (Probe: „nichts passiert" → kein LLM-Aufruf, kein Halluzinieren). */
export function isTrivialSession(items: TranscriptItem[]): boolean {
  const s = recapStats(items)
  return s.userTurns === 0 && s.assistantTurns === 0 && s.toolCalls === 0
}

/**
 * 7.27a: deterministische Fakten-Zeile (immer korrekt, erdet den LLM-Recap). Trivial → „Nichts passiert.".
 * Beispiel: „3 Anfragen · 7 Tool-Aufrufe (Read×3, Edit×2, Bash×2) · 1 Fehler". Rein/testbar.
 */
export function formatRecapFacts(items: TranscriptItem[]): string {
  const s = recapStats(items)
  if (isTrivialSession(items)) return 'Nichts passiert.'
  const parts = [`${s.userTurns} Anfrage${s.userTurns === 1 ? '' : 'n'}`]
  if (s.toolCalls > 0) {
    const names = Object.entries(s.toolCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([n, c]) => `${n}×${c}`)
      .join(', ')
    parts.push(`${s.toolCalls} Tool-Aufruf${s.toolCalls === 1 ? '' : 'e'} (${names})`)
  }
  if (s.toolErrors > 0) parts.push(`${s.toolErrors} Fehler`)
  return parts.join(' · ')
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

/**
 * Debatten-Export: die ZULETZT geführte Cross-Check-Debatte als lesbarer Markdown-Bericht (zum Kopieren/
 * Ablegen — z. B. Recherche-Ergebnis sichern). Läuft rückwärts über den Verlauf und sammelt die sprecher-
 * getaggten Assistant-Beiträge; Tool-Aufrufe INNERHALB der Debatte werden übersprungen (nur gezählt),
 * die User-Nachricht davor wird das „Thema". Kein Cross-Check-Block am Ende → '' (Knopf bleibt weg). Rein.
 */
export function buildCrossCheckReportMd(items: TranscriptItem[]): string {
  const block: { speaker: NonNullable<MessageItem['speaker']>; text: string }[] = []
  let toolCalls = 0
  let topic = ''
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.type === 'message' && it.role === 'assistant' && it.speaker) {
      const text = it.text.trim()
      if (text) block.unshift({ speaker: it.speaker, text })
      continue
    }
    if (it.type === 'tool') {
      // Tool-Aufrufe der Diskutanten gehören zur Debatte — überspringen, aber nur solange wir noch
      // VOR sprecher-getaggten Beiträgen stehen könnten (Zählung nur, wenn schon Block-Beiträge da sind).
      if (block.length > 0) {
        toolCalls++
        continue
      }
      break // Tool-Block NACH der Debatte (normaler Chat) → kein Cross-Check-Ende
    }
    if (it.type === 'message' && it.role === 'user') {
      topic = it.text.trim()
      break // die Frage vor der Debatte = Thema; Block ist komplett
    }
    break // normale Assistant-Nachricht (ohne Sprecher) beendet den Block
  }
  if (block.length === 0) return ''
  const seen: Record<string, number> = {}
  const sections = block.map((b) => {
    seen[b.speaker] = (seen[b.speaker] ?? 0) + 1
    const label = CROSSCHECK_SPEAKERS[b.speaker]?.label ?? 'Diskutant'
    const round = seen[b.speaker] > 1 ? ` · Beitrag ${seen[b.speaker]}` : ''
    return `## ${label}${round}\n\n${b.text}`
  })
  const head = ['# Cross-Check-Debatte', topic ? `**Thema:** ${topic}` : '']
    .filter((s) => s !== '')
    .join('\n\n')
  const foot = toolCalls > 0 ? `\n\n---\n*${toolCalls} Tool-Aufruf${toolCalls === 1 ? '' : 'e'} während der Debatte.*` : ''
  return `${head}\n\n${sections.join('\n\n')}${foot}\n`
}

/**
 * Cross-Check-Übergabe: Eine abgeschlossene Cross-Check-Debatte steht NUR im sichtbaren Verlauf (`items`),
 * nicht in der fortsetzbaren SDK-Session (sichtbarer Verlauf ≠ Modell-Gedächtnis). Diese Funktion baut aus
 * dem ZULETZT angehängten, zusammenhängenden Block sprecher-getaggter Assistant-Bubbles (a/b/check/synth)
 * einen Kontext-Text, den der nächste Einzel-Agent-Aufruf vorangestellt bekommt — so kann er den Schluss
 * der Debatte „lesen" und umsetzen. Leerer Block → '' (kein Kontext). Rein/testbar.
 */
export function buildCrossCheckHandoff(items: TranscriptItem[]): string {
  const block: { speaker: MessageItem['speaker']; text: string }[] = []
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.type === 'message' && it.role === 'assistant' && it.speaker) {
      const text = it.text.trim()
      if (text) block.unshift({ speaker: it.speaker, text })
    } else {
      break // erster Nicht-Cross-Check-Eintrag (User-Prompt o. Ä.) beendet den zusammenhängenden Block
    }
  }
  if (block.length === 0) return ''
  const body = block
    .map((b) => `[${(b.speaker && CROSSCHECK_SPEAKERS[b.speaker]?.label) || 'Diskutant'}]\n${b.text}`)
    .join('\n\n')
  return (
    'KONTEXT — vorheriger Cross-Check: Zwei KIs haben die folgende Idee diskutiert und einen Schluss gezogen. ' +
    'Nutze dieses Ergebnis als Grundlage für deine Antwort/Umsetzung.\n\n' +
    body +
    '\n\n— Ende des Cross-Check-Kontexts —'
  )
}
