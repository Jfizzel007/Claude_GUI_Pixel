import { BUILTIN_TOOLS } from '../shared/agent'
import type { AgentEvent, PermissionMode, RunEffort } from '../shared/agent'
import type { CanUseTool } from '@anthropic-ai/claude-agent-sdk'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * tool_result.content ist entweder ein String oder ein Block-Array
 * (`[{type:'text',text}, {type:'image',…}, …]`) -> zu lesbarem Text reduzieren.
 * Nicht-Text-Blöcke werden als `[typ]`-Marker angedeutet (kein Roh-Dump in die UI).
 */
function resultContentToText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (!isObject(block) || typeof block['type'] !== 'string') return ''
        if (block['type'] === 'text' && typeof block['text'] === 'string') return block['text']
        return `[${block['type']}]`
      })
      .filter((part) => part !== '')
      .join('\n')
  }
  return ''
}

/**
 * Reine, quellen-neutrale Abbildung EINER SDK-Stream-Nachricht auf AgentEvents.
 * Bewusst `unknown` als Eingabe + defensives Narrowing:
 *  - entkoppelt vom (riesigen) SDK-Typgraph,
 *  - ohne SDK/Netz unit-testbar,
 *  - Robustheitsregel: unbekannte/abweichende Form -> [] (niemals Crash).
 * Lifecycle (done/error/aborted/status) erzeugt runQuery, nicht diese Funktion.
 */
export function mapSdkMessage(message: unknown): AgentEvent[] {
  if (!isObject(message) || typeof message['type'] !== 'string') return []
  const type = message['type']

  // 1) Text-Deltas streamen feingranular. Tool-Use-Deltas hier BEWUSST nicht mappen — sie kämen
  //    sonst doppelt zum vollständigen assistant-Block (der `input` dort liegt fertig geparst vor).
  if (type === 'stream_event') {
    const event = message['event']
    if (isObject(event) && event['type'] === 'content_block_delta') {
      const delta = event['delta']
      if (isObject(delta) && delta['type'] === 'text_delta' && typeof delta['text'] === 'string') {
        return [{ kind: 'text', text: delta['text'] }]
      }
    }
    return []
  }

  // 2) Vollständige Assistant-Message -> Tool-Aufrufe. Text-Blöcke hier ignorieren (schon via Deltas).
  if (type === 'assistant') {
    const inner = message['message']
    if (!isObject(inner) || !Array.isArray(inner['content'])) return []
    const events: AgentEvent[] = []
    for (const block of inner['content']) {
      if (
        isObject(block) &&
        block['type'] === 'tool_use' &&
        typeof block['id'] === 'string' &&
        typeof block['name'] === 'string'
      ) {
        const input = isObject(block['input']) ? block['input'] : {}
        events.push({ kind: 'tool_use', tool: { id: block['id'], name: block['name'], input } })
      }
    }
    return events
  }

  // 3) User-Message -> Tool-Ergebnisse (Korrelation per tool_use_id schließt den pending-Block).
  if (type === 'user') {
    const inner = message['message']
    if (!isObject(inner) || !Array.isArray(inner['content'])) return []
    const events: AgentEvent[] = []
    for (const block of inner['content']) {
      if (isObject(block) && block['type'] === 'tool_result' && typeof block['tool_use_id'] === 'string') {
        events.push({
          kind: 'tool_result',
          toolUseId: block['tool_use_id'],
          content: resultContentToText(block['content']),
          isError: block['is_error'] === true
        })
      }
    }
    return events
  }

  // 4) Verweigertes Tool (Permission-Regel / dontAsk) -> schließt den pending-Block als Fehler,
  //    statt ihn hängen zu lassen (Robustheitsregel agent-event-mapping.md).
  if (
    type === 'system' &&
    message['subtype'] === 'permission_denied' &&
    typeof message['tool_use_id'] === 'string'
  ) {
    const reason = typeof message['message'] === 'string' ? message['message'] : 'Tool verweigert.'
    return [{ kind: 'tool_result', toolUseId: message['tool_use_id'], content: reason, isError: true }]
  }

  // 4b) init-Message → verfügbare Slash-Befehle des aktuellen Ordners (Command-Sichtbarkeit im Composer).
  //     Defensiv: fehlend/malformt → kein Event (nie Crash, Liste bleibt einfach leer).
  if (type === 'system' && message['subtype'] === 'init' && Array.isArray(message['slash_commands'])) {
    const commands = message['slash_commands'].filter((c): c is string => typeof c === 'string' && c !== '')
    return commands.length > 0 ? [{ kind: 'commands', commands }] : []
  }

  // 5) 7.30a: finale `result`-Message trägt den Token-/Kosten-Verbrauch des Turns (`usage` + `total_cost_usd`).
  //    Ein Event je Turn — defensiv gelesen (Erfolg UND Fehler kosten Tokens; fehlende Felder → 0).
  if (type === 'result') {
    const u = isObject(message['usage']) ? message['usage'] : {}
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    return [
      {
        kind: 'usage',
        usage: {
          inputTokens: num(u['input_tokens']),
          outputTokens: num(u['output_tokens']),
          costUsd: num(message['total_cost_usd'])
        }
      }
    ]
  }

  return []
}

