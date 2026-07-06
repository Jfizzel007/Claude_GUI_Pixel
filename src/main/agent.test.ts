import { describe, it, expect } from 'vitest'
import { buildToolOptions, ISOLATION_DENY_RULES, mapSdkMessage, shouldRetryFresh } from './agent'
import { addUsage, EMPTY_USAGE } from '../shared/agent'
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
    // 7.30a: `result` ist KEIN Content-Event mehr, sondern ein usage-Event (eigener Test unten).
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
    expect(o.tools).toEqual([...READ_ONLY, 'Write', 'Edit', 'Bash'])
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

describe('buildToolOptions: deaktivierte Tools (Werkzeuge-Schalter 3.1)', () => {
  const ALL_MODES: PermissionMode[] = ['default', 'acceptEdits', 'plan', 'bypassPermissions']

  it('ohne disabled-Argument unverändert (rückwärtskompatibel)', () => {
    expect(buildToolOptions('default')).toEqual(buildToolOptions('default', []))
  })

  it('deaktiviertes Lese-Tool fliegt aus tools UND allowedTools', () => {
    const o = buildToolOptions('default', ['Read'])
    expect(o.tools).not.toContain('Read')
    expect(o.allowedTools).not.toContain('Read')
    // andere Tools bleiben unangetastet
    expect(o.tools).toContain('Glob')
    expect(o.allowedTools).toContain('Grep')
    expect(o.tools).toContain('Write')
  })

  it('deaktiviertes Schreib-Tool fliegt aus tools (war nie in allowedTools)', () => {
    const o = buildToolOptions('default', ['Write'])
    expect(o.tools).not.toContain('Write')
    expect(o.tools).toContain('Edit')
    expect(o.tools).toContain('Read')
  })

  it('mehrere deaktivierte Tools werden alle entfernt', () => {
    const o = buildToolOptions('default', ['Read', 'WebSearch', 'Edit'])
    for (const id of ['Read', 'WebSearch', 'Edit']) expect(o.tools).not.toContain(id)
    expect(o.tools).toEqual(['Glob', 'Grep', 'WebFetch', 'Write', 'Bash'])
    expect(o.allowedTools).toEqual(['Glob', 'Grep', 'WebFetch'])
  })

  it('KERN: deaktiviertes Tool ist in JEDEM Modus aus tools entfernt (auch acceptEdits/bypass, wo canUseTool übersprungen wird)', () => {
    for (const mode of ALL_MODES) {
      const o = buildToolOptions(mode, ['Read'])
      expect(o.tools).not.toContain('Read')
    }
  })

  it('bypass + deaktiviert: Tool trotzdem gesperrt UND Skip-Flag weiterhin gesetzt', () => {
    const o = buildToolOptions('bypassPermissions', ['Write'])
    expect(o.tools).not.toContain('Write')
    expect(o.allowDangerouslySkipPermissions).toBe(true)
  })

  it('unbekannte disabled-id ist harmlos (keine echten Tools entfernt)', () => {
    const o = buildToolOptions('default', ['DoesNotExist'])
    expect(o.tools).toEqual(buildToolOptions('default').tools)
  })

  it('alle Tools deaktiviert -> leere Listen (kein Crash, Claude chattet ohne Tools)', () => {
    const everyTool = buildToolOptions('default').tools
    const o = buildToolOptions('default', everyTool)
    expect(o.tools).toEqual([])
    expect(o.allowedTools).toEqual([])
  })
})

describe('mapSdkMessage: init → verfügbare Slash-Befehle (Command-Sichtbarkeit)', () => {
  it('system/init mit slash_commands → commands-Event (nur Strings, leere raus)', () => {
    const msg = { type: 'system', subtype: 'init', slash_commands: ['/dream', 'gate', '', 42, 'next'] }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'commands', commands: ['/dream', 'gate', 'next'] }])
  })

  it('init ohne/mit leerer Liste bzw. malformt → kein Event (kein Crash)', () => {
    expect(mapSdkMessage({ type: 'system', subtype: 'init' })).toEqual([])
    expect(mapSdkMessage({ type: 'system', subtype: 'init', slash_commands: [] })).toEqual([])
    expect(mapSdkMessage({ type: 'system', subtype: 'init', slash_commands: 'nope' })).toEqual([])
  })
})

