import { describe, it, expect } from 'vitest'
import { mapSdkMessage } from './agent'

describe('mapSdkMessage', () => {
  it('extrahiert Text aus content_block_delta/text_delta', () => {
    const msg = {
      type: 'stream_event',
      event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hallo' } }
    }
    expect(mapSdkMessage(msg)).toEqual([{ kind: 'text', text: 'Hallo' }])
  })

  it('ignoriert Nicht-Text-Deltas (z. B. input_json_delta)', () => {
    const msg = {
      type: 'stream_event',
      event: { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{' } }
    }
    expect(mapSdkMessage(msg)).toEqual([])
  })

  it('liefert für Lifecycle-/result-Messages keine Content-Events', () => {
    expect(mapSdkMessage({ type: 'result', subtype: 'success', result: 'x' })).toEqual([])
    expect(mapSdkMessage({ type: 'assistant', message: {} })).toEqual([])
    expect(mapSdkMessage({ type: 'system', subtype: 'init' })).toEqual([])
  })

  it('ist robust gegen unbekannte/kaputte Formen (kein Crash, [])', () => {
    expect(mapSdkMessage(undefined)).toEqual([])
    expect(mapSdkMessage(null)).toEqual([])
    expect(mapSdkMessage('string')).toEqual([])
    expect(mapSdkMessage({})).toEqual([])
    expect(mapSdkMessage({ type: 'nope' })).toEqual([])
    expect(mapSdkMessage({ type: 'stream_event' })).toEqual([])
    expect(mapSdkMessage({ type: 'stream_event', event: { type: 'content_block_delta' } })).toEqual([])
  })
})
