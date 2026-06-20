import { describe, it, expect } from 'vitest'
import { formatGateToolResult, formatProbeToolResult, STEER_TOOL_IDS } from './steer-tools'

describe('FP.3: formatGateToolResult', () => {
  it('grün → Verdikt GRÜN + Ausgabe', () => {
    const r = formatGateToolResult({ ok: true, gated: true, output: '76 passed' })
    expect(r).toContain('GRÜN')
    expect(r).toContain('--- Gate-Ausgabe ---')
    expect(r).toContain('76 passed')
  })

  it('rot → Verdikt ROT + Korrektur-Aufforderung', () => {
    const r = formatGateToolResult({ ok: false, gated: true, output: 'SCRIPT ERROR: Parse Error' })
    expect(r).toContain('ROT')
    expect(r).toContain('Behebe die Ursache')
    expect(r).toContain('SCRIPT ERROR')
  })

  it('kein Gate (gated:false) → klarer Hinweis, nicht aussagekräftig', () => {
    const r = formatGateToolResult({ ok: true, gated: false, output: '' })
    expect(r).toContain('KEIN automatischer Gate')
    expect(r).not.toContain('--- Gate-Ausgabe ---') // leere Ausgabe → kein Block
  })

  it('lange Ausgabe wird auf das ENDE gekürzt (Fehler stehen hinten)', () => {
    const long = 'A'.repeat(20000) + 'WICHTIGER_FEHLER_AM_ENDE'
    const r = formatGateToolResult({ ok: false, gated: true, output: long })
    expect(r).toContain('WICHTIGER_FEHLER_AM_ENDE')
    expect(r).toContain('…(Anfang gekürzt)')
    expect(r.length).toBeLessThan(9000)
  })

  it('STEER_TOOL_IDS enthält run_gate', () => {
    expect(STEER_TOOL_IDS).toContain('mcp__steer__run_gate')
  })
})

describe('Builder-Exec Stufe 1: formatProbeToolResult', () => {
  it('ran + ok → lief durch + Ausgabe', () => {
    const r = formatProbeToolResult({ ok: true, ran: true, output: 'chain_ok=True' })
    expect(r).toContain('lief durch')
    expect(r).toContain('--- Probe-Ausgabe ---')
    expect(r).toContain('chain_ok=True')
  })

  it('ran + nicht ok → exit ≠ 0 Hinweis (nicht zwingend Bug)', () => {
    const r = formatProbeToolResult({ ok: false, ran: true, output: 'KeyError: date' })
    expect(r).toContain('exit ≠ 0')
    expect(r).toContain('KeyError')
  })

  it('nicht ran → kein Probe-Befehl konfiguriert, kein Ausgabe-Block', () => {
    const r = formatProbeToolResult({ ok: true, ran: false, output: '' })
    expect(r).toContain('KEIN Probe-Befehl')
    expect(r).not.toContain('--- Probe-Ausgabe ---')
  })

  it('lange Ausgabe wird auf das ENDE gekürzt', () => {
    const long = 'A'.repeat(20000) + 'WICHTIG_AM_ENDE'
    const r = formatProbeToolResult({ ok: false, ran: true, output: long })
    expect(r).toContain('WICHTIG_AM_ENDE')
    expect(r).toContain('…(Anfang gekürzt)')
    expect(r.length).toBeLessThan(9000)
  })

  it('STEER_TOOL_IDS enthält run_probe', () => {
    expect(STEER_TOOL_IDS).toContain('mcp__steer__run_probe')
  })
})
