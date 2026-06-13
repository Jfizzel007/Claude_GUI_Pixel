import { describe, it, expect } from 'vitest'
import { buildToolOptions, mapSdkMessage } from './agent'
import type { PermissionMode } from '../shared/agent'

// mapSdkMessage ist rein + quellen-neutral (unknown-Eingabe) -> ohne SDK/Netz testbar.
// Schwerpunkt: korrekte Tool-Abbildung UND die Robustheitsregel (unbekannt -> [], kein Crash).

describe('mapSdkMessage: Text-Streaming (1.1)', () => {
  it('extrahiert Text aus content_block_delta/text_delta', () => {
    const msg = { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hallo' } } }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'text', text: 'Hallo' }])
  })

  it('ignoriert Nicht-Text-Deltas (z. B. input_json_delta des Tool-Use)', () => {
    const msg = { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{' } } }
    expect(mapSdkMessage(msg)).toEqual([])
  })
})

describe('mapSdkMessage: Tool-Aufrufe (assistant)', () => {
  it('extrahiert tool_use aus der vollständigen Assistant-Message', () => {
    const msg = {
      type: 'assistant',
      message: { content: [{ type: 'tool_use', id: 'tu_1', name: 'Read', input: { file_path: '/x.txt' } }] }
    }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_use', tool: { id: 'tu_1', name: 'Read', input: { file_path: '/x.txt' } } }])
  })

  it('mappt bei gemischtem Inhalt NUR tool_use, nicht den Text (Text kommt schon über Deltas)', () => {
    const msg = {
      type: 'assistant',
      message: {
        content: [
          { type: 'text', text: 'Ich lese die Datei.' },
          { type: 'tool_use', id: 'tu_2', name: 'Read', input: { file_path: '/a' } }
        ]
      }
    }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_use', tool: { id: 'tu_2', name: 'Read', input: { file_path: '/a' } } }])
  })

  it('bildet mehrere Tool-Aufrufe in Reihenfolge ab', () => {
    const msg = {
      type: 'assistant',
      message: {
        content: [
          { type: 'tool_use', id: 'a', name: 'Glob', input: {} },
          { type: 'tool_use', id: 'b', name: 'Grep', input: {} }
        ]
      }
    }
    expect(mapSdkMessage(msg).map((e) => (e.kind === 'tool_use' ? e.tool.id : null))).toEqual(['a', 'b'])
  })

  it('setzt input defensiv auf {} bei fehlendem/ungültigem input', () => {
    const msg = { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'x', name: 'Read' }] } }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_use', tool: { id: 'x', name: 'Read', input: {} } }])
  })

  it('überspringt tool_use ohne id oder name (kein Crash)', () => {
    const msg = { type: 'assistant', message: { content: [{ type: 'tool_use', input: {} }] } }
    expect(mapSdkMessage(msg)).toEqual([])
  })
})

describe('mapSdkMessage: Tool-Ergebnisse (user)', () => {
  it('bildet ein String-Ergebnis ab', () => {
    const msg = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'Dateiinhalt' }] } }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_result', toolUseId: 'tu_1', content: 'Dateiinhalt', isError: false }])
  })

  it('reduziert ein Block-Array-Ergebnis auf Text + Marker für Nicht-Text', () => {
    const msg = {
      type: 'user',
      message: { content: [{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: 'Zeile 1' }, { type: 'image' }] }] }
    }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_result', toolUseId: 't', content: 'Zeile 1\n[image]', isError: false }])
  })

  it('markiert Fehler-Ergebnisse (is_error)', () => {
    const msg = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: 'boom', is_error: true }] } }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_result', toolUseId: 't', content: 'boom', isError: true }])
  })

  it('ignoriert reine Text-Eingaben des Users (kein tool_result)', () => {
    const msg = { type: 'user', message: { content: [{ type: 'text', text: 'meine Frage' }] } }
    expect(mapSdkMessage(msg)).toEqual([])
  })
})

describe('mapSdkMessage: verweigertes Tool (system/permission_denied)', () => {
  it('schließt den Block als Fehler statt ihn hängen zu lassen', () => {
    const msg = { type: 'system', subtype: 'permission_denied', tool_use_id: 'tu_9', message: 'Write deaktiviert' }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'tool_result', toolUseId: 'tu_9', content: 'Write deaktiviert', isError: true }])
  })
})

describe('mapSdkMessage: Robustheit (Probe abseits des Happy Path)', () => {
  it('unbekannter Event-Typ -> [] (generischer Umgang, kein Crash)', () => {
    expect(mapSdkMessage({ type: 'some_future_event', payload: 42 })).toEqual([])
  })

  it.each([null, undefined, 'string', 42, {}, { type: 'nope' }, { type: 123 }])(
    'Nicht-/Fremd-Message -> []: %s',
    (bad) => {
      expect(mapSdkMessage(bad)).toEqual([])
    }
  )

  it('liefert für Lifecycle-/init-Messages keine Content-Events', () => {
    expect(mapSdkMessage({ type: 'result', subtype: 'success', result: 'x' })).toEqual([])
    expect(mapSdkMessage({ type: 'system', subtype: 'init' })).toEqual([])
  })

  it('assistant/user ohne content-Array -> []', () => {
    expect(mapSdkMessage({ type: 'assistant', message: {} })).toEqual([])
    expect(mapSdkMessage({ type: 'user', message: {} })).toEqual([])
  })

  it('unvollständige stream_events -> []', () => {
    expect(mapSdkMessage({ type: 'stream_event' })).toEqual([])
    expect(mapSdkMessage({ type: 'stream_event', event: { type: 'content_block_delta' } })).toEqual([])
  })

  it('permission_denied ohne tool_use_id -> []', () => {
    expect(mapSdkMessage({ type: 'system', subtype: 'permission_denied' })).toEqual([])
  })
})

describe('buildToolOptions: Permission-Modus -> SDK-Optionen', () => {
  const READ_ONLY = ['Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch']
  const ALL_MODES: PermissionMode[] = ['default', 'acceptEdits', 'plan', 'bypassPermissions']

  it('default: Lese-Tools vorab erlaubt, Write/Edit verfügbar (aber nicht auto-erlaubt), kein Bypass-Flag', () => {
    const o = buildToolOptions('default')
    expect(o.permissionMode).toBe('default')
    expect(o.allowedTools).toEqual(READ_ONLY)
    expect(o.tools).toEqual([...READ_ONLY, 'Write', 'Edit'])
    expect(o.allowDangerouslySkipPermissions).toBeUndefined()
  })

  it('acceptEdits / plan: Modus durchgereicht, kein Bypass-Flag', () => {
    for (const mode of ['acceptEdits', 'plan'] as const) {
      const o = buildToolOptions(mode)
      expect(o.permissionMode).toBe(mode)
      expect(o.allowDangerouslySkipPermissions).toBeUndefined()
    }
  })

  it('bypassPermissions: setzt allowDangerouslySkipPermissions=true (SDK-Pflicht, sdk.d.ts:1720)', () => {
    const o = buildToolOptions('bypassPermissions')
    expect(o.permissionMode).toBe('bypassPermissions')
    expect(o.allowDangerouslySkipPermissions).toBe(true)
  })

  it('Write/Edit sind in keinem Modus auto-erlaubt — sie müssen durch den Permission-Flow', () => {
    for (const mode of ALL_MODES) {
      const o = buildToolOptions(mode)
      expect(o.allowedTools).not.toContain('Write')
      expect(o.allowedTools).not.toContain('Edit')
    }
  })
})
