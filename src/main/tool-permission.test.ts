import { describe, it, expect } from 'vitest'
import { bashSessionKey, classifyInProcessTool, isPlainCommand, sessionAllowCovers } from './tool-permission'
import { PIXELLAB_TOOL_IDS } from './pixellab-tools'
import { GEHIRN_GATED_IDS, GEHIRN_READONLY_IDS } from './gehirn-tools'
import { CODEMAP_TOOL_IDS } from './codemap-tools'
import { MEASURE_TOOL_IDS } from './measure-tools'

describe('classifyInProcessTool (Permission-Gate)', () => {
  it('read-only (codemap/measure), aktiviert → allow', () => {
    expect(classifyInProcessTool(CODEMAP_TOOL_IDS[0], false)).toBe('allow')
    expect(classifyInProcessTool(MEASURE_TOOL_IDS[0], false)).toBe('allow')
  })

  it('schreibend/extern (gehirn:merke_global/pixellab), aktiviert → prompt (NICHT auto-allow)', () => {
    expect(classifyInProcessTool(GEHIRN_GATED_IDS[0], false)).toBe('prompt')
    expect(classifyInProcessTool(PIXELLAB_TOOL_IDS[0], false)).toBe('prompt')
  })

  it('gehirn:recall (Lese-Hälfte) → allow (read-only, deterministisch)', () => {
    expect(classifyInProcessTool(GEHIRN_READONLY_IDS[0], false)).toBe('allow')
    expect(classifyInProcessTool(GEHIRN_READONLY_IDS[0], true)).toBe('deny') // Toggle aus → hart gesperrt
  })

  it('deaktiviert → deny (read-only wie gated, MCP läuft nicht durch buildToolOptions)', () => {
    expect(classifyInProcessTool(CODEMAP_TOOL_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(MEASURE_TOOL_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(GEHIRN_GATED_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(PIXELLAB_TOOL_IDS[0], true)).toBe('deny')
  })

  it('Built-in / unbekannt → prompt (normaler Renderer-Pfad)', () => {
    expect(classifyInProcessTool('Write', false)).toBe('prompt')
    expect(classifyInProcessTool('Bash', false)).toBe('prompt')
    expect(classifyInProcessTool('mcp__unbekannt__x', false)).toBe('prompt')
  })

  it('Vollständigkeit: KEIN pixellab/gehirn-Tool ist auto-allow; ALLE codemap/measure schon', () => {
    for (const id of [...PIXELLAB_TOOL_IDS, ...GEHIRN_GATED_IDS]) {
      expect(classifyInProcessTool(id, false)).toBe('prompt') // schreibend/extern → immer Prompt
    }
    for (const id of [...CODEMAP_TOOL_IDS, ...MEASURE_TOOL_IDS, ...GEHIRN_READONLY_IDS]) {
      expect(classifyInProcessTool(id, false)).toBe('allow') // read-only → immer auto
    }
  })
})

describe('Bash-Session-Allowlist (bashSessionKey / isPlainCommand / sessionAllowCovers)', () => {
  it('bashSessionKey: erster Token, lowercased; gequotete Pfade mit Leerzeichen als EIN Token', () => {
    expect(bashSessionKey('python analyse_ranking.py')).toBe('python')
    expect(bashSessionKey('  Python  x.py')).toBe('python')
    expect(bashSessionKey('"C:\\Program Files\\Python\\python.exe" x.py')).toBe('c:\\program files\\python\\python.exe')
    expect(bashSessionKey("'/usr/local/bin/py 3' a")).toBe('/usr/local/bin/py 3')
    expect(bashSessionKey('')).toBe('')
    expect(bashSessionKey(undefined)).toBe('')
    expect(bashSessionKey(42)).toBe('')
  })

  it('isPlainCommand: einfache Befehle ja — Verkettung/Umleitung/Subshell/Zeilenumbruch nein', () => {
    expect(isPlainCommand('python analyse_x.py --fast')).toBe(true)
    expect(isPlainCommand('git status')).toBe(true)
    for (const evil of [
      'python x.py && del *',
      'python x.py; rm -rf .',
      'python x.py | tee out.txt',
      'python x.py > wichtig.csv',
      'python x.py < input',
      'python `evil`',
      'python $(evil)',
      'python $env:SECRET',
      'echo (Remove-Item x)',
      'python x.py\nrm -rf .'
    ]) {
      expect(isPlainCommand(evil)).toBe(false)
    }
  })

  it('sessionAllowCovers: nur freigegebenes Programm + einfacher Befehl → true; Bypass-Proben → false', () => {
    const allowed = new Set(['python'])
    expect(sessionAllowCovers('python analyse_a.py', allowed)).toBe(true)
    expect(sessionAllowCovers('PYTHON analyse_b.py --n 5', allowed)).toBe(true) // case-insensitiv
    expect(sessionAllowCovers('node x.js', allowed)).toBe(false) // anderes Programm
    expect(sessionAllowCovers('python x.py && del *', allowed)).toBe(false) // Verkettung → Prompt
    expect(sessionAllowCovers('python x.py > out.csv', allowed)).toBe(false) // Umleitung → Prompt
    expect(sessionAllowCovers(undefined, allowed)).toBe(false)
    expect(sessionAllowCovers('python x.py', new Set())).toBe(false) // nichts freigegeben
  })
})
