// Vision-Slice 3 (standalone, verifizierbar): legt einen Screenshot Opus vor und holt ein ADVISORY
// visuelles Urteil — „sieht die UI plausibel aus?" — als Ergänzung zum Code-Gate/Reviewer (die nur Code
// bzw. Diff prüfen, kein Pixel). Nutzt das Agent-SDK `query()` im Streaming-Input-Modus mit einem
// Bild-Content-Block (base64). Auth läuft über den Claude-Code-/Max-Abo-Login (kein API-Key).
//
// Lauf:  node scripts/ui-vision-review.mjs --png <pfad> [--goal <kontext>]
// Ausgabe (stdout, letzte Zeile JSON): {"verdict":"ok|concern|unknown","text":"<voller Reviewer-Text>"}
// Exit 0 = Urteil erhalten, 1 = Fehler. Bewusst KEIN Tool-Einsatz (reines Anschauen + Urteilen).
import { readFileSync } from 'node:fs'

function arg(name) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null
}
function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}

const png = arg('--png')
const goal = arg('--goal') || ''
if (!png) {
  out({ verdict: 'unknown', text: '', error: '--png <pfad> fehlt' })
  process.exit(1)
}

let dataB64
try {
  dataB64 = readFileSync(png).toString('base64')
} catch (e) {
  out({ verdict: 'unknown', text: '', error: 'PNG nicht lesbar: ' + (e instanceof Error ? e.message : String(e)) })
  process.exit(1)
}

const mediaType = png.toLowerCase().endsWith('.jpg') || png.toLowerCase().endsWith('.jpeg') ? 'image/jpeg' : 'image/png'

const instruction =
  'Du bist ein wohlwollender, aber ehrlicher UI-Reviewer für eine bunte Pixel-Art-Desktop-App (deutsche UI). ' +
  'Beurteile NUR den sichtbaren Screenshot: Wirkt das Layout intakt (nichts überlappt/abgeschnitten/leer/kaputt), ' +
  'sind Texte lesbar, passt der Pixel-Art-Stil, gibt es offensichtliche visuelle Defekte? Das ist ein ADVISORY-Blick ' +
  'als Ergänzung zum Code-Gate — kein Pixel-Pixel-Vergleich, das menschliche Veto bleibt. ' +
  (goal ? `Kontext der Änderung: ${goal}. ` : '') +
  'Gib 2–4 kurze Stichpunkte mit Befunden, dann als ALLERLETZTE Zeile EXAKT eine der Formen: ' +
  '`VISUAL-VERDICT: OK` (sieht plausibel aus) oder `VISUAL-VERDICT: CONCERN — <ein Satz Grund>`.'

const userMessage = {
  type: 'user',
  message: {
    role: 'user',
    content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: dataB64 } },
      { type: 'text', text: instruction }
    ]
  },
  parent_tool_use_id: null
}

async function* once() {
  yield userMessage
}

/** Letztes `VISUAL-VERDICT:` aus dem Text lesen → ok|concern|unknown. Rein. */
function parseVerdict(text) {
  const m = [...text.matchAll(/VISUAL-VERDICT:\s*(OK|CONCERN)/gi)]
  if (m.length === 0) return 'unknown'
  return m[m.length - 1][1].toUpperCase() === 'OK' ? 'ok' : 'concern'
}

try {
  const { query } = await import('@anthropic-ai/claude-agent-sdk')
  let text = ''
  const response = query({
    prompt: once(),
    options: {
      model: 'claude-opus-4-8',
      // Reines Anschauen + Urteilen — Tools HART per Allowlist sperren (Lesson tool-gating-via-tools-not-canusetool):
      tools: [], // leere Allowlist → KEIN Tool verfügbar (Built-ins UND MCP-Tools aus .mcp.json)
      settingSources: [], // SDK-Isolation: keine Projekt-/User-Settings laden (sonst zögen .mcp.json-Server Tools rein)
      disallowedTools: ['Bash', 'Write', 'Edit', 'Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch'] // zusätzliche Schicht
    }
  })
  for await (const message of response) {
    // Assistenten-Textblöcke einsammeln (Form wie in src/main/agent.ts mapSdkMessage).
    if (message && message.type === 'assistant' && message.message && Array.isArray(message.message.content)) {
      for (const block of message.message.content) {
        if (block && block.type === 'text' && typeof block.text === 'string') text += block.text
      }
    }
  }
  text = text.trim()
  if (!text) {
    out({ verdict: 'unknown', text: '', error: 'Kein Text vom Modell.' })
    process.exit(1)
  }
  out({ verdict: parseVerdict(text), text })
  process.exit(0)
} catch (e) {
  out({ verdict: 'unknown', text: '', error: 'Vision-Aufruf fehlgeschlagen: ' + (e instanceof Error ? e.message : String(e)) })
  process.exit(1)
}
