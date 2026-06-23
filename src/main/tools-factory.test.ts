import { describe, it, expect } from 'vitest'
import * as os from 'os'
import { createCodemapMcp, CODEMAP_TOOL_IDS } from './codemap-tools'
import { createMeasureMcp, MEASURE_TOOL_IDS } from './measure-tools'
import { createGehirnMcp, GEHIRN_TOOL_IDS } from './gehirn-tools'
import { createPixellabMcp, PIXELLAB_TOOL_IDS } from './pixellab-tools'

// Die createXMcp-Factories nutzen dyn. import('@anthropic-ai/claude-agent-sdk') + zod (ESM-only) und bauen
// daraus Tool-Deskriptoren. Die REINEN Helfer (codemap.ts, measure.ts, brain.ts …) sind getestet — NICHT
// aber dieser Bau-Pfad: bricht ein dynamischer Import oder lehnt das SDK ein zod-Schema ab, fällt die ganze
// Werkzeug-Schicht des Agenten beim Start STILL aus (verify/build trügen). Dieser hermetische Test (kein
// Login, kein Netz — die Factory baut nur einen Deskriptor) schließt genau diese Naht. Reicht statt eines
// schweren Built-out/main-Smokes: wegen `asar: false` existiert die CJS/asar-Bruchklasse im Produkt nicht.

// Volle MCP-Tool-IDs aus dem Deskriptor rekonstruieren: das SDK registriert die KURZnamen (`generate`),
// die der Agent als `mcp__<servername>__<kurz>` sieht (= Form der *_TOOL_IDS, die canUseTool prüft). Der
// Vergleich prüft damit auch, dass Server-`name` + Tool-Namen exakt zum Vertrag komponieren (sonst Prod-Bruch).
function toolIdsOf(server: unknown): string[] {
  const s = server as { name?: string; instance?: { _registeredTools?: Record<string, unknown> } }
  const reg = s.instance?._registeredTools
  if (!reg || !s.name) return []
  return Object.keys(reg)
    .map((short) => `mcp__${s.name}__${short}`)
    .sort()
}

describe('in-process-MCP-Factories (createXMcp-Naht)', () => {
  const root = os.tmpdir() // Factories schließen nur über den Pfad — kein Lesen/Schreiben beim Bau

  it('createCodemapMcp → genau die deklarierten IDs (find_symbol/file_imports)', async () => {
    const s = await createCodemapMcp({ root })
    expect((s as { type?: string }).type).toBe('sdk')
    expect(toolIdsOf(s)).toEqual([...CODEMAP_TOOL_IDS].sort())
  })

  it('createMeasureMcp → file_stats/list_dir', async () => {
    expect(toolIdsOf(await createMeasureMcp({ root }))).toEqual([...MEASURE_TOOL_IDS].sort())
  })

  it('createGehirnMcp → merke_global', async () => {
    expect(toolIdsOf(await createGehirnMcp(root))).toEqual([...GEHIRN_TOOL_IDS].sort())
  })

  it('createPixellabMcp → generate/rotate/animate (ohne Key/Netz, nur Deskriptor)', async () => {
    expect(toolIdsOf(await createPixellabMcp(root))).toEqual([...PIXELLAB_TOOL_IDS].sort())
  })
})
