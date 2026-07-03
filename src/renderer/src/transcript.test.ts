import { describe, it, expect } from 'vitest'
import {
  appendText,
  buildCrossCheckHandoff,
  buildCrossCheckReportMd,
  finalize,
  finishTool,
  formatRecapFacts,
  isTrivialSession,
  parseSpritePaths,
  recapStats,
  shouldStickToBottom,
  startTool,
  transcriptToText
} from './transcript'
import type { ToolItem, TranscriptItem } from './transcript'

// Die Reducer sind die heikle Verzahnung des Verlaufs (Text ↔ Tool, Endzustände). Hier ohne GUI
// getestet — zusammen mit agent.test.ts (SDK-Message → Event) deckt das die ganze Kette bis zum
// Rendering ab. Schwerpunkt: das Gate-Szenario UND „nie hängend" bei Abbruch.

const user = (text: string): TranscriptItem => ({ type: 'message', id: 'u', role: 'user', text })
const openAssistant = (text = ''): TranscriptItem => ({ type: 'message', id: 'a', role: 'assistant', text, state: 'streaming' })

describe('shouldStickToBottom (Auto-Scroll-Guard)', () => {
  it('am Boden (Abstand 0) → true', () => {
    expect(shouldStickToBottom({ scrollTop: 960, scrollHeight: 1000, clientHeight: 40 })).toBe(true)
  })
  it('innerhalb der Schwelle (Abstand 30 ≤ 40) → true', () => {
    expect(shouldStickToBottom({ scrollTop: 930, scrollHeight: 1000, clientHeight: 40 })).toBe(true)
  })
  it('knapp über der Schwelle (Abstand 60 > 40) → false', () => {
    expect(shouldStickToBottom({ scrollTop: 900, scrollHeight: 1000, clientHeight: 40 })).toBe(false)
  })
  it('weit hochgescrollt → false (kein Zurückreißen)', () => {
    expect(shouldStickToBottom({ scrollTop: 0, scrollHeight: 1000, clientHeight: 40 })).toBe(false)
  })
  it('nicht scrollbar (Inhalt < Viewport, Abstand negativ) → true (immer folgen)', () => {
    expect(shouldStickToBottom({ scrollTop: 0, scrollHeight: 200, clientHeight: 500 })).toBe(true)
  })
  it('eigene Schwelle wird respektiert', () => {
    expect(shouldStickToBottom({ scrollTop: 0, scrollHeight: 100, clientHeight: 90 }, 20)).toBe(true) // Abstand 10
    expect(shouldStickToBottom({ scrollTop: 0, scrollHeight: 100, clientHeight: 70 }, 20)).toBe(false) // Abstand 30
  })
})

describe('transcriptToText (7.22c)', () => {
  it('formatiert Nachrichten (User/Claude), Tools kompakt; leere Nachrichten raus', () => {
    const items: TranscriptItem[] = [
      { type: 'message', id: 'u', role: 'user', text: 'Frage?' },
      { type: 'tool', id: 't', name: 'Read', input: {}, result: 'x', state: 'done' },
      { type: 'message', id: 'a', role: 'assistant', text: 'Antwort.', state: 'done' },
      { type: 'message', id: 'e', role: 'assistant', text: '   ', state: 'done' }
    ]
    expect(transcriptToText(items)).toBe('User: Frage?\n\n[Tool Read]\n\nClaude: Antwort.')
  })
  it('leerer Verlauf → leerer String', () => {
    expect(transcriptToText([])).toBe('')
  })
})

describe('buildCrossCheckHandoff (Cross-Check → Einzel-Agent-Übergabe)', () => {
  const sp = (speaker: 'a' | 'b' | 'check' | 'synth', text: string): TranscriptItem => ({
    type: 'message',
    id: speaker,
    role: 'assistant',
    text,
    state: 'done',
    speaker
  })

  it('sammelt den TRAILING Cross-Check-Block (sprecher-getaggt) + labelt + rahmt ihn', () => {
    const items: TranscriptItem[] = [
      user('Soll ich X bauen?'),
      sp('a', 'Pro: schnell.'),
      sp('b', 'Contra: Wildwuchs.'),
      sp('synth', 'Bau einen ersten Baustein.')
    ]
    const out = buildCrossCheckHandoff(items)
    expect(out).toContain('KONTEXT — vorheriger Cross-Check')
    expect(out).toContain('[Agent A]\nPro: schnell.')
    expect(out).toContain('[Agent B]\nContra: Wildwuchs.')
    expect(out).toContain('[Synthese]\nBau einen ersten Baustein.')
    expect(out).toContain('— Ende des Cross-Check-Kontexts —')
  })

  it('stoppt am ersten Nicht-Cross-Check-Eintrag (nur die LETZTE Debatte)', () => {
    const items: TranscriptItem[] = [
      sp('synth', 'Alte Debatte — soll NICHT rein.'),
      user('Frage zur neuen Idee'),
      sp('a', 'Neu A'),
      sp('synth', 'Neu Synthese')
    ]
    const out = buildCrossCheckHandoff(items)
    expect(out).toContain('Neu A')
    expect(out).toContain('Neu Synthese')
    expect(out).not.toContain('Alte Debatte')
  })

  it('kein Cross-Check am Ende (normaler Chat) → leer; leerer Verlauf → leer', () => {
    expect(buildCrossCheckHandoff([user('hi'), { type: 'message', id: 'a', role: 'assistant', text: 'Antwort', state: 'done' }])).toBe('')
    expect(buildCrossCheckHandoff([])).toBe('')
  })
})

