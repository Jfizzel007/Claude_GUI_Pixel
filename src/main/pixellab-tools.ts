// In-process-MCP „pixellab" für den Chat-Agenten (z. B. pixellab-meister): generate/rotate/animate.
// Der Agent ENTSCHEIDET (sieht das Bild per Vision, ruft die Tools); die REST-Calls + der Key bleiben
// im Main-Prozess (kein Agent-Bash, kein externer MCP nötig). Erzeugte Sprites → <repo>/pixellab-out/run-*/
// SDK + zod sind ESM-only → NICHT statisch importieren (ERR_REQUIRE_ESM im CJS-Main, build trügt).
// Dynamischer import() in der async-Factory; die Typen bleiben dabei erhalten.
import * as fs from 'fs'
import * as path from 'path'
import {
  readPixelLabKey,
  generatePixflux,
  rotate,
  animateWithText,
  pngToBase64Raw,
  pngDimensions,
  clampSize
} from './pixellab'

/** Tool-IDs (zum Auto-Erlauben im Permission-Flow). */
export const PIXELLAB_TOOL_IDS = [
  'mcp__pixellab__generate',
  'mcp__pixellab__rotate',
  'mcp__pixellab__animate'
]

/**
 * Anzeige-Katalog der in-process-MCP-Tools für die Werkzeuge-Ansicht (3.1). IDs = PIXELLAB_TOOL_IDS.
 * Jetzt echt schaltbar: `canUseTool` (ipc.ts) prüft `disabledTools` VOR dem Auto-Allow — „deaktiviert
 * = wirklich gesperrt" gilt damit auch für die einzigen kostenpflichtigen Tools. Kosten in der Beschreibung.
 */
export const PIXELLAB_TOOL_CATALOG: { id: string; label: string; description: string }[] = [
  { id: 'mcp__pixellab__generate', label: 'PixelLab: Sprite erzeugen', description: 'Pixel-Art aus Text erzeugen (PixelLab, kostenpflichtig ~$0,01).' },
  { id: 'mcp__pixellab__rotate', label: 'PixelLab: drehen', description: 'Sprite in andere Blickrichtung drehen (~$0,01).' },
  { id: 'mcp__pixellab__animate', label: 'PixelLab: animieren', description: 'Sprite animieren (4 Frames/Aufruf, ~$0,03).' }
]

type ToolText = { content: Array<{ type: 'text'; text: string }> }
const txt = (s: string): ToolText => ({ content: [{ type: 'text', text: s }] })

/**
 * Baut den in-process-MCP-Server. `repo` = App-Repo (für `.mcp.json`-Key). Alle Tools eines Sends
 * speichern in denselben Lauf-Ordner, damit Richtungen/Frames einer Anfrage zusammenliegen.
 * Async, weil SDK + zod dynamisch importiert werden (ESM-only).
 */
export async function createPixellabMcp(repo: string): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  const { z } = await import('zod')
  const outDir = path.join(repo, 'pixellab-out', `run-${Date.now().toString(36)}`)
  const ensure = (): void => {
    fs.mkdirSync(outDir, { recursive: true })
  }
  const requireKey = (): string => {
    const k = readPixelLabKey(repo)
    if (!k) throw new Error('Kein PixelLab-Key gefunden (.mcp.json / PIXELLAB_API_KEY).')
    return k
  }
  const dimsOf = (p: string): { width: number; height: number } => {
    try {
      return pngDimensions(fs.readFileSync(p)) ?? { width: 64, height: 64 }
    } catch {
      return { width: 64, height: 64 }
    }
  }
  const ts = (): string => Date.now().toString(36)

  return createSdkMcpServer({
    name: 'pixellab',
    version: '1.0.0',
    tools: [
      tool(
        'generate',
        'Erzeugt EIN Pixel-Art-Sprite aus einer Textbeschreibung (PixelLab pixflux, ~$0,01). Speichert ein PNG und gibt den Pfad zurück. description = präziser Prompt (Figur + EXAKTE Farben + Stil).',
        {
          description: z.string(),
          width: z.number().optional(),
          height: z.number().optional(),
          no_background: z.boolean().optional()
        },
        async (a): Promise<ToolText> => {
          ensure()
          const png = await generatePixflux(requireKey(), {
            description: a.description,
            width: clampSize(a.width ?? 64),
            height: clampSize(a.height ?? 64),
            no_background: a.no_background ?? true
          })
          const out = path.join(outDir, `gen-${ts()}.png`)
          fs.writeFileSync(out, png)
          return txt(`Sprite erzeugt + gespeichert: ${out}`)
        }
      ),
      tool(
        'rotate',
        'Dreht ein BESTEHENDES Sprite in eine andere Blickrichtung (PixelLab rotate, ~$0,01; bleibt konsistent zur Vorlage). image_path = Pfad zur Basis-Figur; to_direction = north|north-east|east|south-east|south|south-west|west|north-west.',
        {
          image_path: z.string(),
          to_direction: z.string(),
          from_direction: z.string().optional()
        },
        async (a): Promise<ToolText> => {
          ensure()
          const d = dimsOf(a.image_path)
          const png = await rotate(requireKey(), {
            imageDataUrl: pngToBase64Raw(a.image_path),
            fromDirection: a.from_direction ?? 'south',
            toDirection: a.to_direction,
            width: d.width,
            height: d.height
          })
          const out = path.join(outDir, `rot-${a.to_direction}-${ts()}.png`)
          fs.writeFileSync(out, png)
          return txt(`Richtung „${a.to_direction}" gespeichert: ${out}`)
        }
      ),
      tool(
        'animate',
        'Animiert ein BESTEHENDES Sprite (PixelLab animate-with-text, 4 Frames/Aufruf, ~$0,03; bleibt konsistent). image_path = Basis-Figur; action z. B. "idle breathing"/"walk"; n_frames max 8.',
        {
          image_path: z.string(),
          action: z.string(),
          description: z.string().optional(),
          n_frames: z.number().optional(),
          direction: z.string().optional()
        },
        async (a): Promise<ToolText> => {
          ensure()
          const d = dimsOf(a.image_path)
          const frames = await animateWithText(requireKey(), {
            imageDataUrl: pngToBase64Raw(a.image_path),
            description: a.description ?? 'pixel art character',
            action: a.action,
            nFrames: a.n_frames ?? 4,
            direction: a.direction ?? 'south',
            width: d.width,
            height: d.height
          })
          const base = a.action.replace(/[^a-z0-9]+/gi, '_').toLowerCase()
          const paths = frames.map((f, i) => {
            const out = path.join(outDir, `anim-${base}-${i}.png`)
            fs.writeFileSync(out, f)
            return out
          })
          return txt(`${frames.length} Frame(s) gespeichert:\n${paths.join('\n')}`)
        }
      )
    ]
  })
}