export interface RunQueryOptions {
  onEvent: (event: AgentEvent) => void
  abortController: AbortController
  cwd: string
  permissionMode: PermissionMode
  // Permission-Callback: entscheidet pro (nicht vorab erlaubtem) Tool allow/deny. Im 'default'-Modus
  // für Write/Edit aufgerufen; Lese-Tools (allowedTools) überspringen ihn. Geliefert von ipc.ts.
  canUseTool: CanUseTool
  // 3.1: in der Werkzeuge-Ansicht deaktivierte Tool-IDs. Werden komplett aus tools/allowedTools
  // entfernt -> modus-unabhängig gesperrt (das SDK bietet sie dem Modell gar nicht erst an).
  disabledTools: readonly string[]
  // 3.x: optional ausgewählter Agent (Dashboard). Sein System-Prompt (Markdown-Body ohne Frontmatter)
  // wird an den `claude_code`-Preset ANGEHÄNGT (Tool-Use etc. bleiben), sein Modell überschreibt das
  // Default. Undefined = normaler Claude.
  agent?: { systemPrompt: string; model?: string }
  // 3.x: per-Nachricht-Regler (Dashboard). model = SDK-Modell-ID (Agent-Modell hat Vorrang);
  // thinking true→adaptiv / false→aus / undefined→SDK-Default; effort = Denk-/Intelligenz-Stufe.
  model?: string
  thinking?: boolean
  effort?: RunEffort
  // G4: zentraler Selbst-Kern (app-brain/core.md), wird IMMER an den System-Prompt angehängt
  // (geschichtet VOR einem evtl. gewählten Agenten). Leer/undefined = nichts anhängen.
  appBrainCore?: string
  // In-process-MCP-Server (z. B. pixellab-Tools), die der Agent aufrufen kann. Vom ipc.ts gebaut.
  mcpServers?: Record<string, unknown>
  // 7.10: SDK-`session_id` einer fortzusetzenden Unterhaltung (Multi-Turn). Lädt CLI-seitig den
  // bisherigen Verlauf (`~/.claude/projects/…/<id>.jsonl`). Undefined = neue Unterhaltung.
  resume?: string
  // Meilenstein „Dashboard-Chat = vollwertige Claude-Code-Oberfläche": vom Menschen freigeschaltete
  // Skills (Werkzeuge-Ansicht, opt-in). Nicht-leer → SDK-`skills`-Allowlist + `Skill`-Tool verfügbar
  // (+ Härtung: inline-Shell in Skill-Markdown deaktiviert). Leer/undefined = exakt bisheriges Verhalten.
  skills?: readonly string[]
  // SICHERHEIT (Live-Befund 2026-07-06): welche Datei-Settings die Engine laden darf. `[]` = SDK-Isolation
  // → KEINE `.claude/settings*.json`-`permissions.allow`-Regeln → sie können `canUseTool` nicht mehr umgehen
  // (der Chat-Agent nutzt das, damit unsere App-Nachfrage die ALLEINIGE Bash-Instanz ist). undefined = SDK-
  // Default (alle Quellen — inkl. CLAUDE.md UND fremder Bash-Allowlists). Skills hängen NICHT hieran.
  settingSources?: readonly ('user' | 'project' | 'local')[]
}

// SICHERHEIT (Reviewer-Befund zum settingSources-Fix): `settingSources: []` wirft ALLE Datei-Settings weg —
// also auch die `permissions.deny`-Schutzregeln (`.env`/secrets nie lesen, kein Force-Push). Diese bringen
// wir über den `settings`-Flag-Layer zurück, der UNABHÄNGIG von settingSources gilt und immer greift (deny
// schlägt allow UND `allowedTools`, deshalb blockt es auch das sonst auto-erlaubte `Read`). WICHTIG: nur
// `deny` (restriktiv) — keine `allow`, sonst holten wir die Bypass-Regeln zurück. Gilt, sobald isoliert wird.
export const ISOLATION_DENY_RULES: readonly string[] = [
  'Read(.env*)',
  'Read(**/.env*)',
  'Read(**/secrets/**)',
  'Read(.mcp.json)',
  'Bash(git push --force*)',
  'Bash(git push -f*)'
]