describe('buildCrossCheckReportMd (Debatten-Export als Markdown-Bericht)', () => {
  const sp = (speaker: 'a' | 'b' | 'check' | 'synth', text: string): TranscriptItem => ({
    type: 'message',
    id: speaker + Math.random().toString(36).slice(2, 6),
    role: 'assistant',
    text,
    state: 'done',
    speaker
  })
  const tool = (): TranscriptItem => ({ type: 'tool', id: 't' + Math.random().toString(36).slice(2, 6), name: 'Read', input: {}, result: 'ok', state: 'done' })

  it('kompletter Bericht: Thema + alle Sprecher-Sektionen in Reihenfolge + Tool-Zählung (Tools INNERHALB der Debatte)', () => {
    const items: TranscriptItem[] = [
      user('Wie verbessern wir die Winrate?'),
      sp('a', 'Vorschlag: Feature X.'),
      tool(),
      sp('b', 'Einwand: Overfitting.'),
      tool(),
      sp('check', 'Behauptung hält.'),
      sp('synth', 'Fazit: X testen.')
    ]
    const out = buildCrossCheckReportMd(items)
    expect(out).toContain('# Cross-Check-Debatte')
    expect(out).toContain('**Thema:** Wie verbessern wir die Winrate?')
    expect(out.indexOf('## Agent A')).toBeLessThan(out.indexOf('## Agent B'))
    expect(out.indexOf('## Agent B')).toBeLessThan(out.indexOf('## Faktencheck'))
    expect(out.indexOf('## Faktencheck')).toBeLessThan(out.indexOf('## Synthese'))
    expect(out).toContain('Fazit: X testen.')
    expect(out).toContain('2 Tool-Aufrufe während der Debatte')
  })

  it('mehrere Runden desselben Sprechers → nummerierte Beiträge (nur ab dem 2.)', () => {
    const items: TranscriptItem[] = [user('Frage'), sp('a', 'A1'), sp('b', 'B1'), sp('a', 'A2'), sp('b', 'B2'), sp('synth', 'S')]
    const out = buildCrossCheckReportMd(items)
    expect(out).toContain('## Agent A\n')
    expect(out).toContain('## Agent A · Beitrag 2')
    expect(out).toContain('## Agent B · Beitrag 2')
    expect(out).not.toContain('## Synthese · Beitrag')
  })

  it('nur die LETZTE Debatte: ältere Debatte vor einer normalen Antwort bleibt draußen', () => {
    const items: TranscriptItem[] = [
      user('alt'),
      sp('synth', 'Alte Debatte'),
      user('Neues Thema'),
      sp('a', 'Neu A'),
      sp('synth', 'Neu S')
    ]
    const out = buildCrossCheckReportMd(items)
    expect(out).toContain('**Thema:** Neues Thema')
    expect(out).toContain('Neu A')
    expect(out).not.toContain('Alte Debatte')
  })

  it('kein Cross-Check am Ende → leer (normale Antwort, Tool-Block am Ende, leerer Verlauf)', () => {
    expect(buildCrossCheckReportMd([user('hi'), { type: 'message', id: 'x', role: 'assistant', text: 'Antwort', state: 'done' }])).toBe('')
    expect(buildCrossCheckReportMd([user('hi'), tool()])).toBe('')
    expect(buildCrossCheckReportMd([])).toBe('')
  })
})

