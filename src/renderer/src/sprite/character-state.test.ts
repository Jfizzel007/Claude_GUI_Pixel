import { describe, it, expect } from 'vitest'
import { reduceCharacterState, isFlashEnd, revertTakesPriority, matchesSpeaker } from './character-state'
import type { AgentEvent } from '../../../shared/agent'
import type { CharacterState } from './types'

// Reiner Reducer der Charakter-Zustandsmaschine (5.2) — ohne SDK/UI testbar.

function toolUse(name: string): AgentEvent {
  return { kind: 'tool_use', tool: { id: 't1', name, input: {} } }
}

describe('reduceCharacterState: Status & Text', () => {
  it('status thinking -> think, status idle -> idle', () => {
    expect(reduceCharacterState('idle', { kind: 'status', status: 'thinking' })).toBe('think')
    expect(reduceCharacterState('think', { kind: 'status', status: 'idle' })).toBe('idle')
  })

  it('text -> write (Claude schreibt seine Chat-Antwort)', () => {
    expect(reduceCharacterState('idle', { kind: 'text', text: 'Hallo' })).toBe('write')
  })
})

describe('reduceCharacterState: Tool-Klassifizierung', () => {
  it('Lese-Tools -> read', () => {
    for (const n of ['Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch']) {
      expect(reduceCharacterState('idle', toolUse(n))).toBe('read')
    }
  })

  it('Schreib-Tools -> write', () => {
    for (const n of ['Write', 'Edit']) {
      expect(reduceCharacterState('idle', toolUse(n))).toBe('write')
    }
  })

  it('Bash / MCP / unbekanntes Tool -> tool', () => {
    for (const n of ['Bash', 'mcp__pixel__draw_rectangle', 'IrgendEinTool']) {
      expect(reduceCharacterState('idle', toolUse(n))).toBe('tool')
    }
  })
})

describe('reduceCharacterState: Tool-Ergebnis', () => {
  it('Fehler-Ergebnis -> failure', () => {
    expect(reduceCharacterState('write', { kind: 'tool_result', toolUseId: 't1', content: 'boom', isError: true })).toBe('failure')
  })

  it('Erfolgs-Ergebnis behält den laufenden Zustand (kein Sprung)', () => {
    expect(reduceCharacterState('read', { kind: 'tool_result', toolUseId: 't1', content: 'ok', isError: false })).toBe('read')
    expect(reduceCharacterState('tool', { kind: 'tool_result', toolUseId: 't1', content: 'ok', isError: false })).toBe('tool')
  })
})

describe('reduceCharacterState: Lebenszyklus & Robustheit', () => {
  it('done -> success, error -> failure', () => {
    expect(reduceCharacterState('think', { kind: 'done' })).toBe('success')
    expect(reduceCharacterState('think', { kind: 'error', message: 'x' })).toBe('failure')
  })

  it('aborted -> idle (User-Stop ist kein Fehler)', () => {
    expect(reduceCharacterState('write', { kind: 'aborted' })).toBe('idle')
  })

  it('unbekannter Event-Typ -> idle (Probe: nie hängen)', () => {
    expect(reduceCharacterState('write', { kind: 'irgendwas-neues' } as unknown as AgentEvent)).toBe('idle')
  })

  it('isFlashEnd: nur done/error lösen den success/failure-Flash aus', () => {
    expect(isFlashEnd({ kind: 'done' })).toBe(true)
    expect(isFlashEnd({ kind: 'error', message: 'x' })).toBe(true)
    expect(isFlashEnd({ kind: 'aborted' })).toBe(false)
    expect(isFlashEnd({ kind: 'status', status: 'idle' })).toBe(false)
    expect(isFlashEnd(toolUse('Read'))).toBe(false)
  })

  it('revertTakesPriority: nachgelagertes status:idle wird ignoriert, solange ein Flash-Revert läuft', () => {
    // Genau die Bug-Sequenz: done -> success (Revert aktiv) -> runQuery-finally status:idle
    expect(revertTakesPriority({ kind: 'status', status: 'idle' }, true)).toBe(true)
    // Kein laufender Revert -> status:idle greift normal
    expect(revertTakesPriority({ kind: 'status', status: 'idle' }, false)).toBe(false)
    // status:thinking (neue Anfrage) übernimmt auch während eines Reverts
    expect(revertTakesPriority({ kind: 'status', status: 'thinking' }, true)).toBe(false)
    // andere Events sind nie betroffen
    expect(revertTakesPriority({ kind: 'done' }, true)).toBe(false)
  })

  it('liefert für jede bekannte Event-Art einen gültigen Zustand', () => {
    const valid: CharacterState[] = ['idle', 'think', 'read', 'write', 'tool', 'success', 'failure']
    const events: AgentEvent[] = [
      { kind: 'status', status: 'thinking' },
      { kind: 'text', text: 'a' },
      toolUse('Read'),
      { kind: 'tool_result', toolUseId: 't', content: 'c', isError: false },
      { kind: 'done' },
      { kind: 'error', message: 'e' },
      { kind: 'aborted' }
    ]
    for (const e of events) expect(valid).toContain(reduceCharacterState('idle', e))
  })
})

describe('matchesSpeaker (Cross-Check-Sprecher-Filter, Stufe 2)', () => {
  it('ohne Filter passt jedes Event (Single-Figur, wie bisher)', () => {
    expect(matchesSpeaker({ kind: 'text', text: 'x' })).toBe(true)
    expect(matchesSpeaker({ kind: 'done' })).toBe(true)
  })
  it('mit Filter nur Events dieses Sprechers', () => {
    expect(matchesSpeaker({ kind: 'text', text: 'x', speaker: 'a' }, 'a')).toBe(true)
    expect(matchesSpeaker({ kind: 'text', text: 'x', speaker: 'b' }, 'a')).toBe(false)
    expect(matchesSpeaker({ kind: 'status', status: 'idle', speaker: 'b' }, 'b')).toBe(true)
  })
  it('ungetaggte oder speaker-lose Events passen bei gesetztem Filter nicht', () => {
    expect(matchesSpeaker({ kind: 'text', text: 'x' }, 'a')).toBe(false) // Single-Agent-Text
    expect(matchesSpeaker({ kind: 'done' }, 'a')).toBe(false) // done trägt keinen speaker
  })
})
