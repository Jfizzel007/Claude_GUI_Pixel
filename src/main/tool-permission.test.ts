import { describe, it, expect } from 'vitest'
import { classifyInProcessTool } from './tool-permission'
import { PIXELLAB_TOOL_IDS } from './pixellab-tools'
import { GEHIRN_TOOL_IDS } from './gehirn-tools'
import { CODEMAP_TOOL_IDS } from './codemap-tools'
import { MEASURE_TOOL_IDS } from './measure-tools'

describe('classifyInProcessTool (Permission-Gate)', () => {
  it('read-only (codemap/measure), aktiviert → allow', () => {
    expect(classifyInProcessTool(CODEMAP_TOOL_IDS[0], false)).toBe('allow')
    expect(classifyInProcessTool(MEASURE_TOOL_IDS[0], false)).toBe('allow')
  })

  it('schreibend/extern (gehirn/pixellab), aktiviert → prompt (NICHT auto-allow)', () => {
    expect(classifyInProcessTool(GEHIRN_TOOL_IDS[0], false)).toBe('prompt')
    expect(classifyInProcessTool(PIXELLAB_TOOL_IDS[0], false)).toBe('prompt')
  })

  it('deaktiviert → deny (read-only wie gated, MCP läuft nicht durch buildToolOptions)', () => {
    expect(classifyInProcessTool(CODEMAP_TOOL_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(MEASURE_TOOL_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(GEHIRN_TOOL_IDS[0], true)).toBe('deny')
    expect(classifyInProcessTool(PIXELLAB_TOOL_IDS[0], true)).toBe('deny')
  })

  it('Built-in / unbekannt → prompt (normaler Renderer-Pfad)', () => {
    expect(classifyInProcessTool('Write', false)).toBe('prompt')
    expect(classifyInProcessTool('Bash', false)).toBe('prompt')
    expect(classifyInProcessTool('mcp__unbekannt__x', false)).toBe('prompt')
  })

  it('Vollständigkeit: KEIN pixellab/gehirn-Tool ist auto-allow; ALLE codemap/measure schon', () => {
    for (const id of [...PIXELLAB_TOOL_IDS, ...GEHIRN_TOOL_IDS]) {
      expect(classifyInProcessTool(id, false)).toBe('prompt') // schreibend/extern → immer Prompt
    }
    for (const id of [...CODEMAP_TOOL_IDS, ...MEASURE_TOOL_IDS]) {
      expect(classifyInProcessTool(id, false)).toBe('allow') // read-only → immer auto
    }
  })
})