describe('shouldRetryFresh: Self-Healing bei verwaister resume-id (Live-Bug 2026-07-03)', () => {
  const MSG = 'Claude Code returned an error result: No conversation found with session ID: abe4d700-728d-46c2-8e08-daad46b15958'

  it('KERN: resumed + kein Inhalt + Stale-Muster → frisch neu senden', () => {
    expect(shouldRetryFresh({ resumed: true, sawContent: false, message: MSG })).toBe(true)
  })

  it('ohne resume gesendet → nie heilen (echter Fehler)', () => {
    expect(shouldRetryFresh({ resumed: false, sawContent: false, message: MSG })).toBe(false)
  })

  it('Inhalt floss schon (Fehler mitten im Turn) → nicht heilen (kein Doppel-Senden)', () => {
    expect(shouldRetryFresh({ resumed: true, sawContent: true, message: MSG })).toBe(false)
  })

  it('anderer Fehler → nicht heilen', () => {
    expect(shouldRetryFresh({ resumed: true, sawContent: false, message: 'rate limit exceeded' })).toBe(false)
    expect(shouldRetryFresh({ resumed: true, sawContent: false, message: '' })).toBe(false)
  })
})

describe('buildToolOptions: Skills-Allowlist (Meilenstein Dashboard-Chat)', () => {
  it('KEINE Skills freigeschaltet (Default) → kein Skill-Tool, exakt bisheriges Verhalten', () => {
    expect(buildToolOptions('default')).toEqual(buildToolOptions('default', [], []))
    expect(buildToolOptions('default').tools).not.toContain('Skill')
    expect(buildToolOptions('default').allowedTools).not.toContain('Skill')
  })

  it('Skills freigeschaltet → Skill-Tool in tools UND allowedTools (Skill-Aufruf prompt-frei, Aktionen bleiben gated)', () => {
    const o = buildToolOptions('default', [], ['gehirn', 'training'])
    expect(o.tools).toContain('Skill')
    expect(o.allowedTools).toContain('Skill')
    // die normalen Tool-Listen bleiben unangetastet
    expect(o.tools).toContain('Write')
    expect(o.allowedTools).not.toContain('Write')
  })

  it('Skills + deaktivierte Tools kombinieren unabhängig (Bash aus, Skill trotzdem da)', () => {
    const o = buildToolOptions('default', ['Bash'], ['gehirn'])
    expect(o.tools).not.toContain('Bash')
    expect(o.tools).toContain('Skill')
  })
})

describe('mapSdkMessage: Token-/Kosten-Verbrauch (7.30a, result-Message)', () => {
  it('extrahiert usage + total_cost_usd aus der result-Message', () => {
    const msg = {
      type: 'result',
      subtype: 'success',
      total_cost_usd: 0.0123,
      usage: { input_tokens: 1500, output_tokens: 320, cache_read_input_tokens: 99 }
    }
    expect(mapSdkMessage(msg)).toEqual([
      { kind: 'usage', usage: { inputTokens: 1500, outputTokens: 320, costUsd: 0.0123 } }
    ])
  })
  it('fehlende/ungültige Felder → 0 (kein Crash, ehrlich)', () => {
    expect(mapSdkMessage({ type: 'result' })).toEqual([{ kind: 'usage', usage: EMPTY_USAGE }])
    expect(mapSdkMessage({ type: 'result', usage: { input_tokens: 'x' }, total_cost_usd: null })).toEqual([
      { kind: 'usage', usage: EMPTY_USAGE }
    ])
  })
})

describe('addUsage (7.30a Summen)', () => {
  it('summiert feldweise, EMPTY ist neutral', () => {
    expect(addUsage(EMPTY_USAGE, { inputTokens: 10, outputTokens: 5, costUsd: 0.5 })).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      costUsd: 0.5
    })
    expect(
      addUsage({ inputTokens: 10, outputTokens: 5, costUsd: 0.5 }, { inputTokens: 3, outputTokens: 2, costUsd: 0.25 })
    ).toEqual({ inputTokens: 13, outputTokens: 7, costUsd: 0.75 })
  })
})

describe('ISOLATION_DENY_RULES (Reviewer-Fix: Schutz-deny bei settingSources:[] zurückholen)', () => {
  it('enthält die kritischen Secret-Lese-Sperren (.env/secrets/.mcp.json) + Force-Push', () => {
    const j = ISOLATION_DENY_RULES.join(' ')
    expect(j).toContain('Read(.env*)')
    expect(j).toContain('secrets/**')
    expect(j).toContain('.mcp.json')
    expect(j.toLowerCase()).toContain('git push --force')
    expect(j.toLowerCase()).toContain('git push -f')
  })

  it('NUR deny-Muster — keine allow (sonst kämen die Bypass-Regeln zurück)', () => {
    // reine Struktur-Zusicherung: die Konstante ist eine deny-Liste, kein allow-Vehikel.
    for (const r of ISOLATION_DENY_RULES) expect(typeof r).toBe('string')
    expect(ISOLATION_DENY_RULES.length).toBeGreaterThanOrEqual(4)
  })
})