describe('appendText', () => {
  it('hängt an die offene Assistant-Bubble an', () => {
    expect(appendText([openAssistant('Hal')], 'lo', 'x')).toEqual([{ type: 'message', id: 'a', role: 'assistant', text: 'Hallo', state: 'streaming' }])
  })

  it('beginnt eine neue Bubble, wenn die letzte nicht offen ist (z. B. nach User)', () => {
    expect(appendText([user('Frage')], 'Antwort', 'a1')).toEqual([
      user('Frage'),
      { type: 'message', id: 'a1', role: 'assistant', text: 'Antwort', state: 'streaming' }
    ])
  })

  it('Cross-Check: hängt bei gleichem Sprecher an', () => {
    const start = appendText([], 'Vor', 'a1', 'a')
    expect(appendText(start, 'schlag', 'a2', 'a')).toEqual([
      { type: 'message', id: 'a1', role: 'assistant', text: 'Vorschlag', state: 'streaming', speaker: 'a' }
    ])
  })

  it('Cross-Check: schließt die Bubble beim Sprecher-Wechsel und beginnt eine neue', () => {
    const a = appendText([], 'A-Text', 'a1', 'a')
    expect(appendText(a, 'B-Text', 'b1', 'b')).toEqual([
      { type: 'message', id: 'a1', role: 'assistant', text: 'A-Text', state: 'done', speaker: 'a' },
      { type: 'message', id: 'b1', role: 'assistant', text: 'B-Text', state: 'streaming', speaker: 'b' }
    ])
  })
})

describe('startTool', () => {
  it('verwirft die leere Platzhalter-Bubble und hängt den pending-Block an', () => {
    const out = startTool([user('f'), openAssistant('')], { id: 'tu1', name: 'Read', input: { file_path: 'a.txt' } })
    expect(out).toEqual([
      user('f'),
      { type: 'tool', id: 'tu1', name: 'Read', input: { file_path: 'a.txt' }, result: '', state: 'pending' }
    ])
  })

  it('schließt eine gefüllte offene Bubble (streaming → done), bevor das Tool folgt', () => {
    const out = startTool([openAssistant('Ich schaue nach.')], { id: 't', name: 'Glob', input: {} })
    expect(out).toEqual([
      { type: 'message', id: 'a', role: 'assistant', text: 'Ich schaue nach.', state: 'done' },
      { type: 'tool', id: 't', name: 'Glob', input: {}, result: '', state: 'pending' }
    ])
  })
})

describe('finishTool', () => {
  it('ordnet Ergebnis + Status dem passenden Block zu', () => {
    const start: TranscriptItem[] = [{ type: 'tool', id: 'tu1', name: 'Read', input: {}, result: '', state: 'pending' }]
    expect(finishTool(start, 'tu1', 'Inhalt', false)).toEqual([
      { type: 'tool', id: 'tu1', name: 'Read', input: {}, result: 'Inhalt', state: 'done' }
    ])
  })

  it('markiert Fehler-Ergebnisse als error', () => {
    const start: TranscriptItem[] = [{ type: 'tool', id: 'tu1', name: 'Read', input: {}, result: '', state: 'pending' }]
    expect(finishTool(start, 'tu1', 'boom', true)[0]).toMatchObject({ state: 'error', result: 'boom' })
  })

  it('lässt den Verlauf bei unbekannter id unverändert (kein Crash)', () => {
    const start: TranscriptItem[] = [{ type: 'tool', id: 'tu1', name: 'Read', input: {}, result: '', state: 'pending' }]
    expect(finishTool(start, 'unbekannt', 'x', false)).toEqual(start)
  })
})

describe('finalize', () => {
  it('done: offene Bubbles → done, pending-Tools → done, leere Platzhalter entfernt', () => {
    const start: TranscriptItem[] = [
      user('f'),
      { type: 'tool', id: 't', name: 'Read', input: {}, result: 'r', state: 'pending' },
      openAssistant('') // leere Bubble nach dem Tool
    ]
    expect(finalize(start, 'done')).toEqual([
      user('f'),
      { type: 'tool', id: 't', name: 'Read', input: {}, result: 'r', state: 'done' }
    ])
  })

  it('aborted: Notiz an die offene Bubble; kein hängendes „streaming"', () => {
    const out = finalize([openAssistant('Teiltext')], 'aborted', '[abgebrochen]', 'n')
    expect(out).toEqual([{ type: 'message', id: 'a', role: 'assistant', text: 'Teiltext\n[abgebrochen]', state: 'aborted' }])
  })

  it('aborted mitten im Tool: pending-Tool → error + Notiz als eigene Bubble (nie hängend)', () => {
    const start: TranscriptItem[] = [{ type: 'tool', id: 't', name: 'Bash', input: {}, result: '', state: 'pending' }]
    expect(finalize(start, 'aborted', '[abgebrochen]', 'n')).toEqual([
      { type: 'tool', id: 't', name: 'Bash', input: {}, result: '[abgebrochen]', state: 'error' },
      { type: 'message', id: 'n', role: 'assistant', text: '[abgebrochen]', state: 'aborted' }
    ])
  })
})