// Lese-Tools laufen ohne Nachfrage (in allowedTools -> kein canUseTool-Aufruf). Aus dem zentralen
// Katalog (shared) abgeleitet, damit Werkzeuge-Ansicht und Enforcement nie auseinanderlaufen.
const READ_ONLY_TOOLS = BUILTIN_TOOLS.filter((tool) => tool.readOnly).map((tool) => tool.id)
// 1.4: mutierende Tools (Write/Edit) sind verfügbar, aber NICHT vorab erlaubt -> Permission-Flow.
const ALL_TOOLS = BUILTIN_TOOLS.map((tool) => tool.id)

export interface ToolPermissionOptions {
  tools: string[]
  allowedTools: string[]
  permissionMode: PermissionMode
  allowDangerouslySkipPermissions?: boolean
}

/**
 * Self-Healing-Resume (Live-Bug 2026-07-03): Ein Turn, der als LOKALER Slash-Befehl bypassed wurde
 * (z. B. getipptes `/dream` im falschen Ordner), liefert eine `session_id`, zu der die CLI NIE eine
 * Konversation schreibt → jedes spätere `resume` scheitert hart mit „No conversation found" und die
 * Chat-Session ist dauerhaft vergiftet. Reine Entscheidung: Frisch (ohne resume) neu senden GENAU dann,
 * wenn (a) mit resume gesendet wurde, (b) noch KEIN Inhalt geflossen ist (Fehler kommt beim Start) und
 * (c) die Meldung das Stale-Resume-Muster trägt. Alles andere bleibt ein echter Fehler.
 */
export function shouldRetryFresh(opts: { resumed: boolean; sawContent: boolean; message: string }): boolean {
  return opts.resumed && !opts.sawContent && /no conversation found with session id/i.test(opts.message)
}

/**
 * Reine Abbildung Permission-Modus (+ deaktivierte Tools, + freigeschaltete Skills) -> SDK-Tool-/
 * Permission-Optionen (ohne SDK/Netz testbar).
 * - `tools` = alle (Lese + Write/Edit) MINUS deaktivierte, `allowedTools` = Lese-Tools MINUS
 *   deaktivierte (überspringen den Prompt).
 * - **Deaktivierte Tools fliegen aus BEIDEN Listen** -> das SDK stellt sie dem Modell gar nicht
 *   bereit, also in JEDEM Modus gesperrt (auch acceptEdits/bypass, wo `canUseTool` übersprungen
 *   wird und daher KEINE verlässliche Sperre wäre). Das ist „in der Session wirklich gesperrt".
 * - `skills` nicht-leer → das `Skill`-Tool kommt in BEIDE Listen (das Ausführen eines freigeschalteten
 *   Skills lädt nur dessen Instruktionen — prompt-frei; alles, was der Skill dann TUT, läuft weiter
 *   durch die normalen Tool-Gates: Write/Edit/Bash fragen im default-Modus). Leer → kein Skill-Tool
 *   (exakt bisheriges Verhalten; Skills sind dann strukturell unbenutzbar, nicht nur versteckt).
 * - `bypassPermissions` verlangt zusätzlich `allowDangerouslySkipPermissions: true` (sdk.d.ts:1720)
 *   — die UI lässt diesen Modus nur nach einem Warn-Dialog zu.
 */
export function buildToolOptions(
  mode: PermissionMode,
  disabledTools: readonly string[] = [],
  skills: readonly string[] = []
): ToolPermissionOptions {
  const off = new Set(disabledTools)
  const skillTool = skills.length > 0 ? ['Skill'] : []
  const options: ToolPermissionOptions = {
    tools: [...ALL_TOOLS.filter((tool) => !off.has(tool)), ...skillTool],
    allowedTools: [...READ_ONLY_TOOLS.filter((tool) => !off.has(tool)), ...skillTool],
    permissionMode: mode
  }
  if (mode === 'bypassPermissions') options.allowDangerouslySkipPermissions = true
  return options
}

