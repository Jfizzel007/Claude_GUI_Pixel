// FP.3: In-process-MCP „steer" für den AUTONOMEN Builder. Er darf das VERIFIKATIONS-GATE dieses Projekts
// im aktuellen Worktree AUSFÜHREN (`run_gate`) → Selbst-Verifikation + Selbstkorrektur im Loop, OHNE offenes
// Shell. SICHERHEIT: der Befehl (projekt-aufgelöster Gate-Befehl) UND der Ort (Worktree) sind per Closure
// FIXIERT — das Modell liefert KEINE Argumente, kann also keinen anderen Befehl/Ort wählen. Bash bleibt für
// den Builder gesperrt (BUILDER_DISABLED). SDK + zod sind ESM-only → dynamischer import() (kein require).
import * as selfsteer from './selfsteer'

/** Tool-IDs (Auto-Erlauben/Schalter analog gehirn/pixellab). */
export const STEER_TOOL_IDS = ['mcp__steer__run_gate', 'mcp__steer__run_probe']

/** Ausgabe kappen — bei Fehlern stehen die relevanten Zeilen meist am ENDE → das Ende behalten. */
const OUTPUT_CAP = 8000

/** Pure: Tool-Antwort aus dem Gate-Ergebnis bauen (Verdikt + gekürzte Ausgabe). Testbar ohne SDK. */
export function formatGateToolResult(r: { ok: boolean; gated: boolean; output: string }): string {
  const head = !r.gated
    ? 'Gate: KEIN automatischer Gate für dieses Projekt (kein npm-Skript / kein Custom-Befehl gesetzt) — ' +
      'das Ergebnis ist NICHT aussagekräftig; verlasse dich auf Review + sichtbaren Effekt.'
    : r.ok
      ? 'Gate: GRÜN ✓ — die Prüfung lief sauber durch.'
      : 'Gate: ROT ✗ — die Prüfung schlug fehl. Behebe die Ursache (siehe Ausgabe) und führe das Gate erneut aus.'
  const trimmed = r.output.trim()
  if (!trimmed) return head
  const capped =
    trimmed.length > OUTPUT_CAP ? `…(Anfang gekürzt)\n${trimmed.slice(-OUTPUT_CAP)}` : trimmed
  return `${head}\n\n--- Gate-Ausgabe ---\n${capped}`
}

/** Pure: Tool-Antwort aus dem Probe-Ergebnis bauen (Builder-Exec Stufe 1). Testbar ohne SDK. */
export function formatProbeToolResult(r: { ok: boolean; ran: boolean; output: string }): string {
  const head = !r.ran
    ? 'Probe: KEIN Probe-Befehl für dieses Projekt konfiguriert — du kannst dein neues Verhalten hier nicht ' +
      'ausführen; verlasse dich auf Lesen/Reasoning + Review.'
    : r.ok
      ? 'Probe: lief durch (exit 0). Lies die Ausgabe und prüfe, ob dein NEUES Verhalten wie erwartet arbeitet.'
      : 'Probe: exit ≠ 0. Lies die Ausgabe — entweder dein neuer Code hat ein Problem, oder der Probe-Befehl ' +
        'meldet einen bestehenden Daten-/Umgebungszustand. Verändert NICHTS am Gate/Apply.'
  const trimmed = r.output.trim()
  if (!trimmed) return head
  const capped = trimmed.length > OUTPUT_CAP ? `…(Anfang gekürzt)\n${trimmed.slice(-OUTPUT_CAP)}` : trimmed
  return `${head}\n\n--- Probe-Ausgabe ---\n${capped}`
}

type ToolText = { content: Array<{ type: 'text'; text: string }> }

/**
 * Baut den in-process-MCP „steer" mit genau EINEM Tool `run_gate`. `worktreeDir` + `customGate` sind FIXIERT
 * (Closure) → das Modell kann weder einen anderen Befehl noch einen anderen Ort wählen (keine Tool-Argumente).
 * Async, weil SDK + zod dynamisch importiert werden (ESM-only). Electron-frei → GUI + Headless-CLI teilen ihn.
 */
export async function createSteerMcp(opts: {
  worktreeDir: string
  customGate: string | null
  probeCommand?: string | null
}): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  return createSdkMcpServer({
    name: 'steer',
    version: '1.0.0',
    tools: [
      tool(
        'run_gate',
        'Führt das VERIFIKATIONS-GATE dieses Projekts im aktuellen Worktree aus (npm run verify/build bzw. der ' +
          'gesetzte Custom-Gate-Befehl) und gibt Verdikt + Ausgabe zurück. KEINE Argumente — Befehl und Ort sind ' +
          'fixiert. Nutze es, um deine Änderung VOR dem Abschluss zu verifizieren und bei ROT selbst zu korrigieren.',
        {},
        async (): Promise<ToolText> => {
          let output = ''
          const res = await selfsteer.runGate(opts.worktreeDir, (t) => (output += t), opts.customGate)
          return { content: [{ type: 'text', text: formatGateToolResult({ ok: res.ok, gated: res.gated, output }) }] }
        }
      ),
      tool(
        'run_probe',
        'Führt den READ-ONLY PROBE-Befehl dieses Projekts im aktuellen Worktree aus (falls gesetzt) und gibt die ' +
          'Ausgabe zurück. KEINE Argumente — Befehl und Ort sind fixiert. Nutze ihn, um dein NEU hinzugefügtes ' +
          'Verhalten empirisch zu inspizieren (das Gate prüft nur Bestehendes, nie deine neue Funktion). Verändert ' +
          'NICHTS am Gate-/Apply-Ergebnis.',
        {},
        async (): Promise<ToolText> => {
          let output = ''
          const res = await selfsteer.runProbe(opts.worktreeDir, (t) => (output += t), opts.probeCommand ?? null)
          return { content: [{ type: 'text', text: formatProbeToolResult({ ok: res.ok, ran: res.ran, output }) }] }
        }
      )
    ]
  })
}