describe('Gate-Szenario: „Lies Datei X und fasse zusammen"', () => {
  it('erzeugt einen Read-Block (mit Dateiname + Ergebnis) gefolgt von der Zusammenfassung', () => {
    // Start = wie handleSend initialisiert: User-Prompt + leere Assistant-Platzhalter-Bubble.
    let t: TranscriptItem[] = [user('Lies a.txt und fasse zusammen'), openAssistant('')]
    // Claude ruft direkt Read (Platzhalter wird verworfen).
    t = startTool(t, { id: 'tu1', name: 'Read', input: { file_path: 'a.txt' } })
    // Ergebnis kommt zurück.
    t = finishTool(t, 'tu1', 'Zeile 1\nZeile 2', false)
    // Claude fasst zusammen (neue Bubble, da die letzte ein Tool ist).
    t = appendText(t, 'Die Datei hat zwei Zeilen.', 'a2')
    // Turn endet.
    t = finalize(t, 'done')

    expect(t).toEqual([
      user('Lies a.txt und fasse zusammen'),
      { type: 'tool', id: 'tu1', name: 'Read', input: { file_path: 'a.txt' }, result: 'Zeile 1\nZeile 2', state: 'done' },
      { type: 'message', id: 'a2', role: 'assistant', text: 'Die Datei hat zwei Zeilen.', state: 'done' }
    ])
  })
})

describe('Recap-Fakten (7.27a)', () => {
  const u = (text: string): TranscriptItem => ({ type: 'message', id: 'u', role: 'user', text })
  const a = (text: string): TranscriptItem => ({ type: 'message', id: 'a', role: 'assistant', text, state: 'done' })
  const tool = (name: string, state: 'done' | 'error' = 'done'): TranscriptItem => ({
    type: 'tool',
    id: `t-${name}-${state}`,
    name,
    input: {},
    result: '',
    state
  })

  it('recapStats zählt Turns, Tools, Fehler + Häufigkeit', () => {
    const s = recapStats([u('hi'), a('ok'), tool('Read'), tool('Read'), tool('Edit'), tool('Bash', 'error')])
    expect(s.userTurns).toBe(1)
    expect(s.assistantTurns).toBe(1)
    expect(s.toolCalls).toBe(4)
    expect(s.toolErrors).toBe(1)
    expect(s.toolCounts).toEqual({ Read: 2, Edit: 1, Bash: 1 })
  })

  it('leere Nachrichten zählen nicht (Streaming-Platzhalter)', () => {
    expect(recapStats([u(''), a('   ')]).userTurns).toBe(0)
  })

  it('isTrivialSession: leer/nur-leere-Nachrichten → true; mit Tool/Text → false', () => {
    expect(isTrivialSession([])).toBe(true)
    expect(isTrivialSession([u(''), a('')])).toBe(true)
    expect(isTrivialSession([u('frage')])).toBe(false)
    expect(isTrivialSession([tool('Read')])).toBe(false)
  })

  it('formatRecapFacts: triviale Session → „Nichts passiert." (Probe, kein Halluzinieren)', () => {
    expect(formatRecapFacts([])).toBe('Nichts passiert.')
  })

  it('formatRecapFacts: Anfragen · Tools (sortiert) · Fehler', () => {
    const out = formatRecapFacts([u('a'), u('b'), tool('Read'), tool('Read'), tool('Edit'), tool('Bash', 'error')])
    expect(out).toBe('2 Anfragen · 4 Tool-Aufrufe (Read×2, Edit×1, Bash×1) · 1 Fehler')
  })

  it('formatRecapFacts: Singular „1 Anfrage", ohne Tools/Fehler', () => {
    expect(formatRecapFacts([u('a'), a('antwort')])).toBe('1 Anfrage')
  })
})

describe('parseSpritePaths (7.30c)', () => {
  const tool = (name: string, state: 'done' | 'error' | 'pending', result: string): ToolItem => ({
    type: 'tool',
    id: 't',
    name,
    input: {},
    result,
    state
  })
  it('zieht PixelLab-PNG-Pfade aus dem fertigen Ergebnis (dedupliziert)', () => {
    const r =
      'Sprite erzeugt + gespeichert: C:\\Users\\x\\Projekt\\pixellab-out\\run-1\\gen-1.png\n' +
      'nochmal: C:\\Users\\x\\Projekt\\pixellab-out\\run-1\\gen-1.png'
    expect(parseSpritePaths(tool('mcp__pixellab__generate', 'done', r))).toEqual([
      'C:\\Users\\x\\Projekt\\pixellab-out\\run-1\\gen-1.png'
    ])
  })
  it('nur done + PixelLab-Tool; Nicht-PixelLab / pending / fremder Pfad → []', () => {
    const p = 'C:\\x\\pixellab-out\\run\\g.png'
    expect(parseSpritePaths(tool('mcp__pixellab__generate', 'pending', p))).toEqual([])
    expect(parseSpritePaths(tool('Read', 'done', p))).toEqual([]) // kein PixelLab-Tool
    expect(parseSpritePaths(tool('mcp__pixellab__generate', 'done', 'C:\\x\\andere\\bild.png'))).toEqual([]) // nicht pixellab-out
  })
})