/**
 * Führt eine Claude-Query aus und streamt normalisierte Events an onEvent.
 * Das SDK ist ESM-only -> dynamischer import() aus dem CJS-Hauptprozess (kein require).
 * Auth: Max-Abo (ANTHROPIC_API_KEY wird beim App-Start entfernt).
 *
 * Permissions (1.4): `permissionMode` + `canUseTool` steuern, ob vor mutierenden Tools (Write/Edit)
 * gefragt wird; Lese-Tools laufen über `allowedTools` ohne Prompt. Der `canUseTool`-Callback (aus
 * ipc.ts) darf nie hängen bleiben -> er löst bei Abbruch/Session-Ende auf deny auf.
 */
export async function runQuery(prompt: string, options: RunQueryOptions): Promise<void> {
  const { onEvent, abortController, cwd, permissionMode, canUseTool, disabledTools, agent } = options
  const { query } = await import('@anthropic-ai/claude-agent-sdk')

  // Modell: Agent-Modell hat Vorrang vor der Dashboard-Auswahl.
  const model = agent?.model ?? options.model
  // System-Prompt-Append: zentraler Selbst-Kern (immer) VOR dem Agenten-Prompt (falls gewählt).
  const appends = [options.appBrainCore?.trim(), agent?.systemPrompt?.trim()].filter(
    (s): s is string => Boolean(s)
  )
  onEvent({ kind: 'status', status: 'thinking' })
  try {
    const response = query({
      prompt,
      options: {
        cwd,
        abortController,
        includePartialMessages: true,
        canUseTool,
        ...buildToolOptions(permissionMode, disabledTools, options.skills ?? []),
        // Skills (opt-in Allowlist aus der Werkzeuge-Ansicht): nur die freigeschalteten Namen laden;
        // Härtung: inline-Shell-Ausführung in Skill-/Command-Markdown aus (managedSettings ist der
        // Embedding-Kanal des SDK; wird der Schlüssel dort gefiltert, bleibt die Allowlist die Leitplanke).
        ...(options.skills && options.skills.length > 0
          ? { skills: [...options.skills], managedSettings: { disableSkillShellExecution: true } }
          : {}),
        // Selbst-Kern (immer) + ggf. Agent-Instruktionen an den claude_code-Preset anhängen.
        ...(appends.length > 0
          ? {
              systemPrompt: {
                type: 'preset' as const,
                preset: 'claude_code' as const,
                append: appends.join('\n\n---\n\n')
              }
            }
          : {}),
        ...(model ? { model } : {}),
        ...(options.resume ? { resume: options.resume } : {}),
        // SICHERHEIT: gesetzt (auch `[]`!) → Engine lädt nur diese Settings-Quellen. `[]` schaltet die
        // fremden `permissions.allow`-Regeln ab → canUseTool ist die alleinige Instanz für die gated Tools.
        // `!== undefined`, damit das leere Array NICHT verschluckt wird. UND: die Schutz-`deny`-Regeln über
        // den unabhängigen `settings`-Flag-Layer zurückholen (sonst wären .env/secrets über auto-Read frei).
        ...(options.settingSources !== undefined
          ? {
              settingSources: [...options.settingSources],
              settings: { permissions: { deny: [...ISOLATION_DENY_RULES] } }
            }
          : {}),
        ...(options.mcpServers ? { mcpServers: options.mcpServers as never } : {}),
        // thinking: true→adaptiv, false→aus, undefined→SDK-Default (nicht setzen).
        ...(options.thinking === true
          ? { thinking: { type: 'adaptive' as const } }
          : options.thinking === false
            ? { thinking: { type: 'disabled' as const } }
            : {}),
        ...(options.effort ? { effort: options.effort } : {})
      }
    })
    // 7.10: erste gesehene `session_id` an den Renderer melden (für Multi-Turn-`resume` + Persistenz).
    // Jede SDK-Nachricht trägt sie; früh emittiert, damit Resume auch nach Abbruch möglich ist.
    let seenSession = ''
    for await (const message of response) {
      if (isObject(message)) {
        const sid = message['session_id']
        if (typeof sid === 'string' && sid && sid !== seenSession) {
          seenSession = sid
          onEvent({ kind: 'session', sessionId: sid })
        }
      }
      for (const event of mapSdkMessage(message)) onEvent(event)
    }
    onEvent({ kind: 'done' })
  } catch (error) {
    if (abortController.signal.aborted) {
      onEvent({ kind: 'aborted' })
    } else {
      onEvent({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    onEvent({ kind: 'status', status: 'idle' })
  }
}
