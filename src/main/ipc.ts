import * as fs from 'fs'
import * as path from 'path'
import { spawn } from 'child_process'
import chokidar from 'chokidar'
import { app, dialog, ipcMain, shell } from 'electron'
import type { BrowserWindow } from 'electron'
import { BUILTIN_TOOLS, IPC, EMPTY_USAGE, addUsage } from '../shared/agent'
import {
  buildFailNote,
  buildLessonDoc,
  buildWritebackStub,
  globalLessonRelPath,
  parseBrainIndexEntries,
  parseLessonCandidates,
  writebackStubPath,
  resolveNonClobberRel,
  computeBrainHealth,
  composeBrainContext,
  INDEX_MAX_CHARS
} from './brain'
import type { WritebackStub, BrainLayer } from './brain'
import { promoteIndexLine, parseCandidate, promoteBudget, isValidCandidatePath } from './promote'
import type { PromoteCandidate, PromoteApplyInput, PromoteApplyResult } from '../shared/agent'
import * as brainfs from './brain-fs'
import { readSelfsteerRuns, openAutoRunAudit } from './selfsteer-runs-fs'
import { buildOnboardingStatus, gitignoreCoversEnv, vaultIndexStub, planStub } from './onboarding'
import { buildRunRecapFacts, sortReviewQueue } from '../shared/selfsteer-runs'
import type { ReviewQueueEntry, RunSummary } from '../shared/selfsteer-runs'
import type {
  AdviseResult,
  AgentEvent,
  ApplyResultMsg,
  AutoGoalRecord,
  AutoSessionResult,
  ScheduleConfig,
  OnboardingStatus,
  OnboardingResult,
  CatalogEntry,
  ChatSession,
  ChatSessionMeta,
  ChooseFolderResult,
  LessonCandidate,
  LessonSaveResult,
  GitChangesResult,
  GateResult,
  LoopResult,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  PlanResult,
  ReviewResult,
  SelfSteerEvent,
  SelfSteerHistoryEntry,
  SessionUsage,
  SelfSteerStartResult,
  SelfSteerStepRecord,
  SelfSteerTarget,
  SelfSteerPreview,
  SendOptions,
  SendResult,
  ToolInfo,
  TrainingEvent,
  TrainingStartResult,
  UndoResult,
  VaultFile,
  VaultGraphData,
  VaultReadResult,
  VaultWriteResult
} from '../shared/agent'
import type { CanUseTool, PermissionResult } from '@anthropic-ai/claude-agent-sdk'
import { runQuery, shouldRetryFresh } from './agent'
import { listAgents, listCommandNames, listSkills, loadAgentDefinition, orderCommands } from './catalog'
import { readTodos, writeTodos, readNote, writeNote } from './notes'
import { buildVaultGraph, listMarkdownFiles, parseTitle, readVaultFile, writeVaultFile } from './vault'
import { listSessions, loadSession, saveSession, deleteSession } from './sessions'
import { isGitRepo, changedFiles, fileDiff, discardFile } from './gitwork'
import * as selfsteer from './selfsteer'
import * as mission from './mission'
import { BUILDER_DISABLED, READ_ONLY_DISABLED, runAgenticLoop } from './selfsteer-agentic'
import { createSteerMcp } from './steer-tools'
import {
  crossCheckSystem,
  crossCheckTurnPrompt,
  crossCheckPromptSynth,
  crossCheckTranscriptLine,
  clampRounds,
  crossCheckConvergenceSystem,
  crossCheckConvergencePrompt,
  crossCheckClosingPrompt,
  parseConvergence,
  crossCheckFactCheckSystem,
  crossCheckFactCheckPrompt,
  type CrossCheckSpeaker
} from '../shared/crosscheck'
import { log } from './logger'
import { createVaultWatcher } from './vault-watcher'
import {
  listTrainingSpecialists,
  readProgress,
  readRequest,
  writeRequest,
  parseSpec,
  parseScore,
  appendRun,
  writeProgress,
  appendBrain,
  setRequestStatus
} from './training'
import { generatePixflux, getBalance, isPixellabSpritePath, pngToDataUrl, readPixelLabKey, clampSize } from './pixellab'
import { createPixellabMcp, PIXELLAB_TOOL_IDS, PIXELLAB_TOOL_CATALOG } from './pixellab-tools'
import { createGehirnMcp, writeGlobalLesson, GEHIRN_TOOL_IDS, GEHIRN_TOOL_CATALOG } from './gehirn-tools'
import { createCodemapMcp, CODEMAP_TOOL_IDS, CODEMAP_TOOL_CATALOG } from './codemap-tools'
import { bashSessionKey, classifyInProcessTool, sessionAllowCovers } from './tool-permission'
import { createMeasureMcp, MEASURE_TOOL_IDS, MEASURE_TOOL_CATALOG } from './measure-tools'
import { buildFrictionStub, frictionStubPath, frictionHasContent, buildAutoErrorFriction } from './friction'
import type { FrictionCapture, FrictionCaptureResult } from '../shared/agent'
import type { BgJobStatus, BrainEntry, BrainHealth, BrainHealthReport, PixelLabExportResult, PixelLabStatus, TodoItem, TrainingProgress, TrainingRequest, TrainingSpecialist, VaultChange } from '../shared/agent'

// 1.1: genau eine aktive Query. `stopped` entkoppelt die UI-Reaktion von der (trägen)
// SDK-Abwicklung: nach Stop werden gepufferte Events verworfen und der Slot sofort freigegeben.
interface Session {
  abort: AbortController
  stopped: boolean
}

// 7.29a: ZWEI Slots statt einem Singleton. Der interaktive Chat-Turn (`chatJob`) läuft UNABHÄNGIG von EINEM
// Hintergrund-/Hilfslauf (`bgJob`: Self-Steering / Training / Recap / Lessons / Advise / Planner). So blockiert
// ein langer Hintergrund-Job den Chat NICHT mehr (und umgekehrt); pro Slot bleibt es bei max. EINEM gleichzeitig
// (Worktree-Exklusivität + 7.15-Zustandsautomat bleiben das Sicherheitsnetz für Self-Steering).
let chatJob: Session | null = null
let bgJob: Session | null = null
// G5.2: läuft eine autonome Auto-Session (mehrere Ziele nacheinander)? Hält den bgJob-Slot durchgehend; diese
// Sperre schließt zusätzlich die kurze idle-Lücke zwischen zwei Zielen (manuelle Starts → busy bis Session-Ende).
let autoSession: Session | null = null

// 1.3: Arbeitsordner — Startwert ist der Home-Ordner des Benutzers.
let currentCwd = app.getPath('home')

// 7.25b/2: Basis-Kandidaten, in denen das GUI sein `app-brain/` + `vault/` sucht (dev: Repo-Wurzel via
// getAppPath/__dirname; paketiert/Fallback: process.cwd()). Die eigentlichen FS-Reader leben electron-frei
// in brain-fs.ts (dieselbe Wahrheit fürs Headless-CLI); diese Wrapper reichen nur Electron-Pfade hinein.
function brainRoots(): string[] {
  return [app.getAppPath(), path.join(__dirname, '..', '..'), process.cwd()]
}

// G4: zentraler Selbst-Kern (app-brain/core.md). IMMER an Dashboard-Anfragen angehängt.
function readAppBrainCore(): string {
  return brainfs.readAppBrainCore(brainRoots())
}

// 7.22: Schreibziel für globale Lessons (`merke_global`) = app-brain/lessons; null → Tool nicht eingehängt.
function appBrainLessonsDir(): string | null {
  return brainfs.appBrainLessonsDir(brainRoots())
}

// 7.7/7.19/7.20/7.21: Gehirn-Kontext = Selbst-Kern (immer) + GLOBAL + PROJEKT (cwd-eigenes Gehirn).
// `cwd` parametrisiert → der Self-Steering-Reviewer bekommt den Kontext des WORKTREES (Diff gegen Fehler).
function readBrainContext(
  cwd: string = getCurrentCwd(),
  query?: string,
  audience: 'chat' | 'autonomous' = 'chat'
): string {
  return brainfs.readBrainContext(cwd, app.getPath('home'), brainRoots(), query, audience)
}

// Chat-Kontext = Gehirn + CLAUDE.md des cwd. Der Chat läuft mit `settingSources: []` (Sicherheit — s. u.),
// wodurch die Engine die CLAUDE.md NICHT mehr automatisch lädt → wir hängen sie selbst an (ohne die
// fremden Permission-Regeln mitzuladen). Nur der Chat/Cross-Check nutzt das; die autonomen Pfade nicht.
function readChatBrainContext(cwd: string, query?: string): string {
  const brain = readBrainContext(cwd, query)
  const claudeMd = brainfs.readProjectClaudeMd(cwd)
  if (!claudeMd) return brain
  return brain ? `${brain}\n\n---\n\n${claudeMd}` : claudeMd
}
// SICHERHEIT (Live-Befund 2026-07-06): Der Chat-Agent lädt KEINE Datei-Settings. Ohne das würden die über
// die Zeit angesammelten `.claude/settings*.json`-`permissions.allow`-Regeln (Ordner + `~/.claude`) Bash-
// Befehle in der Engine erlauben, BEVOR unser `canUseTool` gefragt wird → unsere App-Nachfrage wäre teils
// wirkungslos (belegt: `python --version` lief ohne Prompt, `&&` rutschte durch). `[]` macht canUseTool zur
// alleinigen Instanz für die GATED Tools (Bash/Write/Edit). Die Secret-/Force-Push-`deny`-Regeln, die dabei
// auch verloren gingen, holt runQuery über den `settings`-Flag-Layer zurück (ISOLATION_DENY_RULES) — die
// schützen auch das auto-erlaubte `Read`. CLAUDE.md wird per readChatBrainContext kompensiert; Skills
// hängen nicht an settingSources.
const CHAT_SETTING_SOURCES: readonly ('user' | 'project' | 'local')[] = []

// 7.8 (Auto-Write-back): Wurzel des EIGENEN App-Vault (<repo>/vault), unabhängig von index.md. '' = keiner.
function appVaultRoot(): string {
  return brainfs.appVaultRoot(brainRoots())
}

// 7.8: Schreibt einen kuratierbaren Stub (Self-Steering-/Trainings-Lauf) nach vault/daily/. Best-effort +
// vollständig fehlerrobust: ein fehlender Vault oder Schreibfehler darf den aufrufenden Lauf NIE stören
// (alles in try/catch, Rückgabe void). Datums-/lauf-gestempelter Dateiname → kein Clobber. writeVaultFile
// ist pfadsicher (innerhalb Wurzel + .md). Erscheint live im Gehirn-Tab, wenn der App-Vault offen ist.
function writeBrainStub(s: Omit<WritebackStub, 'when'>): void {
  try {
    const root = appVaultRoot()
    if (!root) return
    const when = new Date().toISOString()
    const stamp = Date.now().toString(36)
    writeVaultFile(root, writebackStubPath(s.kind, s.title, when, stamp), buildWritebackStub({ ...s, when }))
  } catch {
    // Write-back ist optional — Fehler hier bleiben ohne Wirkung auf den Lauf.
  }
}

// G5: Wurzel des EIGENEN App-Repos (für Self-Steering); muss package.json + .git haben. '' → null.
function appRepoRoot(): string | null {
  return brainfs.appRepoRoot(brainRoots())
}

// 7.23: Ziel-Repo eines Self-Steering-Laufs = das Git-Repo des GEWÄHLTEN Ordners (cwd); liegt der cwd in
// keinem Git-Repo, Fallback auf das GUI-Repo (= bisheriges Selbst-Steering). So baut die GUI jedes Projekt um,
// auf das man sie richtet. Das Repo wird bei Start in selfSteer.repo eingefroren → alle Folge-Schritte ziehen es.
function targetRepo(): string | null {
  return selfsteer.repoToplevel(getCurrentCwd()) ?? appRepoRoot()
}

// G5: aktiver Self-Steering-Lauf (ein Worktree zur Zeit). null = keiner. Hält die Lauf-DATEN.
let selfSteer: {
  repo: string
  dir: string
  branch: string
  task: string
  verdict?: 'pass' | 'fail' | 'unknown' // G5.2: Reviewer-Urteil (advisory)
  gateOk?: boolean // G5.2: letztes Gate-Ergebnis (für Verlauf-Outcome 'gatefail')
  steps?: number // G5.4: Anzahl Schritte, wenn dieser Lauf ein Mehrschritt-Loop war
  perStep?: SelfSteerStepRecord[] // 7.17 Audit: Schritt-für-Schritt-Ergebnis (Mehrschritt-Loop)
  stoppedReason?: string // 7.17 Audit: warum der Lauf endete
  baseBranch?: string // 7.23: Basis-Branch des Ziel-Repos (main/master/…) für Diff/Merge
  gated?: boolean // 7.23: lief ein echtes Gate (verify/build)? false → kein Auto-Apply
  usage?: SessionUsage // FP.8: Token-/Kosten-Verbrauch dieses Laufs (über sendSelfSteer aufsummiert)
  reviewNote?: string // letzter vollständiger Reviewer-Text des Laufs (für Audit/Anzeige)
} | null = null

// 7.15: expliziter Zustandsautomat des Self-Steering-LEBENSZYKLUS — getrennt von den Lauf-Daten oben.
// Verhindert überlappende Start-/Apply-Aufrufe (ungültige Übergänge werden abgelehnt).
// Invariante: selfSteer != null  ⟺  steerPhase != 'idle'.
let steerPhase: selfsteer.SteerPhase = 'idle'
/** Übergang anwenden; false = ungültig im aktuellen Zustand (Aufrufer lehnt die Operation ab). */
function steerDispatch(ev: selfsteer.SteerEvent): boolean {
  const next = selfsteer.steerTransition(steerPhase, ev)
  if (next === null) return false
  steerPhase = next
  return true
}

// 4.1: Vault-Wurzel — wird persistent in userData/vault-path.txt gespeichert.
let currentVault = ''

// 4.2: Aktiver Vault-Dateiwatcher — wird beim Vault-Wechsel neu gestartet.
let vaultWatcher: { close: () => Promise<void> } | null = null

// 6.3: Training-Watcher — überwacht ~/.claude/training/ auf Änderungen.
let trainingWatcher: { close: () => Promise<void> } | null = null

/** Aktueller Arbeitsordner — auch das eingebettete Terminal (1.5) startet hier. */
export function getCurrentCwd(): string {
  return currentCwd
}

// 1.4: Permission-Modus der Session. Gilt pro Query (Umschalten wirkt ab der nächsten Anfrage).
let currentMode: PermissionMode = 'default'
// 3.1: in der Werkzeuge-Ansicht deaktivierte Tool-IDs. Quelle der Wahrheit; wird bei jedem
// runQuery-Start gelesen (Änderungen gelten ab der nächsten Anfrage). buildToolOptions entfernt sie
// aus tools/allowedTools -> in jedem Permission-Modus wirklich gesperrt.
// 7.11: `Bash` startet bewusst DEAKTIVIERT (mächtigstes Werkzeug — opt-in über die Werkzeuge-Ansicht).
const disabledTools = new Set<string>(['Bash'])
// 7.25b/2: Read-only- + Builder-Tool-Gating leben jetzt in selfsteer-agentic.ts (EINE Quelle für GUI + CLI).
// Offene Permission-Anfragen: id -> Auflöser. Wird vom Renderer (permission:respond) gesetzt oder
// beim Abbruch auf deny aufgelöst -> ein Tool-Prompt bleibt nie hängen (stop-abort-Lesson).
const pendingPermissions = new Map<string, (decision: PermissionDecision) => void>()
let permissionSeq = 0
// Bash-Session-Allowlist: vom Nutzer per „<exe> immer erlauben" freigegebene erste Tokens (z. B. „python").
// In-memory, gilt bis zum App-Neustart; greift NUR für einfache Befehle ohne Metazeichen (tool-permission.ts).
const sessionBashAllow = new Set<string>()
// Meilenstein „Dashboard-Chat = vollwertige Claude-Code-Oberfläche": vom Menschen freigeschaltete Skills
// (Werkzeuge-Ansicht). Opt-in wie Bash: Standard LEER = kein Skill-Tool, exakt bisheriges Verhalten.
// Bewusst KEIN `skills:'all'` — kuratierte Allowlist, kein offenes Tor (Verbesserungen.md, Meilenstein-Backlog).
const enabledSkills = new Set<string>()

/** Registriert alle IPC-Handler für Chat, Self-Steering, Training und Vault am gegebenen BrowserWindow. */
export function registerAgentIpc(window: BrowserWindow): void {
  // Command-Sichtbarkeit: letzte init-Befehlsliste des AKTUELLEN Ordners (Built-ins + was die CLI meldet).
  // Seed-Events (leer) fallen auf diesen Cache zurück, damit ein Re-Seed (z. B. folder.get beim Mount)
  // die volle Liste nie auf „nur eigene" zurückstutzt. Ordnerwechsel resettet (alte Liste wäre stale).
  let lastInitCommands: string[] = []
  const sendEvent = (event: AgentEvent): void => {
    // EIGENE Befehle (.claude/commands, User+Projekt) zuerst + in die Liste gemergt (sie expandieren
    // getippt auch dann, wenn die init-Liste sie nicht führt). Zentral hier — gilt für Chat UND Cross-Check.
    if (event.kind === 'commands') {
      if (event.commands.length > 0) lastInitCommands = event.commands
      event = { kind: 'commands', commands: orderCommands(lastInitCommands, listCommandNames(app.getPath('home'), getCurrentCwd())) }
    }
    if (!window.isDestroyed()) window.webContents.send(IPC.agentEvent, event)
  }
  // 7.29b: tab-übergreifender Hintergrund-Job-Indikator — Status (Self-Steering/Training läuft) an die Shell pushen.
  const sendJobStatus = (status: BgJobStatus | null): void => {
    if (!window.isDestroyed()) window.webContents.send(IPC.jobsStatus, status)
  }
  // Bash-Session-Freigaben sichtbar machen: die aktuelle Allowlist an den Renderer pushen (nach jeder
  // Freigabe + initial). So sieht der Nutzer, welche Programme „bis Neustart" ohne Nachfrage laufen.
  const pushSessionAllow = (): void => {
    if (!window.isDestroyed()) window.webContents.send(IPC.permissionSessionAllow, [...sessionBashAllow])
  }
  // Langen Hintergrund-Job starten: Slot belegen + sichtbaren Status pushen (nur für Self-Steering/Training).
  const startBgJob = (session: Session, status: BgJobStatus): void => {
    bgJob = session
    sendJobStatus(status)
  }
  // Hintergrund-Job beenden: Slot freigeben (Identitätsvergleich) + Indikator löschen. Für Kurz-Jobs harmlos
  // (deren Status war nie gesetzt → bleibt null).
  const endBgJob = (session: Session): void => {
    if (bgJob === session) {
      bgJob = null
      sendJobStatus(null)
    }
  }

  // 4.2: Watcher neu starten, wenn sich der Vault ändert (oder initial geladen wird).
  function restartVaultWatcher(): void {
    if (vaultWatcher) {
      void vaultWatcher.close()
      vaultWatcher = null
    }
    if (currentVault) {
      vaultWatcher = createVaultWatcher(currentVault, (change: VaultChange) => {
        if (!window.isDestroyed()) window.webContents.send(IPC.vaultChanged, change)
      })
    }
  }

  // Watcher beim Fenster-Schließen beenden — kein Leak.
  window.on('closed', () => {
    void vaultWatcher?.close()
    vaultWatcher = null
    void trainingWatcher?.close()
    trainingWatcher = null
  })

  // Chat-MCP (pixellab/gehirn/codemap) bauen — geteilt von Chat-Send + Cross-Check (Key/IO bleiben im Main).
  // `signal` = Abbruch-Signal der laufenden Chat-Query → an codemap durchreichen, damit STOP das git grep-Kind killt.
  async function buildChatMcp(signal?: AbortSignal): Promise<Record<string, unknown> | undefined> {
    const ssRepo = appRepoRoot()
    const pixellabEnabled = PIXELLAB_TOOL_IDS.some((id) => !disabledTools.has(id))
    const mcpServers: Record<string, unknown> = {}
    if (ssRepo && pixellabEnabled && readPixelLabKey(ssRepo)) {
      mcpServers.pixellab = await createPixellabMcp(ssRepo)
    }
    const lessonsDir = appBrainLessonsDir()
    const gehirnEnabled = GEHIRN_TOOL_IDS.some((id) => !disabledTools.has(id))
    if (lessonsDir && gehirnEnabled) {
      // recall (Lese-Hälfte) durchsucht zusätzlich das Projekt-Gehirn: <cwd>/vault, falls vorhanden.
      const projectVault = path.join(getCurrentCwd(), 'vault')
      mcpServers.gehirn = await createGehirnMcp(lessonsDir, fs.existsSync(projectVault) ? projectVault : null)
    }
    const codemapRoot = targetRepo()
    const codemapEnabled = CODEMAP_TOOL_IDS.some((id) => !disabledTools.has(id))
    if (codemapRoot && codemapEnabled) {
      mcpServers.codemap = await createCodemapMcp({ root: codemapRoot, signal })
    }
    // measure: read-only Mess-Primitiven (file_stats/list_dir) — v. a. für den Cross-Check-Faktencheck, aber
    // harmlos+nützlich auch im normalen Chat. Wurzel = aktives Projekt. `run_probe` führt zusätzlich den vom
    // MENSCHEN gesetzten Analyse-Befehl des Projekts aus (Closure-fixiert) → Debatten können echt messen.
    const measureRoot = targetRepo()
    const measureEnabled = MEASURE_TOOL_IDS.some((id) => !disabledTools.has(id))
    if (measureRoot && measureEnabled) {
      mcpServers.measure = await createMeasureMcp({ root: measureRoot, probeCommand: probeFor(measureRoot) })
    }
    return Object.keys(mcpServers).length > 0 ? mcpServers : undefined
  }

  // Permission-Handler für Chat-Tools — geteilt von Chat-Send + Cross-Check. In-process-MCP-Tools auto-
  // erlauben (deaktivierte sperren — MCP läuft nicht durch buildToolOptions); Write/Edit → Renderer-Prompt;
  // Abbruch → deny (nie hängend, stop-abort-Lesson).
  const makeChatCanUseTool =
    (session: Session): CanUseTool =>
    (toolName, input) =>
      new Promise<PermissionResult>((resolve) => {
        if (session.stopped || session.abort.signal.aborted) {
          resolve({ behavior: 'deny', message: 'Abgebrochen.' })
          return
        }
        // In-process-MCP: read-only (codemap/measure) auto-erlauben; schreibend/extern (gehirn:merke_global,
        // pixellab=Geld) wie Write/Edit hinter den Renderer-Prompt; deaktivierte sperren. Pure Klassifikation.
        const inProc = classifyInProcessTool(toolName, disabledTools.has(toolName))
        if (inProc === 'allow') {
          resolve({ behavior: 'allow', updatedInput: input })
          return
        }
        if (inProc === 'deny') {
          resolve({ behavior: 'deny', message: 'Werkzeug ist deaktiviert (Werkzeuge-Ansicht).' })
          return
        }
        // Bash-Session-Allowlist: vom Nutzer freigegebenes Programm + einfacher Befehl (keine Verkettungs-/
        // Umleitungs-Metazeichen) → ohne Nachfrage erlauben. Alles andere läuft in den Prompt unten.
        if (toolName === 'Bash') {
          // Diagnose (Live-Befund 2026-07-04): jede Bash-Entscheidung mit ihrer Grundlage protokollieren,
          // damit „warum fragt Befehl X, aber Y nicht" MESSBAR ist statt geraten.
          const cmd = typeof input['command'] === 'string' ? (input['command'] as string) : ''
          const covered = sessionAllowCovers(cmd, sessionBashAllow)
          log('info', 'bash:permission', { key: bashSessionKey(cmd), covered, list: [...sessionBashAllow] })
          if (covered) {
            resolve({ behavior: 'allow', updatedInput: input })
            return
          }
        }
        // inProc === 'prompt': gehirn/pixellab (aktiviert) ODER ein Built-in → weiter zum Renderer-Prompt unten.
        const id = `perm_${++permissionSeq}`
        let settled = false
        function settle(decision: PermissionDecision): void {
          if (settled) return
          settled = true
          pendingPermissions.delete(id)
          session.abort.signal.removeEventListener('abort', onAbort)
          // „Immer erlauben (bis Neustart)": ersten Token merken — künftige einfache Befehle dieses
          // Programms laufen ohne Prompt. Nur für Bash sinnvoll; danach wie 'allow' auflösen.
          if (decision === 'allowSession' && toolName === 'Bash') {
            const key = bashSessionKey(input['command'])
            if (key) {
              sessionBashAllow.add(key)
              log('info', 'bash:session-grant', { key, list: [...sessionBashAllow] })
              pushSessionAllow() // sichtbar machen: der Renderer zeigt die Freigabe sofort an
            }
          }
          // Fail-closed (Reviewer-Befund N1): NUR die bekannten Erlauben-Werte führen zu allow —
          // ein künftig neuer, hier unbehandelter Decision-Wert defaultet auf deny, nie auf allow.
          resolve(
            decision === 'allow' || decision === 'allowSession'
              ? { behavior: 'allow', updatedInput: input }
              : { behavior: 'deny', message: 'Vom Benutzer abgelehnt.' }
          )
        }
        function onAbort(): void {
          settle('deny')
        }
        pendingPermissions.set(id, settle)
        session.abort.signal.addEventListener('abort', onAbort)
        if (!window.isDestroyed()) {
          // sessionKey: der UI anbieten, dieses Programm für die App-Laufzeit freizugeben (nur Bash).
          const sessionKey = toolName === 'Bash' ? bashSessionKey(input['command']) : ''
          const request: PermissionRequest = { id, toolName, input, ...(sessionKey ? { sessionKey } : {}) }
          window.webContents.send(IPC.permissionRequest, request)
        }
      })

  ipcMain.handle(IPC.agentSend, async (_event, prompt: unknown, opts: unknown): Promise<SendResult> => {
    if (typeof prompt !== 'string' || prompt.trim() === '') {
      return { status: 'error', error: 'Leerer Prompt.' }
    }
    // 3.x: per-Nachricht-Optionen (Agent + Modell/Thinking/Effort) defensiv lesen.
    const o: SendOptions = opts && typeof opts === 'object' ? (opts as SendOptions) : {}
    let agentDef: { systemPrompt: string; model?: string } | undefined
    if (typeof o.agentName === 'string' && o.agentName.trim() !== '') {
      const def = loadAgentDefinition(app.getPath('home'), getCurrentCwd(), o.agentName)
      if (def) agentDef = def
    }
    // Bild-Anhänge an den Prompt hängen (der Agent sieht sie per Read/Vision).
    const attachments = Array.isArray(o.attachments)
      ? o.attachments.filter((s): s is string => typeof s === 'string' && s.trim() !== '')
      : []
    const fullPrompt =
      attachments.length > 0
        ? `${prompt}\n\n[Angehängte Bilder — sieh sie dir mit dem Read-Tool an]:\n${attachments
            .map((p) => `- ${p}`)
            .join('\n')}`
        : prompt
    if (chatJob) {
      return { status: 'busy' }
    }
    // Session ZUERST (Slot belegen, Race-frei) → dann MCP bauen, damit codemap das Abbruch-Signal bekommt.
    const session: Session = { abort: new AbortController(), stopped: false }
    chatJob = session

    let result: SendResult = { status: 'done' }
    // Self-Healing-Resume: scheitert der Start an einer verwaisten resume-id („No conversation found",
    // z. B. nach einem bypassten Slash-Turn), den Fehler SCHLUCKEN und einmal frisch (ohne resume) senden.
    const resumeId = typeof o.resumeSessionId === 'string' && o.resumeSessionId ? o.resumeSessionId : undefined
    let allowStaleRetry = Boolean(resumeId) // nur der ERSTE Versuch darf heilen (kein Retry-Loop)
    let sawContent = false
    let staleResume = false
    const onEvent = (event: AgentEvent): void => {
      // Nach Stop nichts mehr an die UI weiterleiten -> der Abbruch wirkt sofort, auch wenn der
      // SDK-Subprozess noch ein paar gepufferte Tokens nachliefert.
      if (session.stopped) return
      if (event.kind === 'text' || event.kind === 'tool_use') sawContent = true
      if (
        event.kind === 'error' &&
        allowStaleRetry &&
        shouldRetryFresh({ resumed: true, sawContent, message: event.message })
      ) {
        staleResume = true
        log('warn', 'agent:resume-stale', { resumeId }) // geheilt, kein Fehler + keine Friction
        return
      }
      if (event.kind === 'error') {
        result = { status: 'error', error: event.message }
        log('error', 'agent:error', { message: event.message }) // 7.31a: Chat-Fehler ins Diagnose-Log
        captureErrorFriction(prompt, event.message) // Auto-Friction (error-only): rohen Kandidaten festhalten
      }
      sendEvent(event)
    }

    // Permission-Handler (geteilt mit Cross-Check): MCP auto-erlaubt, Write/Edit → Renderer-Prompt, Abbruch → deny.
    const canUseTool = makeChatCanUseTool(session)

    try {
      // In-process-MCP INNERHALB des try bauen → wirft ein dyn. Import, gibt der finally den Slot wieder frei
      // (sonst dauerhaft „busy"; Lesson slot-aufteilen-konsumenten-pruefen). deaktivierte gar nicht anbieten.
      const mcpServersOpt = await buildChatMcp(session.abort.signal)
      // Skills: nur freigeschaltete UND aktuell existierende (cwd-Wechsel kann Projekt-Skills entfernen).
      const knownSkillNames = enabledSkills.size > 0 ? new Set(discoverSkills().map((s) => s.name)) : null
      const activeSkills = knownSkillNames ? [...enabledSkills].filter((n) => knownSkillNames.has(n)) : []
      const queryOpts = {
        onEvent,
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: currentMode,
        canUseTool,
        disabledTools: [...disabledTools],
        agent: agentDef,
        model: typeof o.model === 'string' && o.model ? o.model : undefined,
        thinking: typeof o.thinking === 'boolean' ? o.thinking : undefined,
        effort: o.effort,
        appBrainCore: readChatBrainContext(currentCwd, fullPrompt), // Gehirn + CLAUDE.md (relevanz-gekappt)
        mcpServers: mcpServersOpt,
        skills: activeSkills.length > 0 ? activeSkills : undefined,
        settingSources: CHAT_SETTING_SOURCES // SICHERHEIT: canUseTool = alleinige Instanz (keine Settings-allow-Regeln)
      }
      // 7.10: Multi-Turn — fortzusetzende SDK-Session (ab der 2. Nachricht / beim Öffnen einer
      // gespeicherten Session). Leerer/fehlender Wert = neue Unterhaltung.
      await runQuery(fullPrompt, { ...queryOpts, resume: resumeId })
      // Self-Healing: verwaiste resume-id erkannt → GENAU EIN frischer Versuch ohne resume. Das neue
      // `session`-Event überschreibt die kaputte id im Renderer (persistiert am Turn-Ende) → geheilt.
      if (staleResume && !session.stopped) {
        allowStaleRetry = false
        result = { status: 'done' } // der frische Versuch entscheidet den Ausgang
        await runQuery(fullPrompt, queryOpts)
      }
    } finally {
      // Etwaige noch offene Permission-Prompts dieser Session schließen (deny). Greift, falls die
      // Query mit einem Fehler endete, WÄHREND ein Prompt offen war — sonst bliebe ein Map-Eintrag
      // zurück. Idempotent (bei done/Stop sind keine offen bzw. abort lief schon).
      session.abort.abort()
      // Slot nur freigeben, wenn ihn nicht bereits Stop/eine neue Query übernommen hat.
      if (chatJob === session) chatJob = null
    }
    return session.stopped ? { status: 'aborted' } : result
  })

  // Zwei-Agenten-Cross-Check: A (Vorschlag) → B (adversariale Gegenprüfung) → Synthese. Drei sequentielle
  // READ-ONLY runQuery-Runden im EINEN chatJob-Slot; jedes Event wird mit `speaker` getaggt. Pro-Runde-
  // done/aborted/session werden geschluckt → genau EIN finales done am Ende der Kette.
  ipcMain.handle(IPC.agentCrossCheck, async (_event, topic: unknown, opts: unknown): Promise<SendResult> => {
    if (typeof topic !== 'string' || topic.trim() === '') {
      return { status: 'error', error: 'Leeres Thema.' }
    }
    const o: SendOptions = opts && typeof opts === 'object' ? (opts as SendOptions) : {}
    const rounds = clampRounds(o.rounds) // Debatten-Runden (1–3): je Runde A→B, danach Synthese
    // Diversität A≠B: Modell pro Sprecher (fehlt eines → Fallback auf `model`). synth + Konvergenz-
    // Schiedsrichter bleiben neutral auf `model`. Pure String-Wahl, kein Default erzwungen (undefined = SDK-Default).
    const pickModel = (m: unknown): string | undefined => (typeof m === 'string' && m ? m : undefined)
    const modelDefault = pickModel(o.model)
    const modelFor = (sp: CrossCheckSpeaker): string | undefined =>
      sp === 'a' ? (pickModel(o.modelA) ?? modelDefault) : sp === 'b' ? (pickModel(o.modelB) ?? modelDefault) : modelDefault
    if (chatJob) {
      return { status: 'busy' }
    }
    // Session ZUERST (Slot belegen) → dann MCP bauen, damit codemap das Abbruch-Signal bekommt.
    const session: Session = { abort: new AbortController(), stopped: false }
    chatJob = session
    // Wirft der MCP-Bau (dyn. Import), den Slot SOFORT freigeben — sonst bliebe der Chat dauerhaft „busy"
    // (Lesson slot-aufteilen-konsumenten-pruefen). runTurn unten nutzt mcpServersOpt aus diesem Scope.
    let mcpServersOpt: Record<string, unknown> | undefined
    try {
      mcpServersOpt = await buildChatMcp(session.abort.signal)
    } catch (e) {
      if (chatJob === session) chatJob = null
      session.abort.abort()
      return { status: 'error', error: 'MCP-Init fehlgeschlagen: ' + (e instanceof Error ? e.message : String(e)) }
    }
    const canUseTool = makeChatCanUseTool(session)
    let result: SendResult = { status: 'done' }
    let errored = false // bricht die Kette ab, wenn eine Runde fehlschlägt (wird in onEvent gesetzt)

    // Eine Diskussions-Runde: Text sammeln + jedes Event mit `speaker` taggen; Runden-Grenzen schlucken.
    const runTurn = async (speaker: CrossCheckSpeaker, system: string, prompt: string): Promise<string> => {
      let captured = ''
      await runQuery(prompt, {
        onEvent: (event: AgentEvent): void => {
          if (session.stopped) return
          if (event.kind === 'error') {
            result = { status: 'error', error: event.message }
            errored = true
            log('error', 'agent:cross-check:error', { message: event.message })
            captureErrorFriction(topic, event.message) // Auto-Friction (error-only) auch im Cross-Check
            sendEvent(event) // Fehler unverändert weiterreichen (Renderer zeigt ihn)
            return
          }
          if (event.kind === 'done' || event.kind === 'aborted' || event.kind === 'session') return
          // Befehlsliste ist sprecher-los → ungetaggt durchreichen (Composer-Hinweis aktualisiert sich).
          if (event.kind === 'commands') {
            sendEvent(event)
            return
          }
          if (event.kind === 'text') captured += event.text
          sendEvent({ ...event, speaker })
        },
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: currentMode,
        canUseTool,
        disabledTools: READ_ONLY_DISABLED, // Diskutanten sind read-only (lesen/analysieren, ändern nichts)
        agent: { systemPrompt: system },
        model: modelFor(speaker), // Diversität A≠B: A→modelA, B→modelB, synth→modelDefault
        effort: o.effort,
        appBrainCore: readChatBrainContext(currentCwd, topic), // Gehirn + CLAUDE.md (relevanz-gekappt)
        mcpServers: mcpServersOpt,
        settingSources: CHAT_SETTING_SOURCES // SICHERHEIT: keine Settings-allow-Regeln (Diskutanten sind ohnehin read-only)
      })
      return captured
    }

    // Stiller Meta-Turn (Konvergenz-Schiedsrichter): KEIN Chat-Bubble, KEINE Figur-Animation — alle Events
    // außer dem Text werden geschluckt. Best-effort: ein Fehler bricht die Debatte NICHT ab (setzt kein
    // `errored`), sondern liefert '' → keine Abschluss-Runde, direkt zur Synthese.
    const runSilentTurn = async (system: string, prompt: string): Promise<string> => {
      let captured = ''
      await runQuery(prompt, {
        onEvent: (event: AgentEvent): void => {
          if (session.stopped) return
          if (event.kind === 'error') {
            log('error', 'agent:cross-check:arbiter-error', { message: event.message })
            return
          }
          if (event.kind === 'text') captured += event.text
          // Verbrauch ehrlich halten: der Schiedsrichter kostet echte Tokens → `usage` ungetaggt durchreichen
          // (Badge zählt sprecher-unabhängig; Figuren filtern nach `speaker`, ignorieren usage → kein Effekt).
          else if (event.kind === 'usage') sendEvent(event)
          // done/aborted/session/status/tool*/text-Bubble schlucken → unsichtbar
        },
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: currentMode,
        canUseTool,
        disabledTools: READ_ONLY_DISABLED,
        agent: { systemPrompt: system },
        model: modelDefault, // Schiedsrichter ist neutral → immer das Default-Modell
        effort: o.effort,
        appBrainCore: readChatBrainContext(currentCwd, topic),
        mcpServers: mcpServersOpt,
        settingSources: CHAT_SETTING_SOURCES // SICHERHEIT: keine Settings-allow-Regeln
      })
      return captured
    }

    try {
      // Debatte: N Runden je A→B; jede Runde bekommt die KOMPLETTE bisherige Diskussion als Kontext, damit
      // jede Seite konkret auf die andere eingeht. Danach eine neutrale Synthese über die ganze Debatte.
      let transcript = ''
      const record = (sp: 'a' | 'b' | 'check', text: string): void => {
        if (text.trim()) transcript += (transcript ? '\n\n' : '') + crossCheckTranscriptLine(sp, text)
      }
      for (let round = 0; round < rounds && !session.stopped && !errored; round++) {
        const aText = await runTurn('a', crossCheckSystem('a'), crossCheckTurnPrompt(topic, transcript))
        record('a', aText)
        if (session.stopped || errored) break
        const bText = await runTurn('b', crossCheckSystem('b'), crossCheckTurnPrompt(topic, transcript))
        record('b', bText)
      }
      // Adaptive Abschluss-Runde: ein stiller, neutraler Schiedsrichter prüft, ob noch ergebnis-relevanter
      // Dissens offen ist. Falls ja: GENAU EINE gezielte Extra-Runde (A→B) nur zu diesen Punkten, dann erst
      // die Synthese. Best-effort + bounded (max. 1 Runde) — bei Konvergenz/unklarem Verdikt entfällt sie.
      if (!session.stopped && !errored) {
        const verdict = parseConvergence(
          await runSilentTurn(crossCheckConvergenceSystem(), crossCheckConvergencePrompt(topic, transcript))
        )
        if (!verdict.converged && !session.stopped && !errored) {
          log('info', 'agent:cross-check:closing-round', { openPoints: verdict.openPoints.slice(0, 200) })
          const closing = crossCheckClosingPrompt(topic, transcript, verdict.openPoints)
          const aText = await runTurn('a', crossCheckSystem('a'), closing)
          record('a', aText)
          if (!session.stopped && !errored) {
            const bText = await runTurn(
              'b',
              crossCheckSystem('b'),
              crossCheckClosingPrompt(topic, transcript, verdict.openPoints)
            )
            record('b', bText)
          }
        }
      }
      // Verifikations-Schiedsrichter: VOR der Synthese die tragenden empirischen Behauptungen der Debatte am
      // echten Code/FS prüfen (read-only, mit measure/Read/Grep) → Korrekturen landen im Transkript und fließen
      // in die Synthese. Sichtbar als „Faktencheck"-Bubble; Figuren ignorieren den Sprecher (nur a/b).
      if (!session.stopped && !errored) {
        const checkText = await runTurn('check', crossCheckFactCheckSystem(), crossCheckFactCheckPrompt(topic, transcript))
        record('check', checkText)
      }
      if (!session.stopped && !errored) {
        await runTurn('synth', crossCheckSystem('synth'), crossCheckPromptSynth(topic, transcript))
      }
      // Genau EIN finales done — aber nicht nach einem Fehler (dort hat das error-Event den Zustand schon geschlossen).
      if (!session.stopped && !errored) sendEvent({ kind: 'done' })
    } finally {
      // Stop mitten in einer Runde: das ungetaggte `aborted` (agentStop) erreicht die sprecher-gefilterten
      // Figuren NICHT, und das `status:'idle'` aus runQuery wird oben geschluckt → sonst bliebe die aktive Figur
      // im letzten Frame hängen. Darum beim Stop beide Figuren explizit idlen (PLAN 5.2: „kein Hängen").
      if (session.stopped) {
        sendEvent({ kind: 'status', status: 'idle', speaker: 'a' })
        sendEvent({ kind: 'status', status: 'idle', speaker: 'b' })
      }
      session.abort.abort()
      if (chatJob === session) chatJob = null
    }
    return session.stopped ? { status: 'aborted' } : result
  })

  ipcMain.handle(IPC.agentStop, (): boolean => {
    if (!chatJob) return false
    const session = chatJob
    session.stopped = true
    session.abort.abort()
    chatJob = null // Slot sofort frei -> direktes Neu-Senden möglich (alte Query läuft stumm aus).
    // UI sofort einfrieren: ein einziges aborted melden; weitere SDK-Events sind ab jetzt verworfen.
    sendEvent({ kind: 'aborted' })
    return true
  })

  // 7.29b: laufenden HINTERGRUND-Job (Self-Steering/Training) stoppen — entkoppelt vom Chat-Stop (agentStop).
  // Setzt `stopped` (Loops prüfen das zwischen Schritten) + bricht das SDK ab + gibt den bg-Slot frei.
  ipcMain.handle(IPC.jobsStop, (): void => {
    if (bgJob) {
      bgJob.stopped = true
      bgJob.abort.abort()
      bgJob = null
      sendJobStatus(null)
    }
  })

  // 7.31a: Renderer-Logs ins zentrale Diagnose-Log (rotierende Datei). Defensiv: nur valide Felder, nie ein Crash.
  ipcMain.handle(IPC.logWrite, (_event, entry: unknown): void => {
    if (typeof entry !== 'object' || entry === null) return
    const e = entry as Record<string, unknown>
    const level = e.level === 'warn' || e.level === 'error' ? e.level : 'info'
    const msg = typeof e.msg === 'string' ? e.msg : ''
    if (!msg) return
    const meta = typeof e.meta === 'object' && e.meta !== null ? (e.meta as Record<string, unknown>) : undefined
    log(level, `renderer:${msg}`, meta)
  })

  // Chat-Bild-Anhänge: Datei-Dialog (Bilder), gibt die gewählten Pfade zurück.
  ipcMain.handle(IPC.agentPickImages, async (): Promise<string[]> => {
    const result = await dialog.showOpenDialog(window, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }]
    })
    return result.canceled ? [] : result.filePaths
  })

  // Command-Sichtbarkeit: die EIGENEN Befehle (.claude/commands) kennt die GUI ohne CLI — beim Ordner-
  // Lesen/-Wechsel sofort in die Composer-Leiste seeden (leeres Event; der sendEvent-Interceptor
  // uniont die custom-Namen). Die Built-ins ergänzt später die init-Message des ersten Turns.
  const seedCommands = (): void => {
    sendEvent({ kind: 'commands', commands: [] })
  }

  // 1.3: Ordner-Handlers.
  ipcMain.handle(IPC.folderGet, (): string => {
    seedCommands() // ChatView ruft folder.get beim Mount → Leiste kennt eigene Befehle VOR der ersten Nachricht
    return currentCwd
  })

  ipcMain.handle(IPC.folderChoose, async (): Promise<ChooseFolderResult> => {
    // Wechsel während laufender Query verweigern (Chat ODER Hintergrund-Job — Backend-Sicherheitsnetz).
    if (chatJob !== null || bgJob !== null) {
      return { status: 'busy', cwd: currentCwd }
    }
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory'],
      defaultPath: currentCwd
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { status: 'canceled', cwd: currentCwd }
    }
    currentCwd = result.filePaths[0]
    lastInitCommands = [] // Ordnerwechsel: alte init-Liste wäre stale → nur eigene Befehle bis zum nächsten Turn
    seedCommands()
    return { status: 'changed', cwd: currentCwd }
  })

  // 3.x: Arbeitsordner direkt auf einen Pfad setzen (Ordner-Verwaltung). Validiert + busy-Schutz.
  ipcMain.handle(IPC.folderSet, (_event, target: unknown): ChooseFolderResult => {
    if (chatJob !== null || bgJob !== null) return { status: 'busy', cwd: currentCwd }
    if (typeof target !== 'string' || target.trim() === '') {
      return { status: 'notfound', cwd: currentCwd }
    }
    try {
      if (!fs.statSync(target).isDirectory()) return { status: 'notfound', cwd: currentCwd }
    } catch {
      return { status: 'notfound', cwd: currentCwd }
    }
    currentCwd = target
    lastInitCommands = [] // Ordnerwechsel: alte init-Liste wäre stale → nur eigene Befehle bis zum nächsten Turn
    seedCommands()
    return { status: 'changed', cwd: currentCwd }
  })

  // FP.5: Onboarding-Status des AKTIVEN Ordners aus dem Dateisystem sammeln (reine Entscheidung in onboarding.ts).
  const onboardingStatusFor = (cwd: string): OnboardingStatus => {
    const exists = (rel: string): boolean => {
      try {
        return fs.existsSync(path.join(cwd, rel))
      } catch {
        return false
      }
    }
    let files: string[] = []
    try {
      files = fs.readdirSync(cwd)
    } catch {
      /* leerer Ordner-Stand */
    }
    let gitignore = ''
    try {
      gitignore = fs.readFileSync(path.join(cwd, '.gitignore'), 'utf8')
    } catch {
      /* keine .gitignore */
    }
    let pkg = ''
    try {
      pkg = fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')
    } catch {
      /* kein package.json */
    }
    const top = selfsteer.repoToplevel(cwd)
    const envExists = files.some((f) => f === '.env' || f.startsWith('.env.'))
    return buildOnboardingStatus({
      isGitRepo: top !== null,
      isGui: top !== null && top === appRepoRoot(),
      hasVault: exists('vault'),
      hasClaudeMd: exists('CLAUDE.md'),
      hasClaudeDir: exists('.claude'),
      hasNpmGate: selfsteer.deriveGateSteps(pkg).length > 0,
      customGateSet: customGateFor(targetRepo()) !== null,
      gateHints: brainfs.readProjectProfile(cwd).gateHints,
      envExists,
      envIgnored: gitignoreCoversEnv(gitignore)
    })
  }

  ipcMain.handle(IPC.projectOnboardStatus, async (): Promise<OnboardingStatus> => onboardingStatusFor(getCurrentCwd()))

  // FP.5: NUR Fehlendes anlegen, NIE überschreiben — re-check applicable + Existenz vor jeder Aktion.
  ipcMain.handle(IPC.projectOnboard, async (_e, optsRaw: unknown): Promise<OnboardingResult> => {
    const cwd = getCurrentCwd()
    const status = onboardingStatusFor(cwd)
    const o = (optsRaw && typeof optsRaw === 'object' ? optsRaw : {}) as { createVault?: unknown; setGate?: unknown }
    const result: OnboardingResult = { vaultCreated: false, planCreated: false, gateSet: null }
    if (!status.applicable) return result // Schutz: nie auf gemanagte/GUI/Nicht-Repo-Ordner wirken
    const name = path.basename(cwd)
    if (o.createVault === true && !status.hasVault) {
      try {
        fs.mkdirSync(path.join(cwd, 'vault', 'lessons'), { recursive: true })
        fs.writeFileSync(path.join(cwd, 'vault', 'index.md'), vaultIndexStub(name), 'utf8')
        result.vaultCreated = true
        if (!fs.existsSync(path.join(cwd, 'PLAN.md'))) {
          fs.writeFileSync(path.join(cwd, 'PLAN.md'), planStub(name), 'utf8')
          result.planCreated = true
        }
      } catch {
        /* FS-Fehler → Teil-Ergebnis bleibt false */
      }
    }
    if (o.setGate === true && status.gateSuggestion) {
      const repo = targetRepo()
      if (repo) {
        const cfg = readGateConfig()
        cfg[repo] = status.gateSuggestion
        writeGateConfig(cfg)
        result.gateSet = status.gateSuggestion
      }
    }
    return result
  })

  // 1.4: Permission-Modus lesen/setzen + Antwort des Renderers auf einen Tool-Prompt.
  ipcMain.handle(IPC.permissionGet, (): PermissionMode => currentMode)

  ipcMain.handle(IPC.permissionSet, (_event, mode: unknown): void => {
    if (mode === 'default' || mode === 'acceptEdits' || mode === 'plan' || mode === 'bypassPermissions') {
      currentMode = mode
    }
  })

  ipcMain.on(IPC.permissionRespond, (_event, id: unknown, decision: unknown): void => {
    if (typeof id !== 'string' || (decision !== 'allow' && decision !== 'deny' && decision !== 'allowSession')) return
    const settle = pendingPermissions.get(id)
    if (settle) settle(decision)
  })

  // Skills des aktiven Kontexts (User-Ebene + Projekt), dedupliziert nach Name (erste Fundstelle gewinnt).
  const discoverSkills = (): CatalogEntry[] => {
    const seen = new Set<string>()
    return listSkills(app.getPath('home'), getCurrentCwd()).filter((s) =>
      seen.has(s.name) ? false : (seen.add(s.name), true)
    )
  }

  // 3.1: Werkzeuge-Ansicht — Katalog mit aktuellem An/Aus-Zustand lesen und einzelne Tools schalten.
  ipcMain.handle(IPC.toolsList, (): ToolInfo[] => [
    ...BUILTIN_TOOLS.map((tool) => ({
      id: tool.id,
      label: tool.label,
      description: tool.description,
      kind: 'builtin' as const,
      enabled: !disabledTools.has(tool.id)
    })),
    // In-process-MCP (pixellab + 7.22 gehirn): echt schaltbar — canUseTool prüft disabledTools vor Auto-Allow.
    ...[...PIXELLAB_TOOL_CATALOG, ...GEHIRN_TOOL_CATALOG, ...CODEMAP_TOOL_CATALOG, ...MEASURE_TOOL_CATALOG].map((tool) => ({
      id: tool.id,
      label: tool.label,
      description: tool.description,
      kind: 'mcp' as const,
      enabled: !disabledTools.has(tool.id)
    })),
    // Skills (Meilenstein Dashboard-Chat): opt-in-Allowlist — Standard AUS; nur freigeschaltete Namen
    // gehen als SDK-`skills` in den Chat (agent.ts). id-Präfix 'skill:' trennt vom Tool-Namensraum.
    ...discoverSkills().map((s) => ({
      id: `skill:${s.name}`,
      label: `Skill: /${s.name}`,
      description: s.description || `${s.scope === 'user' ? 'Benutzer' : 'Projekt'}-Skill (ohne Beschreibung)`,
      kind: 'skill' as const,
      enabled: enabledSkills.has(s.name)
    }))
  ])

  ipcMain.handle(IPC.toolsSetEnabled, (_event, id: unknown, enabled: unknown): void => {
    // Nur bekannte Tool-IDs akzeptieren (kein Schreiben beliebiger Strings in die Sperrliste).
    if (typeof id !== 'string' || typeof enabled !== 'boolean') return
    // Skills: eigener Namensraum ('skill:<name>'), eigene OPT-IN-Liste (enabledSkills statt disabledTools).
    if (id.startsWith('skill:')) {
      const name = id.slice('skill:'.length)
      if (!discoverSkills().some((s) => s.name === name)) return // nur real existierende Skills
      if (enabled) enabledSkills.add(name)
      else enabledSkills.delete(name)
      return
    }
    const known =
      BUILTIN_TOOLS.some((tool) => tool.id === id) ||
      PIXELLAB_TOOL_IDS.includes(id) ||
      GEHIRN_TOOL_IDS.includes(id) ||
      CODEMAP_TOOL_IDS.includes(id) ||
      MEASURE_TOOL_IDS.includes(id)
    if (!known) return
    if (enabled) disabledTools.delete(id)
    else disabledTools.add(id)
  })

  // 3.2: Katalog-Handler — Agents und Skills aus User- und Projekt-Ebene.
  ipcMain.handle(IPC.catalogAgents, (): CatalogEntry[] =>
    listAgents(app.getPath('home'), getCurrentCwd())
  )

  ipcMain.handle(IPC.catalogSkills, (): CatalogEntry[] =>
    listSkills(app.getPath('home'), getCurrentCwd())
  )

  // 3.3: TODOs und Notizen — Dateien im userData-Ordner, überleben App-Neustarts.
  const userDataDir = app.getPath('userData')
  const todosPath = path.join(userDataDir, 'todos.md')
  const notizPath = path.join(userDataDir, 'notizen.md')

  ipcMain.handle(IPC.notesReadTodos, (): TodoItem[] => readTodos(todosPath))

  ipcMain.handle(IPC.notesWriteTodos, (_event, items: unknown): void => {
    if (!Array.isArray(items)) return
    const valid: TodoItem[] = (items as unknown[])
      .filter(
        (item): item is TodoItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as Record<string, unknown>).text === 'string' &&
          typeof (item as Record<string, unknown>).done === 'boolean'
      )
    writeTodos(todosPath, valid)
  })

  ipcMain.handle(IPC.notesReadNote, (): string => readNote(notizPath))

  ipcMain.handle(IPC.notesWriteNote, (_event, content: unknown): void => {
    if (typeof content !== 'string') return
    writeNote(notizPath, content)
  })

  // 7.10: Chat-Session-Persistenz — eine JSON-Datei je Session in userData/sessions/, überlebt Neustarts.
  // sessions.ts validiert defensiv (id-Whitelist gegen Traversal, Shape-Check) — der Renderer-Payload
  // wird nie ungeprüft geschrieben.
  const sessionsDir = path.join(userDataDir, 'sessions')
  ipcMain.handle(IPC.sessionsList, (): ChatSessionMeta[] => listSessions(sessionsDir))
  ipcMain.handle(IPC.sessionsLoad, (_event, id: unknown): ChatSession | null => loadSession(sessionsDir, id))
  ipcMain.handle(IPC.sessionsSave, (_event, session: unknown): void => {
    saveSession(sessionsDir, session)
  })
  ipcMain.handle(IPC.sessionsRemove, (_event, id: unknown): void => {
    deleteSession(sessionsDir, id)
  })

  // 7.22c: Erkenntnisse aus dem aktuellen Chat vorschlagen (LLM-Extraktion über den Verlauf-Text) +
  // übernehmen (ins Projekt-Gehirn cwd/vault/lessons ODER ins globale app-brain/lessons).
  ipcMain.handle(IPC.lessonsSuggest, async (_event, transcript: unknown): Promise<LessonCandidate[]> => {
    if (typeof transcript !== 'string' || transcript.trim().length < 40) return [] // zu wenig Substanz
    if (bgJob) return [] // ein Hintergrund-Lauf blockiert den bg-Slot — kein Parallel-Call
    const prompt =
      'Du extrahierst aus einem Chat-Verlauf die WENIGEN, WIRKLICH wiederverwendbaren Erkenntnisse (Lessons/' +
      'Decisions) — keine Zusammenfassung, keine Belanglosigkeiten. Wenn nichts Merkenswertes da ist, gib `[]`. ' +
      'Höchstens 2. Antworte AUSSCHLIESSLICH mit einem JSON-Array von Objekten ' +
      '{"title": kurz, "body": Markdown (Erkenntnis + kurz WARUM/WIE), "area": ui|engine|art|training|infra|general, ' +
      '"scope": "global" für projektübergreifende Prinzipien | "project" für projektspezifisches}. KEINE Prosa ' +
      'außerhalb des Arrays.\n\nVERLAUF:\n' + transcript.slice(0, 16000)
    const session: Session = { abort: new AbortController(), stopped: false }
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    bgJob = session
    let text = ''
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (!session.stopped && event.kind === 'text') text += event.text
        },
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: READ_ONLY_DISABLED
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
    return parseLessonCandidates(text)
  })

  ipcMain.handle(IPC.lessonsSave, (_event, raw: unknown): LessonSaveResult => {
    const c = raw as LessonCandidate
    if (!c || typeof c.title !== 'string' || !c.title.trim() || typeof c.body !== 'string' || !c.body.trim()) {
      return { status: 'error', message: 'Titel oder Inhalt fehlt.' }
    }
    const area = typeof c.area === 'string' && c.area.trim() ? c.area.trim() : 'general'
    if (c.scope === 'global') {
      const dir = appBrainLessonsDir()
      if (!dir) return { status: 'error', message: 'Globales Gehirn (app-brain/lessons) nicht gefunden.' }
      const { rel } = writeGlobalLesson(dir, { title: c.title, body: c.body, area, hook: c.title })
      return { status: 'ok', path: `app-brain/lessons/${rel}`, scope: 'global' }
    }
    // Projekt-Gehirn = vault/ des aktuellen Arbeitsordners (cwd) → lessons/<slug>.md (pfadsicher via writeVaultFile).
    const vaultRoot = path.join(getCurrentCwd(), 'vault')
    if (!fs.existsSync(vaultRoot)) {
      return { status: 'error', message: 'Kein Projekt-Vault im Arbeitsordner (kein vault/). Tipp: global merken.' }
    }
    // Anti-Clobber (gleicher Guard wie promote:apply/writeGlobalLesson): fremder Titel mit gleichem 48er-Slug
    // → Suffix statt stilles Überschreiben.
    const rel = `lessons/${resolveNonClobberRel(
      globalLessonRelPath(c.title),
      c.title.trim(),
      (r) => fs.existsSync(path.join(vaultRoot, 'lessons', r)),
      (r) => {
        try {
          return parseTitle(fs.readFileSync(path.join(vaultRoot, 'lessons', r), 'utf8'))
        } catch {
          return undefined
        }
      }
    )}`
    const res = writeVaultFile(vaultRoot, rel, buildLessonDoc({ title: c.title, body: c.body, area, tags: ['auto-lesson'] }))
    if (res.status !== 'ok') return { status: 'error', message: res.message }
    return { status: 'ok', path: rel, scope: 'project' }
  })

  // Auto-Friction (error-only): bei einem fehlgeschlagenen Chat-/Cross-Check-Lauf einen rohen Kandidaten PUSHEN
  // (statt manuellem Pull — das 4-Feld-Formular blieb leer, der friction/-Ordner wurde nie angelegt). DUMM (kein
  // LLM), best-effort: ein Schreibfehler darf die Fehler-Behandlung NIE stören. Anti-Spam: identische Meldung
  // innerhalb von 60 s nicht doppelt festhalten (z. B. Auth-Retry-Storm). Mensch kuratiert im Gehirn-Tab.
  let lastErrorFriction = { msg: '', at: 0 }
  function captureErrorFriction(prompt: string, message: string): void {
    try {
      const now = Date.now()
      if (message === lastErrorFriction.msg && now - lastErrorFriction.at < 60_000) return
      lastErrorFriction = { msg: message, at: now }
      const root = appVaultRoot()
      if (!root) return
      const c = buildAutoErrorFriction(prompt, currentCwd, message)
      const when = new Date().toISOString()
      writeVaultFile(root, frictionStubPath(c.action ?? '', when, now.toString(36)), buildFrictionStub(c, when))
    } catch {
      // best-effort — Auto-Capture darf den Fehlerpfad nie brechen
    }
  }

  // Transducer: einen Reibungs-/Bruch-Fall als rohen Invarianten-Kandidaten nach vault/friction/ schreiben.
  // DUMM BY DESIGN: NUR Serialisierung + fs-Write — KEIN runQuery/LLM (Anti-Goodhart; friction.test.ts erzwingt
  // die Reinheit des Builders). Landet im App-Vault (Gehirn-Tab sichtbar); der Mensch kuratiert ihn später.
  ipcMain.handle(IPC.frictionCapture, (_event, data: unknown): FrictionCaptureResult => {
    const raw = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
    const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)
    const c: FrictionCapture = {
      action: str(raw.action),
      state: str(raw.state),
      expected: str(raw.expected),
      actual: str(raw.actual),
      context: str(raw.context)
    }
    if (!frictionHasContent(c)) return { status: 'error', message: 'Bitte mindestens ein Feld ausfüllen.' }
    const root = appVaultRoot()
    if (!root) return { status: 'error', message: 'Kein App-Vault gefunden.' }
    const when = new Date().toISOString()
    const stamp = Date.now().toString(36)
    const rel = frictionStubPath(c.action ?? '', when, stamp)
    const res = writeVaultFile(root, rel, buildFrictionStub(c, when))
    if (res.status !== 'ok') return { status: 'error', message: res.message }
    return { status: 'ok', path: rel }
  })

  // Promotions-Loop: rohe Kandidaten-Stubs (App-Vault `friction/` + `daily/`) für die Review-UI listen.
  ipcMain.handle(IPC.promoteCandidates, (): PromoteCandidate[] => {
    const root = appVaultRoot()
    if (!root) return []
    const out: PromoteCandidate[] = []
    for (const kind of ['friction', 'daily'] as const) {
      let names: string[]
      try {
        names = fs
          .readdirSync(path.join(root, kind))
          // daily/: nur Auto-Writeback-Stubs (`<datum>-<...>.md`), NICHT die kuratierten Handover-Notizen (`<datum>.md`).
          .filter((n) => n.endsWith('.md') && (kind === 'friction' || /^\d{4}-\d{2}-\d{2}-/.test(n)))
          .sort()
          .reverse()
      } catch {
        continue // Ordner fehlt → keine Kandidaten dieser Art
      }
      for (const name of names) {
        try {
          const content = fs.readFileSync(path.join(root, kind, name), 'utf8')
          const { title, body } = parseCandidate(content, name)
          out.push({ path: `${kind}/${name}`, kind, title, body })
        } catch {
          // einzelne unlesbare Datei überspringen
        }
      }
    }
    return out
  })

  // Promotions-Loop: einen (mensch-editierten) Kandidaten promoten → lessons/<slug>.md + index.md-Zeile
  // (Einfügen-UND-Verdrängen gegen INDEX_MAX_CHARS, promote.ts) + Stub löschen. Mensch=Judge (exogene Wahrheit).
  ipcMain.handle(IPC.promoteApply, (_event, input: unknown): PromoteApplyResult => {
    const i = input && typeof input === 'object' ? (input as Partial<PromoteApplyInput>) : {}
    const title = typeof i.title === 'string' ? i.title.trim() : ''
    const body = typeof i.body === 'string' ? i.body.trim() : ''
    const area = typeof i.area === 'string' && i.area.trim() ? i.area.trim() : 'general'
    const stubRel = typeof i.path === 'string' ? i.path : ''
    if (!title) return { status: 'error', message: 'Titel fehlt.' }
    // Nur unsere eigenen Kandidaten-Pfade akzeptieren (kein beliebiges Löschen) — geteilter Validator.
    if (!isValidCandidatePath(stubRel)) {
      return { status: 'error', message: 'Ungültiger Kandidaten-Pfad.' }
    }
    const root = appVaultRoot()
    if (!root) return { status: 'error', message: 'Kein App-Vault gefunden.' }
    // 1) Lesson-Seite schreiben (pfadsicher; Slug aus Titel). Anti-Clobber: kollidiert der 48-Zeichen-Slug mit
    //    einer FREMDEN bestehenden Lesson (anderer Titel), auf Suffix ausweichen statt still zu überschreiben.
    const slugRel = resolveNonClobberRel(
      globalLessonRelPath(title),
      title,
      (r) => fs.existsSync(path.join(root, 'lessons', r)),
      (r) => {
        try {
          return parseTitle(fs.readFileSync(path.join(root, 'lessons', r), 'utf8'))
        } catch {
          return undefined
        }
      }
    )
    const lessonRel = `lessons/${slugRel}`
    const lessonRes = writeVaultFile(root, lessonRel, buildLessonDoc({ title, body, area, tags: ['promoted'] }))
    if (lessonRes.status !== 'ok') return { status: 'error', message: lessonRes.message }
    // 2) Index-Zeile einfügen-und-verdrängen (beschränkte Karte → promoted ⇒ retrieved).
    const slugNoExt = slugRel.replace(/\.md$/, '')
    const bullet = `- [[lessons/${slugNoExt}]] — ${area} · ${title}`
    let evicted = 0
    try {
      const idx = readVaultFile(root, 'index.md')
      if (idx.status === 'ok') {
        // SIZE-NEUTRAL: ein Promote darf nur seinen EIGENEN Überlauf verdrängen (≈1 ältester Bullet), NICHT
        // einen ohnehin übervollen Index (Normalzustand bis `/dream`) auf das Cap köpfen → sonst Massen-Verlust
        // kuratierter Karten-Zeilen beim ersten Lauf (Reviewer-FAIL). Cap greift erst, wenn der Index drunter liegt.
        const budget = promoteBudget(idx.content.length, INDEX_MAX_CHARS)
        const pr = promoteIndexLine(idx.content, '## Lessons Learned', bullet, budget)
        evicted = pr.evicted.length
        writeVaultFile(root, 'index.md', pr.index)
        // Verdrängte Karten-Zeilen NIE still verlieren ([[vault-doku-nicht-niedrigrisiko-automerge]]): die
        // Lesson-SEITEN bleiben auf Platte, nur der Karten-Eintrag wandert in ein kuratierbares Archiv (kein
        // daily/-Kandidat → keine Promote-Schleife). `/dream` kann von dort re-kartieren.
        if (pr.evicted.length > 0) {
          const today = new Date().toISOString().slice(0, 10)
          const prev = readVaultFile(root, 'index-evicted.md')
          const headDoc =
            prev.status === 'ok'
              ? prev.content.replace(/\s*$/, '') + '\n'
              : '---\narea: general\ntags: [index-evicted]\n---\n\n# Aus index.md verdrängte Karten-Zeilen\n\n' +
                '> Seiten existieren weiter; via `/dream` re-kartieren oder verwerfen.\n'
          writeVaultFile(root, 'index-evicted.md', `${headDoc}\n## ${today}\n${pr.evicted.join('\n')}\n`)
        }
      }
    } catch {
      // Index-Update best-effort — die Lesson ist geschrieben; ohne Index-Zeile ist sie nur nicht „kartiert".
    }
    // 3) Kandidaten-Stub löschen (pfadsicher: nur innerhalb root).
    try {
      const abs = path.resolve(root, stubRel)
      if (abs.startsWith(path.resolve(root) + path.sep)) fs.unlinkSync(abs)
    } catch {
      // Stub-Löschen best-effort.
    }
    return { status: 'ok', lessonPath: lessonRel, evicted }
  })

  // Promotions-Loop: einen Kandidaten VERWERFEN (Stub löschen, ohne zu promoten). Gleiche Pfad-Sicherheit wie apply.
  ipcMain.handle(
    IPC.promoteDiscard,
    (_event, p: unknown): { status: 'ok' } | { status: 'error'; message: string } => {
      const rel = typeof p === 'string' ? p : ''
      if (!isValidCandidatePath(rel)) return { status: 'error', message: 'Ungültiger Kandidaten-Pfad.' }
      const root = appVaultRoot()
      if (!root) return { status: 'error', message: 'Kein App-Vault gefunden.' }
      try {
        const abs = path.resolve(root, rel)
        if (!abs.startsWith(path.resolve(root) + path.sep)) {
          return { status: 'error', message: 'Pfad außerhalb des Vaults.' }
        }
        fs.unlinkSync(abs)
        return { status: 'ok' }
      } catch {
        return { status: 'error', message: 'Konnte den Kandidaten nicht löschen (evtl. schon weg).' }
      }
    }
  )

  // 7.27a: Session-Recap — erzählende Klartext-Zusammenfassung des Verlaufs (Sonnet 4.6, „Routine-Subtask").
  // Hybrid: die Trivial-/Leer-Erkennung macht der Renderer LOKAL (kein Aufruf); hier kommt nur echter Inhalt an.
  // Defensiv: zu wenig Substanz oder belegter Slot → '' (kein Aufruf). Read-only, keine Tools nötig.
  ipcMain.handle(IPC.recapGenerate, async (_event, transcript: unknown): Promise<string> => {
    if (typeof transcript !== 'string' || transcript.trim().length < 40) return ''
    if (bgJob) return '' // ein Hintergrund-Lauf blockiert den bg-Slot — kein Parallel-Call
    const prompt =
      'Fasse diesen Chat-Verlauf einer Coding-Session in 3–6 Sätzen auf DEUTSCH zusammen: WAS wurde gemacht/' +
      'erreicht, welche Dateien/Bereiche betroffen, gab es Fehler und wurden sie behoben. SACHLICH und NUR aus dem ' +
      'Verlauf — nichts erfinden. Keine Aufzählung der Tool-Namen (zeigt die App separat), sondern die Geschichte. ' +
      'Wenn praktisch nichts passiert ist, antworte exakt „Nichts Nennenswertes."\n\nVERLAUF:\n' + transcript.slice(0, 16000)
    const session: Session = { abort: new AbortController(), stopped: false }
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    bgJob = session
    let text = ''
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (!session.stopped && event.kind === 'text') text += event.text
        },
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: READ_ONLY_DISABLED,
        model: 'claude-sonnet-4-6' // 7.27a: Recap-Qualität > Haiku, On-Demand → vernachlässigbarer Verbrauch
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
    return text.trim()
  })

  // 7.27c/2: einen Nachtlauf (Headless-Audit) erzählen. Eingabe = eventsFile-id; die Summary wird im Main NEU
  // gelesen (eine Wahrheit, kein vom Renderer gelieferter Prompt). Fakten via reiner buildRunRecapFacts → trivial
  // ('' ) ODER belegter bg-Slot → KEIN LLM-Aufruf. Sonst Sonnet, nur aus den Fakten (nichts erfinden).
  ipcMain.handle(IPC.recapSelfsteer, async (_event, eventsFile: unknown): Promise<string> => {
    if (typeof eventsFile !== 'string' || eventsFile.trim() === '') return ''
    if (bgJob) return '' // ein Hintergrund-Lauf blockiert den bg-Slot — kein Parallel-Call
    const run = readSelfsteerRuns(appRepoRoot()).find((r) => r.eventsFile === eventsFile)
    if (!run) return ''
    const facts = buildRunRecapFacts(run)
    if (!facts) return '' // trivial („nichts passiert") → kein LLM
    const prompt =
      'Fasse diesen autonomen Self-Steering-Lauf (Code-Selbstverbesserung im Hintergrund) in 2–4 Sätzen auf ' +
      'DEUTSCH zusammen: WAS war das Ziel, WAS wurde umgesetzt/verifiziert, was wurde verworfen/blockiert und warum. ' +
      'SACHLICH und NUR aus den Fakten — nichts erfinden, keine Wertung. Wenn nichts verifiziert wurde, sag das klar.' +
      '\n\nFAKTEN:\n' + facts.slice(0, 12000)
    const session: Session = { abort: new AbortController(), stopped: false }
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    bgJob = session
    let text = ''
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (!session.stopped && event.kind === 'text') text += event.text
        },
        abortController: session.abort,
        cwd: currentCwd,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: READ_ONLY_DISABLED,
        model: 'claude-sonnet-4-6' // wie 7.27a: On-Demand-Erzählung → vernachlässigbarer Verbrauch
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
    return text.trim()
  })

  // 7.30b: PixelLab-Status (Key vorhanden? Guthaben in USD?). Kein Key → {hasKey:false} (UI graut aus, kein Crash);
  // Key da, Abruf scheitert → {hasKey:true, error} (kein Crash). Key aus dem GUI-Repo (.mcp.json) bzw. env.
  ipcMain.handle(IPC.pixellabStatus, async (): Promise<PixelLabStatus> => {
    // Key aus DERSELBEN Quelle wie die Tool-Calls (GUI-Repo / env) → „Guthaben sichtbar" == „Tools laufbar".
    const repo = appRepoRoot()
    const key = repo ? readPixelLabKey(repo) : null
    if (!key) return { hasKey: false }
    try {
      return { hasKey: true, balanceUsd: await getBalance(key) }
    } catch (e) {
      return { hasKey: true, error: e instanceof Error ? e.message : String(e) }
    }
  })

  // 7.30c: ein erzeugtes Sprite ist eine PNG unter einem `pixellab-out/`-Ordner. Pfadsicher (resolve + exaktes
  // Segment, kein Substring/Traversal — `isPixellabSpritePath`): nur solche dürfen gelesen/exportiert werden, kein
  // beliebiger FS-Zugriff aus dem Renderer. Lesen → data-URL für die Chat-Vorschau ('' = nicht lesbar).
  ipcMain.handle(IPC.pixellabReadPng, (_event, p: unknown): string => {
    if (!isPixellabSpritePath(p)) return ''
    try {
      return fs.existsSync(p) ? pngToDataUrl(p) : ''
    } catch {
      return ''
    }
  })
  // 7.30c: Sprite per Save-Dialog kopieren. Abbruch → {saved:false}; Fehler → {saved:false,error}.
  ipcMain.handle(IPC.pixellabExport, async (_event, p: unknown): Promise<PixelLabExportResult> => {
    if (!isPixellabSpritePath(p) || !fs.existsSync(p)) return { saved: false, error: 'Datei nicht gefunden.' }
    const res = await dialog.showSaveDialog(window, {
      defaultPath: path.basename(p),
      filters: [{ name: 'PNG-Bild', extensions: ['png'] }]
    })
    if (res.canceled || !res.filePath) return { saved: false }
    try {
      fs.copyFileSync(p, res.filePath)
      return { saved: true, dest: res.filePath }
    } catch (e) {
      return { saved: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  // 7.26b: Gehirn-Index (global + cwd-Projekt) als geparste Einträge für den Idle-Erinnerungs-Hinweis der Figur.
  // Read-only, rein lokal (keine SDK-Kosten) — nur die kuratierten Index-Karten, nicht die Seiten selbst.
  ipcMain.handle(IPC.brainLessons, (): BrainEntry[] => {
    const roots = brainRoots()
    const global = brainfs.readGlobalBrainIndex(roots)
    const pb = brainfs.readProjectBrain(getCurrentCwd(), app.getPath('home'), roots)
    const seen = new Set<string>()
    const out: BrainEntry[] = []
    for (const e of [...parseBrainIndexEntries(global.content), ...parseBrainIndexEntries(pb.content)]) {
      if (seen.has(e.slug)) continue
      seen.add(e.slug)
      out.push(e)
    }
    return out
  })

  // Gehirn-Gesundheit (Beobachtbarkeit): passive, DUMME (kein LLM) Frühwarn-Kennzahlen über beide Lessons-Indizes
  // (Projekt-Vault + globales Gehirn). Macht die dokumentierten Invarianten beobachtbar (Trunkierungsdruck,
  // lügende Verweise, verwaiste Seiten) — die Selbst-Diagnose hängt sonst daran, dass jemand einen Cross-Check fährt.
  ipcMain.handle(IPC.brainHealth, (): BrainHealthReport => {
    const measure = (indexAbs: string, lessonsDir: string, linkPrefix: string): BrainHealth | null => {
      let indexText: string
      try {
        indexText = fs.readFileSync(indexAbs, 'utf8')
      } catch {
        return null // kein Index → nichts zu messen
      }
      let slugs: string[] = []
      try {
        slugs = fs
          .readdirSync(lessonsDir)
          // `_`-Präfix = Helfer/Template (kein Wissen) → nicht als „verwaist" melden (Signal-Rauschen vermeiden).
          .filter((n) => n.endsWith('.md') && n !== 'index.md' && !n.startsWith('_'))
          .map((n) => n.replace(/\.md$/, ''))
      } catch {
        slugs = []
      }
      return computeBrainHealth(indexText, slugs, INDEX_MAX_CHARS, linkPrefix)
    }
    const root = appVaultRoot()
    const project = root ? measure(path.join(root, 'index.md'), path.join(root, 'lessons'), 'lessons/') : null
    const gdir = appBrainLessonsDir()
    const global = gdir ? measure(path.join(gdir, 'index.md'), gdir, '') : null
    // Injizierte Summe pro Anfrage: Kern + gekappte Schichten — der Wert, der WIRKLICH ins Kontextfenster geht
    // (truncatedChars misst nur pro Index). Genau die Komposition, die readBrainContext/composeBrainContext baut.
    const readText = (p: string): string => {
      try {
        return fs.readFileSync(p, 'utf8')
      } catch {
        return ''
      }
    }
    const layers: BrainLayer[] = []
    const globIdx = gdir ? readText(path.join(gdir, 'index.md')) : ''
    if (globIdx.trim()) layers.push({ title: 'Globales Gehirn (projektübergreifend)', index: globIdx })
    const projIdx = root ? readText(path.join(root, 'index.md')) : ''
    if (projIdx.trim()) layers.push({ title: 'Projekt-Gehirn', index: projIdx })
    const injectedChars = composeBrainContext(readAppBrainCore(), layers).length
    return { project, global, injectedChars }
  })

  // 7.12: Diff-Ansicht der Chat-Edits — git-Status/Diff/per-Datei-Rücknahme im aktuellen Arbeitsordner.
  // gitwork ist working-tree-fokussiert (nicht Worktree wie selfsteer); Rücknahme ist pro Datei + im UI
  // bestätigungspflichtig (destruktiv: setzt auf den letzten Commit zurück bzw. löscht neue Dateien).
  // async (execFile statt spawnSync) → ein Panel-Refresh auf einem großen Arbeitsordner friert das Cockpit nicht ein.
  ipcMain.handle(IPC.gitChanges, async (): Promise<GitChangesResult> =>
    (await isGitRepo(currentCwd)) ? { isRepo: true, files: await changedFiles(currentCwd) } : { isRepo: false, files: [] }
  )
  ipcMain.handle(IPC.gitFileDiff, async (_event, relPath: unknown): Promise<string> =>
    typeof relPath === 'string' ? await fileDiff(currentCwd, relPath) : ''
  )
  ipcMain.handle(IPC.gitDiscard, async (_event, relPath: unknown): Promise<{ ok: boolean; err: string }> =>
    typeof relPath === 'string' ? await discardFile(currentCwd, relPath) : { ok: false, err: 'Kein Pfad.' }
  )

  // 4.1: Vault-Handlers.
  const vaultPathFile = path.join(userDataDir, 'vault-path.txt')
  // Gespeicherten Vault-Pfad laden (falls vorhanden).
  try {
    const saved = fs.readFileSync(vaultPathFile, 'utf8').trim()
    if (saved) currentVault = saved
  } catch {
    // Kein gespeicherter Pfad — bleibt leer.
  }
  // 4.2: Watcher für den gespeicherten Vault starten.
  restartVaultWatcher()

  ipcMain.handle(IPC.vaultGet, (): string => currentVault)

  ipcMain.handle(IPC.vaultChoose, async (): Promise<{ status: 'changed' | 'canceled'; root: string }> => {
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory'],
      defaultPath: currentVault || currentCwd
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { status: 'canceled', root: currentVault }
    }
    currentVault = result.filePaths[0]
    try {
      fs.writeFileSync(vaultPathFile, currentVault, 'utf8')
    } catch {
      // Nicht-kritisch: Pfad konnte nicht persistiert werden.
    }
    // 4.2: Watcher auf den neuen Vault umschalten.
    restartVaultWatcher()
    return { status: 'changed', root: currentVault }
  })

  ipcMain.handle(IPC.vaultList, (): VaultFile[] =>
    currentVault ? listMarkdownFiles(currentVault) : []
  )

  ipcMain.handle(IPC.vaultRead, (_event, relPath: unknown): VaultReadResult => {
    if (typeof relPath !== 'string') {
      return { status: 'error', message: 'Ungültiger Pfad.' }
    }
    if (!currentVault) {
      return { status: 'error', message: 'Kein Vault gewählt.' }
    }
    return readVaultFile(currentVault, relPath)
  })

  ipcMain.handle(IPC.vaultGraph, (): VaultGraphData => {
    const empty: VaultGraphData = { nodes: [], edges: [], insights: { isolated: [], hubs: [], brokenLinks: 0 } }
    return currentVault ? buildVaultGraph(currentVault) : empty
  })

  ipcMain.handle(IPC.vaultWrite, (_event, relPath: unknown, content: unknown): VaultWriteResult => {
    if (typeof relPath !== 'string' || typeof content !== 'string') {
      return { status: 'error', message: 'Ungültige Argumente.' }
    }
    if (!currentVault) {
      return { status: 'error', message: 'Kein Vault gewählt.' }
    }
    return writeVaultFile(currentVault, relPath, content)
  })

  // ── G5.1 Self-Steering: App ändert eigenen Code isoliert (Worktree) + Freigabe ──
  const sendSelfSteer = (e: SelfSteerEvent): void => {
    // FP.8: Token-/Kosten-Verbrauch des laufenden Self-Steering-Laufs aufsummieren — ALLE Rollen (Builder/
    // Decider/Reviewer/Korrektur, manuell + agentisch + Auto) funneln ihre Agent-Events durch hier.
    if (selfSteer && (e.kind === 'agent' || e.kind === 'review') && e.event.kind === 'usage') {
      selfSteer.usage = addUsage(selfSteer.usage ?? EMPTY_USAGE, e.event.usage)
    }
    if (!window.isDestroyed()) window.webContents.send(IPC.selfsteerEvent, e)
  }
  // G5.2: Verlauf außerhalb des Repos (userData) — darf den clean-Guard nicht verschmutzen.
  const selfSteerHistoryFile = path.join(app.getPath('userData'), 'self-steer-history.json')
  // Sprint B: Mission-Ledger (repo-skopiert) in userData — was die Autonomie über Sessions hinweg
  // verifiziert erledigt hat. Speist `priorDone` in den Auto-Loop (Anti-Amnesie) + Abschluss-Marker.
  const missionLedgerFile = path.join(app.getPath('userData'), 'mission-ledger.json')

  // G5.3: Zeitplan-Konfig persistent in userData (überlebt Neustarts). Lesen/Schreiben immer durch
  // normalizeSchedule (Clamping) → kaputte/teilweise Datei → sichere Defaults statt Crash.
  const scheduleFile = path.join(app.getPath('userData'), 'selfsteer-schedule.json')
  const readSchedule = (): ScheduleConfig => {
    try {
      return selfsteer.normalizeSchedule(JSON.parse(fs.readFileSync(scheduleFile, 'utf8')))
    } catch {
      return selfsteer.normalizeSchedule({})
    }
  }
  const writeSchedule = (raw: unknown): ScheduleConfig => {
    const cfg = selfsteer.normalizeSchedule(raw)
    fs.writeFileSync(scheduleFile, JSON.stringify(cfg, null, 2), 'utf8')
    return cfg
  }

  // CG: Custom-Gate-Befehle pro Repo (Nicht-npm-Fremd-Projekte) — persistent in userData, nicht-invasiv
  // (berührt das Fremd-Projekt nicht). Map repoPfad → Befehl; immer durch normalizeGateConfig (defensiv).
  const gateConfigFile = path.join(app.getPath('userData'), 'selfsteer-gates.json')
  const readGateConfig = (): Record<string, string> => {
    try {
      return selfsteer.normalizeGateConfig(JSON.parse(fs.readFileSync(gateConfigFile, 'utf8')))
    } catch {
      return {}
    }
  }
  const writeGateConfig = (cfg: Record<string, string>): void => {
    fs.writeFileSync(gateConfigFile, JSON.stringify(selfsteer.normalizeGateConfig(cfg), null, 2), 'utf8')
  }
  // CG: Custom-Gate-Befehl für ein Repo nachschlagen (null = keiner → runGate fällt auf npm/none zurück).
  const customGateFor = (repo: string | null): string | null =>
    repo ? selfsteer.gateForRepo(readGateConfig(), repo) : null

  // Builder-Exec Stufe 1: read-only Probe-Befehle pro Repo (Selbst-Verifikation des Builders) — persistent in
  // userData, nicht-invasiv. Map repoPfad → Befehl; defensiv über normalizeGateConfig (generischer String-Map-Helfer).
  const probeConfigFile = path.join(app.getPath('userData'), 'selfsteer-probes.json')
  const readProbeConfig = (): Record<string, string> => {
    try {
      return selfsteer.normalizeGateConfig(JSON.parse(fs.readFileSync(probeConfigFile, 'utf8')))
    } catch {
      return {}
    }
  }
  const writeProbeConfig = (cfg: Record<string, string>): void => {
    fs.writeFileSync(probeConfigFile, JSON.stringify(selfsteer.normalizeGateConfig(cfg), null, 2), 'utf8')
  }
  const probeFor = (repo: string | null): string | null =>
    repo ? selfsteer.gateForRepo(readProbeConfig(), repo) : null

  // FP.7: Apply-Modus pro Repo (Default 'merge'; opt-in 'pr' = Branch pushen + Draft-PR statt main-Merge).
  const applyModeFile = path.join(app.getPath('userData'), 'selfsteer-apply-modes.json')
  const readApplyModes = (): Record<string, 'pr'> => {
    try {
      return selfsteer.normalizeApplyModes(JSON.parse(fs.readFileSync(applyModeFile, 'utf8')))
    } catch {
      return {}
    }
  }
  const writeApplyModes = (cfg: Record<string, 'pr'>): void => {
    fs.writeFileSync(applyModeFile, JSON.stringify(selfsteer.normalizeApplyModes(cfg), null, 2), 'utf8')
  }
  const applyModeFor = (repo: string | null): 'merge' | 'pr' =>
    repo ? selfsteer.applyModeForRepo(readApplyModes(), repo) : 'merge'

  ipcMain.handle(IPC.selfsteerStart, async (_event, task: unknown): Promise<SelfSteerStartResult> => {
    if (typeof task !== 'string' || task.trim() === '') return { status: 'error', message: 'Leere Aufgabe.' }
    if (bgJob || autoSession) return { status: 'busy' }
    const repo = targetRepo() // 7.23: gewähltes Projekt (cwd) bzw. GUI-Fallback
    if (!repo) return { status: 'norepo', message: 'Kein Git-Repo gefunden (Ordner mit .git wählen).' }
    if (!selfsteer.isClean(repo)) {
      return { status: 'dirty', message: 'Der Live-Ordner hat uncommittete Änderungen — erst committen/stashen.' }
    }
    // 7.15: nur aus idle starten — ein wartender Lauf (awaiting) darf nicht überschrieben werden (Worktree-Leak).
    if (!steerDispatch({ type: 'begin' })) return { status: 'busy' }
    const guiRepo = appRepoRoot() ?? repo // 7.23: Self-Steering-Agenten kommen IMMER aus dem GUI-Repo
    const baseBranch = selfsteer.currentBranch(repo)
    const id = Date.now().toString(36).slice(-6)
    let wt: { dir: string; branch: string }
    try {
      wt = selfsteer.prepareWorktree(repo, task, id)
    } catch (e) {
      steerDispatch({ type: 'reset' })
      return { status: 'error', message: e instanceof Error ? e.message : String(e) }
    }
    selfSteer = { repo, dir: wt.dir, branch: wt.branch, task, baseBranch }

    const builder = loadAgentDefinition(app.getPath('home'), guiRepo, 'builder')
    // Builder-Exec Stufe 1: enges Steer-MCP (run_gate + run_probe, closure-fixiert) NUR für den Builder —
    // kein offenes Shell. best-effort: scheitert die Erstellung, läuft der Schritt ohne die Tools weiter.
    let builderMcp: { steer: unknown } | undefined
    try {
      builderMcp = {
        steer: await createSteerMcp({ worktreeDir: wt.dir, customGate: customGateFor(repo), probeCommand: probeFor(repo) })
      }
    } catch {
      builderMcp = undefined
    }
    const preamble =
      'Du arbeitest im SELF-STEERING-Modus an deinem EIGENEN Code (Git-Worktree, cwd). Mach NUR die ' +
      'folgende Aufgabe — chirurgisch + minimal, im Stil der Codebase. Lies bei Bedarf ' +
      '`app-brain/architecture.md` + `CLAUDE.md`. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). Du darfst ' +
      'die Tools `run_gate` (Verifikations-Gate) und `run_probe` (read-only Inspektion) zur Selbstkontrolle ' +
      'nutzen. Committe NICHT (das übernimmt das System).\n\nAUFGABE:\n' +
      task

    // Permissiv: im isolierten Worktree ohne Prompts arbeiten (bypassPermissions ruft canUseTool nicht).
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    // bgJob=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
    const session: Session = { abort: new AbortController(), stopped: false }
    startBgJob(session, { kind: 'selfsteer', label: task, since: Date.now() })
    sendSelfSteer({ kind: 'phase', phase: 'running' })
    try {
      await runQuery(preamble, {
        onEvent: (event) => {
          if (!session.stopped) sendSelfSteer({ kind: 'agent', event })
        },
        abortController: session.abort,
        cwd: wt.dir,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: BUILDER_DISABLED, // 7.11: Builder darf Write/Edit (Worktree), aber kein Shell (läuft unprompted)
        agent: builder ?? undefined,
        mcpServers: builderMcp, // Builder-Exec Stufe 1: run_gate + run_probe (closure-fixiert, nur der Builder)
        appBrainCore: readAppBrainCore()
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }

    if (session.stopped) {
      selfsteer.discard(repo, wt.dir, wt.branch)
      selfSteer = null
      steerDispatch({ type: 'reset' })
      return { status: 'aborted' }
    }
    const changed = selfsteer.commitWorktree(wt.dir, `self-steer: ${task.slice(0, 72)}`)
    // Worktree bleibt in beiden Fällen bestehen (auch bei nochange) → awaiting (Freigabe/Verwerfen).
    steerDispatch({ type: 'settle', hasPending: true })
    sendSelfSteer({ kind: 'phase', phase: changed ? 'committed' : 'nochange' })
    return { status: changed ? 'committed' : 'nochange' }
  })

  // ── G5.4 Mehrschritt-Loop: Ziel → Planner zerlegt → Schritte sequentiell (Builder→Gate→Reviewer) ──
  const allowAllTool: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })

  ipcMain.handle(IPC.selfsteerPlan, async (_event, goal: unknown): Promise<PlanResult> => {
    if (typeof goal !== 'string' || goal.trim() === '') return { steps: [] }
    if (bgJob) return { steps: [] }
    const repo = targetRepo() // 7.23: Planner liest das ZIEL-Projekt (cwd) — read-only
    if (!repo) return { steps: [] }
    const planner = loadAgentDefinition(app.getPath('home'), appRepoRoot() ?? repo, 'planner')
    const prompt =
      'Zerlege das folgende ZIEL für die Selbst-Verbesserung dieser App in eine kurze Folge KONKRETER, ' +
      'EINZELN umsetzbarer + verifizierbarer Schritte. Lies bei Bedarf `app-brain/` + `CLAUDE.md`/`PLAN.md`, ' +
      'um realistisch zu planen. HÖCHSTENS 5 Schritte, so wenige wie möglich; jeder Schritt = eine in sich ' +
      'abgeschlossene Änderung. Gib AUSSCHLIESSLICH eine nummerierte Liste aus (eine Zeile pro Schritt), ' +
      'KEINE Einleitung, KEINE Erklärungen.\n\nZIEL:\n' + goal
    const session: Session = { abort: new AbortController(), stopped: false }
    bgJob = session
    let text = ''
    sendSelfSteer({ kind: 'phase', phase: 'planning' })
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (session.stopped) return
          if (event.kind === 'text') text += event.text
          sendSelfSteer({ kind: 'agent', event })
        },
        abortController: session.abort,
        cwd: repo, // Planner liest das LIVE-Repo — read-only (eine Quelle: READ_ONLY_DISABLED)
        permissionMode: 'bypassPermissions',
        canUseTool: allowAllTool,
        disabledTools: READ_ONLY_DISABLED,
        agent: planner ?? undefined,
        appBrainCore: readAppBrainCore()
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
    return { steps: selfsteer.parsePlan(text) }
  })

  ipcMain.handle(
    IPC.selfsteerStartLoop,
    async (_event, goal: unknown, rawSteps: unknown): Promise<LoopResult> => {
      if (typeof goal !== 'string' || goal.trim() === '') return { status: 'error', reason: 'Leeres Ziel.' }
      if (bgJob || autoSession) return { status: 'busy' }
      const repo = targetRepo() // 7.23: gewähltes Projekt (cwd) bzw. GUI-Fallback
      if (!repo) return { status: 'norepo' }
      if (!selfsteer.isClean(repo)) {
        return { status: 'dirty', reason: 'Der Live-Ordner hat uncommittete Änderungen — erst committen/stashen.' }
      }
      const steps = selfsteer.normalizeLoopSteps(rawSteps, 5)
      if (steps.length === 0) return { status: 'error', reason: 'Keine gültigen Schritte.' }
      // 7.15: nur aus idle starten — wartenden Lauf nicht überschreiben.
      if (!steerDispatch({ type: 'begin' })) return { status: 'busy' }

      const guiRepo = appRepoRoot() ?? repo // 7.23: Agenten aus dem GUI-Repo
      const baseBranch = selfsteer.currentBranch(repo)
      const id = Date.now().toString(36).slice(-6)
      let wt: { dir: string; branch: string }
      try {
        wt = selfsteer.prepareWorktree(repo, goal, id)
      } catch (e) {
        steerDispatch({ type: 'reset' })
        return { status: 'error', reason: e instanceof Error ? e.message : String(e) }
      }
      selfSteer = { repo, dir: wt.dir, branch: wt.branch, task: goal, steps: 0, baseBranch }

      const session: Session = { abort: new AbortController(), stopped: false }
      const builder = loadAgentDefinition(app.getPath('home'), guiRepo, 'builder')
      const reviewer = loadAgentDefinition(app.getPath('home'), guiRepo, 'reviewer')
      const total = steps.length
      let completed = 0
      let lastGoodRef = selfsteer.revParseHead(wt.dir) // = main-Stand auf dem Branch
      let stoppedAt: number | undefined
      let reason: string | undefined
      const perStep: SelfSteerStepRecord[] = [] // 7.17 Audit

      const stepEv = (
        index: number,
        phase: 'building' | 'gating' | 'reviewing' | 'passed' | 'failed',
        verdict?: 'pass' | 'fail' | 'unknown'
      ): void => sendSelfSteer({ kind: 'step', index, total, title: steps[index - 1], phase, verdict })

      // Builder-Exec Stufe 1: enges Steer-MCP (run_gate + run_probe, closure-fixiert) NUR für den Builder —
      // kein offenes Shell. best-effort: scheitert die Erstellung, läuft der Loop ohne das Tool weiter.
      let builderMcp: { steer: unknown } | undefined
      try {
        builderMcp = {
          steer: await createSteerMcp({ worktreeDir: wt.dir, customGate: customGateFor(repo), probeCommand: probeFor(repo) })
        }
      } catch {
        builderMcp = undefined
      }

      // bgJob=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
      startBgJob(session, { kind: 'selfsteer', label: goal, since: Date.now() })
      try {
        for (let i = 0; i < total; i++) {
          if (session.stopped) {
            stoppedAt = i + 1
            reason = 'Abgebrochen.'
            break
          }
          const stepNo = i + 1
          const step = steps[i]

          // ── Builder ──
          stepEv(stepNo, 'building')
          const preamble =
            'Du arbeitest im SELF-STEERING-MEHRSCHRITT-MODUS an deinem EIGENEN Code (Git-Worktree, cwd). ' +
            'Frühere Schritte sind bereits committet — bau darauf auf. Mach NUR den folgenden Schritt — ' +
            'chirurgisch + minimal, im Stil der Codebase. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). ' +
            'Committe NICHT (das System committet).\n\n' +
            `SCHRITT ${stepNo}/${total}:\n${step}\n\nGESAMTZIEL (Kontext):\n${goal}`
          await runQuery(preamble, {
            onEvent: (event) => {
              if (!session.stopped) sendSelfSteer({ kind: 'agent', event })
            },
            abortController: session.abort,
            cwd: wt.dir,
            permissionMode: 'bypassPermissions',
            canUseTool: allowAllTool,
            disabledTools: BUILDER_DISABLED, // 7.11: Builder darf Write/Edit (Worktree), aber kein Shell (läuft unprompted)
            agent: builder ?? undefined,
            mcpServers: builderMcp, // Builder-Exec Stufe 1: run_gate + run_probe (closure-fixiert, nur der Builder)
            appBrainCore: readAppBrainCore()
          })
          if (session.stopped) {
            stoppedAt = stepNo
            reason = 'Abgebrochen.'
            break
          }

          const changed = selfsteer.commitWorktree(wt.dir, `self-steer ${stepNo}/${total}: ${step.slice(0, 56)}`)
          let gateOk: boolean | undefined
          let verdict: 'pass' | 'fail' | 'unknown' | undefined
          let stepReviewNote: string | undefined
          if (changed) {
            // ── Gate ──
            stepEv(stepNo, 'gating')
            const gate = await selfsteer.runGate(wt.dir, (text) => sendSelfSteer({ kind: 'gate', text }), customGateFor(repo))
            gateOk = gate.ok
            if (selfSteer) {
              selfSteer.gateOk = gate.ok
              selfSteer.gated = gate.gated // 7.23: kein echtes Gate → später kein Auto-Apply
            }
            if (gate.ok) {
              // ── Reviewer (nur den Schritt-Diff) ──
              stepEv(stepNo, 'reviewing')
              const stepDiff = selfsteer.getStepDiff(wt.dir)
              let rtext = ''
              const reviewPrompt =
                'Du bist ein ADVERSARIALER Code-Reviewer (frischer Blick, QA = Bug-Jagd, keine Bestätigung). Prüfe ' +
                `NUR diesen einen Schritt (${stepNo}/${total}) streng: Bugs, Regressionen, Stil-/Konventionsbrüche ` +
                '(CLAUDE.md), Secrets unangetastet. Lies betroffene Dateien (cwd). Gib ZUERST kurz die Befunde, ' +
                'DANN als ALLERLETZTE Zeile exakt `VERDICT: PASS` oder `VERDICT: FAIL`.\n\nSCHRITT:\n' +
                step + '\n\nDIFF:\n' + stepDiff
              await runQuery(reviewPrompt, {
                onEvent: (event) => {
                  if (session.stopped) return
                  if (event.kind === 'text') rtext += event.text
                  sendSelfSteer({ kind: 'review', event })
                },
                abortController: session.abort,
                cwd: wt.dir,
                permissionMode: 'bypassPermissions',
                canUseTool: allowAllTool,
                disabledTools: READ_ONLY_DISABLED,
                agent: reviewer ?? undefined,
                appBrainCore: readBrainContext(wt.dir) // 7.21: Lessons-Karten → Diff gegen vergangene Fehler prüfen
              })
              verdict = selfsteer.parseVerdict(rtext)
              stepReviewNote = rtext.trim() || undefined
              if (selfSteer) {
                selfSteer.verdict = verdict
                selfSteer.reviewNote = stepReviewNote
              }
            }
          }

          const outcome = selfsteer.decideFixedStep(stepNo, { changed, gateOk, verdict })
          if (outcome.phase === 'failed') {
            stepEv(stepNo, 'failed', verdict)
            perStep.push({ title: step, outcome: 'failed', verdict, reviewNote: stepReviewNote })
            stoppedAt = stepNo
            reason = outcome.reason
            break
          }
          stepEv(stepNo, 'passed', verdict)
          perStep.push({ title: step, outcome: 'passed', verdict, reviewNote: stepReviewNote })
          lastGoodRef = selfsteer.revParseHead(wt.dir)
          completed = stepNo
        }
      } finally {
        session.abort.abort()
        endBgJob(session)
      }

      // Branch auf die verifizierten Schritte zurücksetzen (fehlgeschlagener/abgebrochener Commit + Reste raus).
      selfsteer.resetHard(wt.dir, lastGoodRef)
      if (selfSteer) {
        selfSteer.steps = completed
        selfSteer.perStep = perStep // 7.17 Audit
        selfSteer.stoppedReason = reason
      }

      const fin = selfsteer.finalizeLoop({ completed, stoppedAt, reason, emptyReason: 'Kein Schritt bestanden.' })
      if (fin.discard) {
        // 7.22b: gescheiterter Lauf (nichts verifiziert) hinterlässt einen Fehler-Stub (schließt das
        // 7.17-completed===0-Loch) → Lerngrundlage fürs /dream. VOR dem Nullen, damit gateOk noch da ist.
        writeBrainStub({
          kind: 'selfsteer',
          title: goal,
          outcome: selfSteer?.gateOk === false ? 'gatefail' : 'discarded',
          note: buildFailNote(reason, perStep.filter((s) => s.outcome === 'failed').map((s) => s.title))
        })
        // Nichts Verifiziertes — Worktree wegräumen, nichts anzuwenden.
        selfsteer.discard(repo, wt.dir, wt.branch)
        selfSteer = null
      } else {
        sendSelfSteer({ kind: 'phase', phase: 'committed' })
      }
      steerDispatch({ type: 'settle', hasPending: !fin.discard }) // running → awaiting (Änderungen) bzw. idle
      return fin.result
    }
  )

  // ── G5.5 Autonomer Loop: Decider entscheidet jeden Schritt; Selbstkorrektur (1×); Cap 8; manueller Apply ──
  ipcMain.handle(IPC.selfsteerStartAgentic, async (_event, goal: unknown): Promise<LoopResult> => {
    if (typeof goal !== 'string' || goal.trim() === '') return { status: 'error', reason: 'Leeres Ziel.' }
    if (bgJob || autoSession) return { status: 'busy' }
    const repo = targetRepo() // 7.23: gewähltes Projekt (cwd) bzw. GUI-Fallback
    if (!repo) return { status: 'norepo' }
    if (!selfsteer.isClean(repo)) {
      return { status: 'dirty', reason: 'Der Live-Ordner hat uncommittete Änderungen — erst committen/stashen.' }
    }
    // 7.15: nur aus idle starten — wartenden Lauf nicht überschreiben.
    if (!steerDispatch({ type: 'begin' })) return { status: 'busy' }
    const guiRepo = appRepoRoot() ?? repo // 7.23: Agenten aus dem GUI-Repo
    const baseBranch = selfsteer.currentBranch(repo)
    const id = Date.now().toString(36).slice(-6)
    let wt: { dir: string; branch: string }
    try {
      wt = selfsteer.prepareWorktree(repo, goal, id)
    } catch (e) {
      steerDispatch({ type: 'reset' })
      return { status: 'error', reason: e instanceof Error ? e.message : String(e) }
    }
    selfSteer = { repo, dir: wt.dir, branch: wt.branch, task: goal, steps: 0, baseBranch }

    // session früh deklarieren; bgJob=session aber erst vor try setzen.
    const session: Session = { abort: new AbortController(), stopped: false }
    const builder = loadAgentDefinition(app.getPath('home'), guiRepo, 'builder')
    const reviewer = loadAgentDefinition(app.getPath('home'), guiRepo, 'reviewer')
    const decider = loadAgentDefinition(app.getPath('home'), guiRepo, 'decider')

    // bgJob=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
    startBgJob(session, { kind: 'selfsteer', label: goal, since: Date.now() })
    let outcome
    try {
      // 7.25b: der autonome Loop lebt jetzt electron-frei in selfsteer-agentic.ts (eine Wahrheit für GUI + Headless).
      outcome = await runAgenticLoop({
        repo,
        worktreeDir: wt.dir,
        branch: wt.branch,
        baseBranch,
        goal,
        core: readAppBrainCore(), // Builder
        reviewerBrain: readBrainContext(wt.dir), // 7.21: Lessons-Karten → Diff gegen vergangene Fehler prüfen
        deciderBrain: readBrainContext(wt.dir, goal, 'autonomous'), // Decider: Kern + KARTE (map-only, kein Read)
        builder,
        reviewer,
        decider,
        builderDisabled: BUILDER_DISABLED, // 7.11: Builder darf Write/Edit (Worktree), aber kein Shell
        readOnlyDisabled: READ_ONLY_DISABLED, // Decider/Reviewer: read-only
        session,
        onEvent: sendSelfSteer, // Fortschritt live in den Renderer
        customGate: customGateFor(repo), // CG: Gate-Befehl für Nicht-npm-Fremd-Projekte
        probeCommand: probeFor(repo) // Builder-Exec Stufe 1: read-only Probe-Befehl
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }

    selfsteer.resetHard(wt.dir, outcome.lastGoodRef) // Sicherheitsnetz: Branch = nur verifizierte Schritte
    if (selfSteer) {
      selfSteer.steps = outcome.completed
      selfSteer.perStep = outcome.perStep // 7.17 Audit
      selfSteer.stoppedReason = outcome.reason
      selfSteer.gateOk = outcome.gateOk
      selfSteer.gated = outcome.gated // 7.23: kein echtes Gate → kein Auto-Apply
      selfSteer.verdict = outcome.verdict
      selfSteer.reviewNote = outcome.reviewNote
    }

    const fin = selfsteer.finalizeLoop({
      completed: outcome.completed,
      stoppedAt: outcome.stoppedAt,
      reason: outcome.reason,
      emptyReason: 'Kein Schritt verifiziert.'
    })
    if (fin.discard) {
      // 7.22b: gescheiterter autonomer Lauf hinterlässt einen Fehler-Stub (schließt das 7.17-completed===0-Loch).
      writeBrainStub({
        kind: 'selfsteer',
        title: goal,
        outcome: outcome.gateOk === false ? 'gatefail' : 'discarded',
        note: buildFailNote(outcome.reason, outcome.perStep.filter((s) => s.outcome === 'failed').map((s) => s.title))
      })
      selfsteer.discard(repo, wt.dir, wt.branch)
      selfSteer = null
    } else {
      sendSelfSteer({ kind: 'phase', phase: 'committed' })
    }
    steerDispatch({ type: 'settle', hasPending: !fin.discard }) // running → awaiting (Änderungen) bzw. idle
    return fin.result
  })

  // 7.25: Vorschlags-Modus — der Decider als read-only BERATER. Liest PLAN/Gehirn/git-Status des Ziel-Projekts
  // und schlägt den nächsten Schritt vor (oder DONE). KEIN Worktree, KEINE Ausführung, KEINE Mutation.
  ipcMain.handle(IPC.selfsteerAdvise, async (_event, goal: unknown): Promise<AdviseResult> => {
    if (bgJob) return { status: 'busy' }
    const repo = targetRepo()
    if (!repo) return { status: 'norepo' }
    const decider = loadAgentDefinition(app.getPath('home'), appRepoRoot() ?? repo, 'decider')
    const goalStr = typeof goal === 'string' && goal.trim() ? goal.trim() : ''
    const status = selfsteer.isClean(repo) ? '(sauber)' : '(uncommittete Änderungen vorhanden)'
    const prompt =
      'Du bist BERATER (read-only) — du führst NICHTS aus und änderst NICHTS. Lies das Projekt im cwd ' +
      '(`PLAN.md`/`CLAUDE.md`, das Projekt-Gehirn `vault/`, ggf. `git status`) und schlage den EINEN nächsten ' +
      'konkreten, einzeln umsetzbaren + verifizierbaren Schritt vor — ODER gib exakt `DONE` aus, wenn nichts ' +
      'Sinnvolles offen ist (nichts erfinden!). Gib NUR EINE Zeile aus: der Schritt als kurze Anweisung oder `DONE`.' +
      `\n\nArbeitsbaum: ${status}` +
      (goalStr ? `\n\nGESAMTZIEL (Kontext):\n${goalStr}` : '')
    const session: Session = { abort: new AbortController(), stopped: false }
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    bgJob = session
    let text = ''
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (!session.stopped && event.kind === 'text') text += event.text
        },
        abortController: session.abort,
        cwd: repo, // Ziel-Projekt read-only erkunden
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: READ_ONLY_DISABLED, // Berater darf NICHT schreiben/ausführen (kein Write/Edit/Bash)
        agent: decider ?? undefined,
        appBrainCore: readBrainContext(repo)
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
    const d = selfsteer.parseNextStep(text)
    return d.done || !d.step ? { status: 'done' } : { status: 'step', step: d.step }
  })

  // G5.1: autonome Ziel-Wahl. Der Decider (read-only) wählt aus dem Backlog (PLAN/Verbesserungen/vault/git)
  // EIN kleines, gate-verifizierbares, SICHERES Ziel — oder DONE. Dreifaches Netz: Prompt-Verbotsliste +
  // reiner `isSafeAutoGoal`-Nachfilter (+ später No-Merge/Apply-Guards). Der Aufrufer hält den bgJob-Slot
  // (G5.1-Handler unten bzw. der Auto-Loop in G5.2) → diese Funktion verwaltet den Slot NICHT selbst.
  async function chooseAutoGoal(repo: string, session: Session): Promise<{ done: boolean; goal?: string; rejected?: string }> {
    const decider = loadAgentDefinition(app.getPath('home'), appRepoRoot() ?? repo, 'decider')
    const status = selfsteer.isClean(repo) ? '(sauber)' : '(uncommittete Änderungen vorhanden)'
    // Sprint C: bereits probierte Ziele DIESES Repos (aus den Lauf-Records) → Decider wählt sie nicht erneut.
    const triedGoals = selfsteer.formatTriedGoals(
      readSelfsteerRuns(appRepoRoot(), 50)
        .filter((r) => r.repo === repo)
        .map((r) => ({ goal: r.goal, outcome: r.outcome }))
    )
    // FP.2: adaptiver Prompt — GUI-Checkliste fürs Eigen-Repo, sonst generische, stack-passende Ziele (Profil).
    const prompt = selfsteer.buildDeciderPrompt({
      isGui: repo === appRepoRoot(),
      profile: brainfs.readProjectProfile(repo),
      status,
      triedGoals
    })
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    let text = ''
    await runQuery(prompt, {
      onEvent: (event) => {
        if (!session.stopped && event.kind === 'text') text += event.text
      },
      abortController: session.abort,
      cwd: repo,
      permissionMode: 'bypassPermissions',
      canUseTool: allowAll,
      disabledTools: READ_ONLY_DISABLED,
      agent: decider ?? undefined,
      appBrainCore: readBrainContext(repo)
    })
    const d = selfsteer.parseNextStep(text)
    if (d.done || !d.step) return { done: true }
    if (!selfsteer.isSafeAutoGoal(d.step)) return { done: true, rejected: d.step } // unsicher → Grund mitgeben
    return { done: false, goal: d.step }
  }

  ipcMain.handle(IPC.selfsteerAutoGoal, async (): Promise<AdviseResult> => {
    if (bgJob) return { status: 'busy' }
    const repo = targetRepo()
    if (!repo) return { status: 'norepo' }
    const session: Session = { abort: new AbortController(), stopped: false }
    bgJob = session
    try {
      const r = await chooseAutoGoal(repo, session)
      return r.done || !r.goal ? { status: 'done' } : { status: 'step', step: r.goal }
    } finally {
      session.abort.abort()
      endBgJob(session)
    }
  })

  // G5.2/G5.3: AUTONOMER Auto-Loop — der Decider wählt nacheinander sichere Ziele und arbeitet sie ab (Worktree →
  // Gate → Reviewer), live im SelfSteerView. KEIN Auto-Merge: verifizierte Ziele bleiben als Branch zum Review,
  // erfolglose werden verworfen. Harte Caps (maxGoals + Zeitbudget), Stop via jobs.stop(). Hält den bgJob-Slot
  // durchgehend; pro Ziel ein begin→…→reset-Zyklus. `applyChange` wird hier NIE aufgerufen (strukturell no-merge).
  // Als Funktion (nicht nur Handler), damit der Scheduler-Tick (G5.3) EXAKT denselben Lauf-Body wiederverwendet.
  async function runAutoSession(maxGoals: number, minutes: number): Promise<AutoSessionResult> {
    if (bgJob || autoSession) return { status: 'busy', goals: [] }
    const repo = targetRepo()
    if (!repo) return { status: 'norepo', goals: [] }
    if (!selfsteer.isClean(repo)) return { status: 'dirty', goals: [] }
    const guiRepo = appRepoRoot() ?? repo
    const builder = loadAgentDefinition(app.getPath('home'), guiRepo, 'builder')
    const reviewer = loadAgentDefinition(app.getPath('home'), guiRepo, 'reviewer')
    const decider = loadAgentDefinition(app.getPath('home'), guiRepo, 'decider')
    const session: Session = { abort: new AbortController(), stopped: false }
    autoSession = session
    sendSelfSteer({ kind: 'autoSession', running: true }) // G5.3: Live-Anzeige (auch für Scheduler-Läufe)
    startBgJob(session, { kind: 'selfsteer', label: `Auto-Verbessern (≤${maxGoals} Ziele)`, since: Date.now() })
    const deadline = Date.now() + minutes * 60_000
    const goals: AutoGoalRecord[] = []
    let lastGoalWasDone = false
    let missionComplete = false // Sprint C: Autonomie meldete „nichts Offenes/Sicheres mehr"
    let reason: string | undefined
    // Sprint B: Cross-Session-Gedächtnis dieses Repos laden (gegen Amnesie). Best-effort: bei FS-Problemen
    // ein leeres Ledger → der Lauf ist davon unabhängig.
    let ledger = mission.readLedger(missionLedgerFile, repo)
    try {
      while (
        selfsteer.autoLoopContinue(
          { stopped: session.stopped, deadline, goalsDone: goals.length, maxGoals, lastGoalWasDone, missionComplete },
          Date.now()
        )
      ) {
        // 1) autonom ein sicheres Ziel wählen (read-only; gemeinsame Session → Stop wirkt)
        const choice = await chooseAutoGoal(repo, session)
        if (session.stopped) { reason = 'Gestoppt.'; break }
        if (choice.done || !choice.goal) {
          lastGoalWasDone = true
          if (choice.rejected) {
            reason = `Decider-Vorschlag war unsicher (verworfen): „${choice.rejected}"`
          } else {
            reason = 'Kein sicheres, offenes Ziel gefunden.'
            missionComplete = true // Sprint C: sauberer Mission-Abschluss (Stop-Grund + Ergebnis-Flag)
            // Sprint B: Mission-Abschluss — die Autonomie meldet „nichts Offenes/Sicheres mehr". Marker setzen
            // und EINMALIG (nur beim Übergang aktiv→abgeschlossen) einen kuratierbaren Stub schreiben, damit
            // wiederholte Leerlauf-Ticks die daily/-Notizen nicht zuspammen.
            const wasComplete = ledger.completedAt !== null
            ledger = mission.markCompleted(ledger, Date.now())
            mission.writeLedger(missionLedgerFile, ledger)
            if (!wasComplete) {
              writeBrainStub({
                kind: 'selfsteer',
                title: 'Mission abgeschlossen — kein offenes sicheres Ziel mehr',
                note: `${goals.length} Ziel(e) in dieser Session · ${ledger.done.length} verifizierte Schritte kumuliert (Mission-Ledger).`
              })
            }
          }
          break
        }
        const goal = choice.goal
        sendSelfSteer({ kind: 'autoGoal', index: goals.length + 1, goal })
        // 2) ein Ziel abarbeiten — begin → Loop → record → reset. KEIN Merge.
        if (!steerDispatch({ type: 'begin' })) { reason = 'Zustand belegt.'; break }
        const baseBranch = selfsteer.currentBranch(repo)
        const id = Date.now().toString(36).slice(-6)
        // G5.4: Audit pro Ziel in appRepoRoot/.selfsteer-runs (wie die Headless-CLI) → erscheint in der
        // Nachtläufe-Sektion + Recap. Best-effort: FS-Fehler brechen den autonomen Lauf nie ab.
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const audit = openAutoRunAudit(appRepoRoot(), stamp, id)
        let wt: { dir: string; branch: string }
        try {
          wt = selfsteer.prepareWorktree(repo, goal, id)
        } catch {
          steerDispatch({ type: 'reset' })
          goals.push({ goal, completed: 0 })
          continue
        }
        selfSteer = { repo, dir: wt.dir, branch: wt.branch, task: goal, steps: 0, baseBranch }
        let completed = 0
        try {
          const outcome = await runAgenticLoop({
            repo, worktreeDir: wt.dir, branch: wt.branch, baseBranch, goal,
            core: readAppBrainCore(),
            reviewerBrain: readBrainContext(wt.dir),
            deciderBrain: readBrainContext(wt.dir, goal, 'autonomous'), // Decider: Kern + KARTE (map-only)
            builder, reviewer, decider,
            builderDisabled: BUILDER_DISABLED,
            readOnlyDisabled: READ_ONLY_DISABLED,
            session,
            onEvent: (e) => { audit.appendEvent(e); sendSelfSteer(e) },
            deadline,
            customGate: customGateFor(repo),
            probeCommand: probeFor(repo),
            priorDone: mission.priorDoneFor(ledger) // Sprint B: Cross-Session-Erledigtes in den Decider speisen
          })
          selfsteer.resetHard(wt.dir, outcome.lastGoodRef)
          completed = outcome.completed
          // Sprint B: verifizierte Schritt-Titel ins Ledger (dedupe/cap intern) → künftige Läufe wiederholen sie nicht.
          // Aufgezeichnet wird beim Worktree-VERIFY (Gate+Reviewer grün), nicht beim Merge — das Ledger ist ein
          // HINWEIS, nicht die Wahrheit (Leitsatz „cursor is hint-not-truth"). Da nur behaltene Ziele (completed>0)
          // passierte Schritte haben, verschmutzen verworfene Ziele es nicht; nur die menschliche Freigabe ist die
          // Wahrheit. (Verwirft der Mensch später einen awaiting-review-Branch, bleibt der Hinweis bewusst stehen.)
          const passedTitles = outcome.perStep.filter((s) => s.outcome === 'passed').map((s) => s.title)
          if (passedTitles.length > 0) {
            ledger = mission.recordDone(ledger, passedTitles, Date.now())
            mission.writeLedger(missionLedgerFile, ledger)
          }
          const disposition = selfsteer.autoLoopDispositionAfterGoal({ completed })
          if (disposition === 'discard') {
            writeBrainStub({
              kind: 'selfsteer',
              title: goal,
              outcome: outcome.gateOk === false ? 'gatefail' : 'discarded',
              note: buildFailNote(outcome.reason, outcome.perStep.filter((s) => s.outcome === 'failed').map((s) => s.title))
            })
            selfsteer.discard(repo, wt.dir, wt.branch)
          } else {
            // verifiziert → Branch BEHALTEN (kein Merge), Worktree freigeben
            selfsteer.keepBranchReleaseWorktree(repo, wt.dir)
          }
          // G5.4: Abschluss-Summary (kein Auto-Merge → applied immer false; Diff nur für behaltene Branches).
          // Der Diff wird DEFENSIV ermittelt: ein Fehler hier darf NICHT in den inneren catch fallen (der
          // würde sonst einen bereits behaltenen Branch verwerfen) — der Audit beeinflusst das Ergebnis nie.
          const kept = disposition === 'keep-branch'
          let diffStat = ''
          if (kept) {
            try { diffStat = selfsteer.getDiff(repo, wt.branch, baseBranch).slice(0, 20000) } catch { /* Audit ohne Diff */ }
          }
          audit.finalize({
            when: new Date().toISOString(),
            goal, repo, baseBranch,
            branch: kept ? wt.branch : null,
            outcome: kept ? 'awaiting-review' : outcome.gateOk === false ? 'gatefail' : 'discarded',
            completed: outcome.completed,
            stoppedAt: outcome.stoppedAt ?? null,
            reason: outcome.reason ?? null,
            verdict: outcome.verdict ?? null,
            gated: outcome.gated ?? null,
            applied: false,
            applyErr: null,
            applyBlocked: null,
            perStep: outcome.perStep,
            eventsFile: audit.eventsFile,
            diffStat,
            usage: selfSteer?.usage, // FP.8: Verbrauch dieses Auto-Ziels
            reviewNote: outcome.reviewNote ?? null
          })
        } catch {
          try { selfsteer.discard(repo, wt.dir, wt.branch) } catch { /* Rest bleibt im Temp */ }
        }
        selfSteer = null
        steerDispatch({ type: 'reset' })
        goals.push({ goal, completed })
      }
    } catch (e) {
      // robust: der Loop darf NIE nach außen werfen (Scheduler ruft fire-and-forget) → End-Event sicher feuern.
      reason = reason ?? (e instanceof Error ? e.message : 'Fehler im Auto-Lauf')
    } finally {
      session.abort.abort()
      endBgJob(session)
      autoSession = null
    }
    const result: AutoSessionResult = { status: session.stopped ? 'stopped' : 'done', goals, reason, missionComplete }
    sendSelfSteer({ kind: 'autoSession', running: false, goals }) // G5.3: Lauf-Ende → Live-Anzeige zurücksetzen
    return result
  }

  ipcMain.handle(IPC.selfsteerStartAuto, async (_event, optsRaw: unknown): Promise<AutoSessionResult> => {
    const o = (optsRaw && typeof optsRaw === 'object' ? optsRaw : {}) as { maxGoals?: unknown; minutes?: unknown }
    const clampOpt = (v: unknown, lo: number, hi: number, def: number): number => {
      const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : def
      return Math.max(lo, Math.min(hi, n))
    }
    return runAutoSession(clampOpt(o.maxGoals, 1, 20, 3), clampOpt(o.minutes, 1, 240, 30))
  })

  // G5.3: Zeitplan lesen/speichern + Heartbeat-Tick. Der Tick wird vom Renderer per setInterval gepingt
  // (NUR bei offener App — ehrlicher Hinweis in der UI; echte Nachtläufe = `npm run selfsteer:batch`).
  // Reentrancy: ein laufender Auto-Lauf hält bgJob/autoSession → Tick überspringt; lastRun wird VOR dem
  // Start persistiert → dichte Ticks lösen keinen Doppelstart aus.
  ipcMain.handle(IPC.selfsteerScheduleGet, async (): Promise<ScheduleConfig> => readSchedule())
  ipcMain.handle(IPC.selfsteerScheduleSet, async (_e, raw: unknown): Promise<ScheduleConfig> => writeSchedule(raw))
  ipcMain.handle(IPC.selfsteerScheduleTick, async (): Promise<{ ran: boolean }> => {
    if (bgJob || autoSession) return { ran: false } // ein Lauf hält bereits den Slot → Tick überspringen
    const cfg = readSchedule()
    if (!selfsteer.isScheduleDue(cfg, Date.now())) return { ran: false }
    const repo = targetRepo()
    if (!repo || !selfsteer.isClean(repo)) return { ran: false } // kein/dirty Repo → nicht starten (kein lastRun-Reset)
    writeSchedule({ ...cfg, lastRun: Date.now() }) // ZUERST lastRun setzen (Doppelstart-Schutz), dann starten
    void runAutoSession(cfg.maxGoals, cfg.timeBudgetMinutes).catch(() => {}) // fire-and-forget; Events streamen
    return { ran: true }
  })

  // CG: Custom-Gate-Befehl des aktiven Repos lesen/setzen (für Nicht-npm-Fremd-Projekte). Leer = löschen.
  ipcMain.handle(IPC.selfsteerGateConfigGet, async (): Promise<string> => {
    const repo = targetRepo()
    return repo ? selfsteer.gateForRepo(readGateConfig(), repo) ?? '' : ''
  })
  ipcMain.handle(IPC.selfsteerGateConfigSet, async (_e, command: unknown): Promise<string> => {
    const repo = targetRepo()
    if (!repo) return ''
    const cfg = readGateConfig()
    const cmd = typeof command === 'string' ? command.trim() : ''
    if (cmd === '') delete cfg[repo]
    else cfg[repo] = cmd
    writeGateConfig(cfg)
    return cmd
  })

  // Builder-Exec Stufe 1: read-only Probe-Befehl des aktiven Repos lesen/setzen. Leer = löschen.
  ipcMain.handle(IPC.selfsteerProbeConfigGet, async (): Promise<string> => {
    const repo = targetRepo()
    return repo ? selfsteer.gateForRepo(readProbeConfig(), repo) ?? '' : ''
  })
  ipcMain.handle(IPC.selfsteerProbeConfigSet, async (_e, command: unknown): Promise<string> => {
    const repo = targetRepo()
    if (!repo) return ''
    const cfg = readProbeConfig()
    const cmd = typeof command === 'string' ? command.trim() : ''
    if (cmd === '') delete cfg[repo]
    else cfg[repo] = cmd
    writeProbeConfig(cfg)
    return cmd
  })

  // FP.7: Apply-Modus des aktiven Repos lesen/setzen ('merge' default | 'pr' opt-in).
  ipcMain.handle(IPC.selfsteerApplyModeGet, async (): Promise<'merge' | 'pr'> => applyModeFor(targetRepo()))
  ipcMain.handle(IPC.selfsteerApplyModeSet, async (_e, mode: unknown): Promise<'merge' | 'pr'> => {
    const repo = targetRepo()
    if (!repo) return 'merge'
    const m = selfsteer.normalizeApplyMode(mode)
    const cfg = readApplyModes()
    if (m === 'pr') cfg[repo] = 'pr'
    else delete cfg[repo]
    writeApplyModes(cfg)
    return m
  })

  ipcMain.handle(IPC.selfsteerGate, async (): Promise<GateResult> => {
    // 7.15: Gate ist ein Sub-Schritt — nur aus awaiting; awaiting→running sperrt parallelen Apply/Review.
    if (!selfSteer || !steerDispatch({ type: 'subBegin' })) return { ok: false }
    try {
      const res = await selfsteer.runGate(selfSteer.dir, (text) => sendSelfSteer({ kind: 'gate', text }), customGateFor(selfSteer.repo))
      if (selfSteer) {
        selfSteer.gateOk = res.ok // für Verlauf-Outcome (gatefail vs. discarded)
        selfSteer.gated = res.gated // 7.23: kein echtes Gate → kein Auto-Apply
      }
      return res
    } finally {
      steerDispatch({ type: 'settle', hasPending: true }) // running → awaiting (Lauf bleibt zur Entscheidung)
    }
  })

  // G5.2: Reviewer-Agent (Doer≠Judge) — eigener read-only-Lauf prüft den Diff VOR der Freigabe.
  ipcMain.handle(IPC.selfsteerReview, async (): Promise<ReviewResult> => {
    // bgJob zuerst prüfen — kein zweiter Hintergrund-Lauf parallel (der Review belegt den bg-Slot selbst).
    if (!selfSteer || bgJob) return { verdict: 'unknown' }
    const ss = selfSteer
    const diff = selfsteer.getDiff(ss.repo, ss.branch, ss.baseBranch)
    if (diff.trim() === '') return { verdict: 'unknown' }
    // 7.15: Review ist ein Sub-Schritt — nur aus awaiting; awaiting→running sperrt parallelen Apply/Gate.
    if (!steerDispatch({ type: 'subBegin' })) return { verdict: 'unknown' }
    sendSelfSteer({ kind: 'phase', phase: 'reviewing' })
    const reviewer = loadAgentDefinition(app.getPath('home'), ss.repo, 'reviewer')
    const prompt =
      'Du bist ein ADVERSARIALER Code-Reviewer mit frischem Blick (kein Autor-Kontext, QA = Bug-Jagd, ' +
      'keine Bestätigung). Prüfe die folgende Self-Steering-Änderung im aktuellen Worktree (cwd) streng: ' +
      'Bugs, Regressionen, Stil-/Konventionsbrüche (CLAUDE.md), und ob Secrets unangetastet sind ' +
      '(`.env*`/`.mcp.json` dürfen NICHT im Diff sein). Lies betroffene Dateien zur Kontrolle. Gib ZUERST ' +
      'kurz deine Befunde, DANN als ALLERLETZTE Zeile exakt `VERDICT: PASS` (sauber) oder `VERDICT: FAIL` ' +
      '(Probleme gefunden).\n\nDIFF:\n' +
      diff

    const session: Session = { abort: new AbortController(), stopped: false }
    bgJob = session
    let text = ''
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    try {
      await runQuery(prompt, {
        onEvent: (event) => {
          if (session.stopped) return
          if (event.kind === 'text') text += event.text
          sendSelfSteer({ kind: 'review', event })
        },
        abortController: session.abort,
        cwd: ss.dir,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: READ_ONLY_DISABLED, // Reviewer ist read-only (catalog erzwingt tools: nicht)
        agent: reviewer ?? undefined,
        appBrainCore: readBrainContext(ss.dir) // 7.21: Lessons-Karten → Diff gegen vergangene Fehler prüfen
      })
    } finally {
      session.abort.abort()
      endBgJob(session)
      steerDispatch({ type: 'settle', hasPending: true }) // running → awaiting (Lauf bleibt zur Entscheidung)
    }
    const verdict = selfsteer.parseVerdict(text)
    if (selfSteer) {
      selfSteer.verdict = verdict
      selfSteer.reviewNote = text.trim() || undefined
    }
    return { verdict, reviewNote: text.trim() || undefined }
  })

  ipcMain.handle(IPC.selfsteerDiff, (): string =>
    selfSteer ? selfsteer.getDiff(selfSteer.repo, selfSteer.branch, selfSteer.baseBranch) : ''
  )

  ipcMain.handle(IPC.selfsteerApply, (_event, auto: unknown, force: unknown): ApplyResultMsg => {
    // 7.15: nur im Zustand awaiting anwendbar — nicht während ein Lauf/Sub-Schritt (running) läuft.
    if (!selfSteer || steerPhase !== 'awaiting') return { status: 'error', message: 'Kein aktiver Lauf.' }
    const ss = selfSteer
    const diff = selfsteer.getDiff(ss.repo, ss.branch, ss.baseBranch)
    // Secrets (.env*/.mcp.json) werden NIE angewandt — weder automatisch noch manuell, nicht erzwingbar.
    if (selfsteer.touchesSecrets(diff)) {
      return { status: 'blocked', reason: 'Diff berührt Secrets (.env*/.mcp.json) — niemals anwendbar.' }
    }
    if (auto === true) {
      // 7.23: ohne echtes Gate (kein verify/build im Ziel-Projekt) NIE automatisch anwenden — nur manuell.
      if (ss.gated === false) {
        return { status: 'blocked', reason: 'Kein automatisches Gate im Ziel-Projekt — nur manueller Apply.' }
      }
      // G5.3: Auto-Anwenden nur bei Reviewer-PASS und ohne Schutzpfade (Main erzwingt es, nicht nur die UI).
      if (ss.verdict !== 'pass') return { status: 'blocked', reason: 'Reviewer nicht PASS' }
      if (selfsteer.touchesProtectedPaths(diff)) {
        return { status: 'blocked', reason: 'berührt Schutzpfade (Self-Steering/Build)' }
      }
    } else if (force !== true && selfsteer.touchesProtectedPaths(diff)) {
      // Manueller Apply: Schutzdateien (eigene Leitplanken/Build) nur mit ausdrücklicher Bestätigung —
      // damit die App ihre eigenen Leitplanken nicht versehentlich per Klick überschreibt.
      return {
        status: 'blocked',
        forceable: true,
        reason: 'Diese Änderung berührt Schutzdateien (Self-Steering/Build) — bitte bewusst bestätigen.'
      }
    }
    // Alle Leitplanken-Checks bestanden → jetzt erst in den applying-Zustand wechseln.
    steerDispatch({ type: 'beginApply' }) // awaiting → applying (oben als awaiting verifiziert)

    // FP.7: PR-Modus (pro Repo opt-in) — Branch pushen + Draft-PR statt main-Merge. `main` bleibt UNBERÜHRT
    // (strikt weniger invasiv als Merge); dieselben Leitplanken-Checks oben gelten. Push scheitert → zurück
    // zu awaiting (Branch bleibt). gh fehlt → trotzdem gepusht, PR-Hinweis im Ergebnis.
    if (applyModeFor(ss.repo) === 'pr') {
      const body = selfsteer.buildPrBody({
        task: ss.task,
        verdict: ss.verdict,
        steps: ss.steps,
        perStep: ss.perStep,
        diffStat: diff
      })
      const pr = selfsteer.applyAsPr(ss.repo, ss.branch, ss.dir, ss.baseBranch ?? 'main', `self-steer: ${ss.task.slice(0, 72)}`, body)
      if (!pr.pushed) {
        steerDispatch({ type: 'finishApply', ok: false }) // Push fehlgeschlagen → awaiting, Branch bleibt
        return { status: 'error', message: 'Push fehlgeschlagen: ' + pr.err }
      }
      selfsteer.appendHistory(selfSteerHistoryFile, {
        task: ss.task,
        outcome: 'pr',
        verdict: ss.verdict,
        auto: auto === true,
        steps: ss.steps,
        ts: Date.now(),
        repo: ss.repo,
        pushed: true,
        prUrl: pr.prUrl ?? undefined,
        stoppedReason: ss.stoppedReason,
        perStep: ss.perStep,
        diffSnapshot: selfsteer.clampSnapshot(diff),
        usage: ss.usage, // FP.8
        reviewNote: ss.reviewNote
      })
      writeBrainStub({ kind: 'selfsteer', title: ss.task, outcome: 'applied', verdict: ss.verdict })
      selfSteer = null
      steerDispatch({ type: 'finishApply', ok: true })
      return { status: 'pr', pushed: true, prUrl: pr.prUrl, ghErr: pr.err || undefined }
    }

    const res = selfsteer.applyChange(
      ss.repo,
      ss.branch,
      ss.dir,
      `self-steer: ${ss.task.slice(0, 72)}`,
      ss.baseBranch // 7.23: Basis-Branch des Ziel-Repos (main/master/…)
    )
    if (!res.merged) {
      steerDispatch({ type: 'finishApply', ok: false }) // Merge fehlgeschlagen → zurück zu awaiting, Lauf bleibt
      return { status: 'error', message: res.err }
    }
    selfsteer.appendHistory(selfSteerHistoryFile, {
      task: ss.task,
      outcome: 'applied',
      verdict: ss.verdict,
      auto: auto === true,
      steps: ss.steps,
      ts: Date.now(),
      repo: ss.repo, // 7.23: Ziel-Repo → „Rückgängig" am richtigen Repo
      mergeSha: res.mergeSha, // 7.16: für „Rückgängig"
      preMergeSha: res.preMergeSha,
      pushed: res.pushed, // 7.17 Audit
      stoppedReason: ss.stoppedReason,
      perStep: ss.perStep,
      diffSnapshot: selfsteer.clampSnapshot(diff),
      usage: ss.usage, // FP.8
      reviewNote: ss.reviewNote
    })
    // 7.8: kuratierbaren Stub ins Projekt-Gehirn (best-effort; stört den Apply nicht).
    writeBrainStub({ kind: 'selfsteer', title: ss.task, outcome: 'applied', verdict: ss.verdict })
    selfSteer = null
    steerDispatch({ type: 'finishApply', ok: true }) // applying → idle
    return { status: 'applied', pushed: res.pushed }
  })

  ipcMain.handle(IPC.selfsteerDiscard, (): void => {
    // 7.15: nur einen wartenden Lauf (awaiting) verwerfen — während running räumt der Loop selbst auf.
    if (selfSteer && steerPhase === 'awaiting') {
      const ss = selfSteer
      const diff = selfsteer.getDiff(ss.repo, ss.branch, ss.baseBranch) // 7.17 Audit: VOR dem Verwerfen (Worktree geht weg)
      selfsteer.discard(ss.repo, ss.dir, ss.branch)
      selfsteer.appendHistory(selfSteerHistoryFile, {
        task: ss.task,
        outcome: ss.gateOk === false ? 'gatefail' : 'discarded',
        verdict: ss.verdict,
        steps: ss.steps,
        ts: Date.now(),
        stoppedReason: ss.stoppedReason, // 7.17 Audit
        perStep: ss.perStep,
        diffSnapshot: selfsteer.clampSnapshot(diff),
        usage: ss.usage, // FP.8
        reviewNote: ss.reviewNote
      })
      // 7.8: auch verworfene/gescheiterte Läufe hinterlassen eine Spur (Lerngrundlage fürs /dream).
      writeBrainStub({
        kind: 'selfsteer',
        title: ss.task,
        outcome: ss.gateOk === false ? 'gatefail' : 'discarded',
        verdict: ss.verdict
      })
      selfSteer = null
      steerDispatch({ type: 'reset' }) // awaiting → idle
    }
  })

  // 7.16: den jüngsten Apply rückgängig machen (git revert -m 1 → push). Nur wenn nichts läuft, das Repo
  // sauber ist und der Merge die Spitze von main ist (sonst nicht konfliktfrei → abgelehnt).
  ipcMain.handle(IPC.selfsteerUndo, (): UndoResult => {
    if (bgJob || steerPhase !== 'idle') return { status: 'busy' } // kein Revert während eines Hintergrund-Laufs
    const hist = selfsteer.readHistory(selfSteerHistoryFile)
    const entry = hist.find((h) => h.outcome === 'applied' && !h.reverted && !!h.mergeSha)
    if (!entry || !entry.mergeSha) return { status: 'none' }
    // 7.23: am RICHTIGEN Repo reverten (Fremd-Projekt vs. GUI). Alt-Einträge ohne `repo` → GUI-Fallback.
    const repo = entry.repo ?? appRepoRoot()
    if (!repo) return { status: 'norepo' }
    if (!selfsteer.canRevert(entry, selfsteer.revParseHead(repo))) return { status: 'stale' }
    if (!selfsteer.isClean(repo)) return { status: 'dirty' }
    const r = selfsteer.revertMerge(repo, entry.mergeSha)
    if (!r.ok) return { status: 'error', message: r.err }
    selfsteer.markReverted(selfSteerHistoryFile, entry.ts)
    return { status: 'reverted', pushed: r.pushed }
  })

  // 7.23: welches Repo ist Ziel des nächsten Self-Steering-Laufs (gewähltes Projekt vs. GUI selbst)?
  ipcMain.handle(IPC.selfsteerTarget, (): SelfSteerTarget => {
    const repo = targetRepo()
    if (!repo) return { name: '', path: '', isGui: false, gateSuggestion: null }
    const gui = appRepoRoot()
    const isGui = gui !== null && repo === gui
    // Sprint D: für Fremd-Projekte einen Gate-Vorschlag aus dem Profil als Placeholder anbieten (NUR Hinweis,
    // wird NIE automatisch als Custom-Gate persistiert — das bliebe eine bewusste Speicher-Aktion des Nutzers).
    const gateSuggestion = isGui ? null : brainfs.readProjectProfile(repo).gateHints[0] ?? null
    return { name: path.basename(repo), path: repo, isGui, gateSuggestion }
  })

  ipcMain.handle(IPC.selfsteerHistory, (): SelfSteerHistoryEntry[] =>
    selfsteer.readHistory(selfSteerHistoryFile)
  )

  // 7.27c: Headless-Audits (Nachtläufe) der CLI liegen im GUI-Repo unter .selfsteer-runs/ → lesbare Summaries
  // für den Self-Steering-Tab. Best-effort: kein Ordner/kaputte Datei → übersprungen (kein Crash).
  ipcMain.handle(IPC.selfsteerRuns, (): RunSummary[] => readSelfsteerRuns(appRepoRoot()))

  // Sprint E: Mission-Review-Queue = Auto-Läufe mit Ausgang 'awaiting-review', deren Branch NOCH existiert
  // (applyChange/discard löschen ihn → erledigte fallen automatisch raus). Branch-Existenz wird im Main
  // geprüft, damit der Renderer kein git braucht. Best-effort: kaputte Audits werden von readSelfsteerRuns übersprungen.
  // Review-Bahn: jeder Eintrag wird beim Laden mit RISIKO annotiert (Dateizahl + Schutzpfade aus
  // git diff base...branch) und risikoarm-zuerst vorsortiert (sortReviewQueue, rein). Nur Anzeige/
  // Reihenfolge — die harten Apply-Leitplanken (Secrets nie, Schutzpfade nur force) bleiben in applyRun.
  ipcMain.handle(IPC.selfsteerReviewQueue, (): ReviewQueueEntry[] =>
    sortReviewQueue(
      readSelfsteerRuns(appRepoRoot())
        .filter((r) => r.outcome === 'awaiting-review' && !!r.branch && selfsteer.branchExists(r.repo, r.branch))
        .map((r): ReviewQueueEntry => {
          const files = selfsteer.branchChangedFiles(r.repo, r.baseBranch, r.branch as string)
          return files === null ? r : { ...r, risk: { files: files.length, protected: selfsteer.anyProtectedPath(files) } }
        })
    )
  )

  // Sprint E: einen Review-Queue-Branch MANUELL anwenden (Branch-only-Merge → baseBranch + push). Bewusst pro
  // Eintrag (kein „Alle anwenden") und nur menschlich ausgelöst — die Autonomie merged NIE selbst. Es gelten
  // DIESELBEN Leitplanken wie beim manuellen Apply des aktiven Laufs: Secrets nie; Schutzpfade nur mit `force`.
  ipcMain.handle(IPC.selfsteerApplyRun, (_e, runRaw: unknown, force: unknown): ApplyResultMsg => {
    if (bgJob || autoSession || selfSteer) return { status: 'error', message: 'Ein Lauf ist aktiv — bitte zuerst beenden.' }
    const r = (runRaw && typeof runRaw === 'object' ? runRaw : {}) as Record<string, unknown>
    const repo = typeof r.repo === 'string' ? r.repo : ''
    const branch = typeof r.branch === 'string' ? r.branch : ''
    const goal = typeof r.goal === 'string' && r.goal ? r.goal : 'self-steer'
    if (!repo || !branch) return { status: 'error', message: 'Repo/Branch fehlt.' }
    const baseBranch = typeof r.baseBranch === 'string' && r.baseBranch ? r.baseBranch : selfsteer.currentBranch(repo)
    if (!selfsteer.branchExists(repo, branch)) {
      return { status: 'error', message: 'Branch nicht (mehr) vorhanden — evtl. schon angewandt/verworfen.' }
    }
    if (!selfsteer.isClean(repo)) {
      return { status: 'error', message: 'Ziel-Repo nicht sauber (uncommittete Änderungen) — bitte zuerst aufräumen.' }
    }
    const diff = selfsteer.getDiff(repo, branch, baseBranch)
    // Secrets (.env*/.mcp.json) werden NIE angewandt — wie beim manuellen Apply, nicht erzwingbar.
    if (selfsteer.touchesSecrets(diff)) {
      return { status: 'blocked', reason: 'Diff berührt Secrets (.env*/.mcp.json) — niemals anwendbar.' }
    }
    // Schutzdateien (eigene Leitplanken/Build) nur mit ausdrücklicher Bestätigung (force) anwenden.
    if (force !== true && selfsteer.touchesProtectedPaths(diff)) {
      return {
        status: 'blocked',
        forceable: true,
        reason: 'Diese Änderung berührt Schutzdateien (Self-Steering/Build) — bitte bewusst bestätigen.'
      }
    }
    const res = selfsteer.applyBranch(repo, branch, `self-steer: ${goal.slice(0, 72)}`, baseBranch)
    if (!res.merged) return { status: 'error', message: res.err }
    // Self-Edit-Affordance: wirkt die Änderung erst nach Neustart (Hauptprozess/Build) oder reicht Ctrl+R?
    const restart = selfsteer.classifyRestartImpact(diff)
    selfsteer.appendHistory(selfSteerHistoryFile, {
      task: goal,
      outcome: 'applied',
      auto: false,
      ts: Date.now(),
      repo,
      mergeSha: res.mergeSha,
      preMergeSha: res.preMergeSha,
      pushed: res.pushed,
      diffSnapshot: selfsteer.clampSnapshot(diff)
    })
    writeBrainStub({ kind: 'selfsteer', title: goal, outcome: 'applied' })
    // Telemetrie (best-effort): Neustart-Bedarf zählen — eigenes Ledger-Feld, NIE in `done` (Decider-Hygiene).
    if (restart === 'restart') {
      try {
        const led = mission.recordRestartNeeded(mission.readLedger(missionLedgerFile, repo), Date.now())
        mission.writeLedger(missionLedgerFile, led)
      } catch {
        // nicht-kritisch
      }
    }
    return { status: 'applied', pushed: res.pushed, restart }
  })

  // Vision-Slice 2: On-Demand-Screenshot, WIE die App auf einem (Review-Queue-)Branch aussieht. Delegiert an
  // scripts/ui-preview.mjs (frischer Worktree → bauen → schießen → aufräumen) als electron-as-node-Kind, damit
  // der Build/Launch den Haupt-Prozess NICHT blockiert. Best-effort: jeder Fehler → leere shots + Grund.
  let previewRunning = false // serialisiert Vorschauen — alle teilen den festen `.preview-wt`-Pfad
  // Ein Skript als electron-as-node-Kind starten, stdout sammeln, mit Timeout. Best-effort (nie werfen).
  const spawnCollect = (script: string, scriptArgs: string[], cwd: string, timeoutMs: number): Promise<{ out: string; err?: string }> =>
    new Promise((resolve) => {
      let out = ''
      let done = false
      const settle = (res: { out: string; err?: string }): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(res)
      }
      const child = spawn(process.execPath, [script, ...scriptArgs], {
        cwd,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } // electron-as-node → headless (kein Fenster)
      })
      const timer = setTimeout(() => {
        child.kill()
        settle({ out, err: 'Zeitüberschreitung' })
      }, timeoutMs)
      child.stdout.on('data', (d) => (out += d.toString()))
      child.on('error', (e) => settle({ out, err: e.message }))
      child.on('close', () => settle({ out }))
    })
  const lastJsonLine = (s: string): string => s.trim().split('\n').filter(Boolean).pop() ?? ''

  ipcMain.handle(IPC.selfsteerPreview, async (_e, runRaw: unknown, visionRaw: unknown): Promise<SelfSteerPreview> => {
    if (bgJob || autoSession || selfSteer) return { shots: [], err: 'Ein Lauf ist aktiv — bitte zuerst beenden.' }
    if (previewRunning) return { shots: [], err: 'Eine Vorschau läuft bereits — bitte warten.' }
    const r = (runRaw && typeof runRaw === 'object' ? runRaw : {}) as Record<string, unknown>
    const repo = typeof r.repo === 'string' ? r.repo : ''
    const branch = typeof r.branch === 'string' ? r.branch : ''
    const goal = typeof r.goal === 'string' ? r.goal : ''
    const wantVision = visionRaw === true
    if (!repo || !branch) return { shots: [], err: 'Repo/Branch fehlt.' }
    if (!selfsteer.branchExists(repo, branch)) return { shots: [], err: 'Branch nicht (mehr) vorhanden.' }
    const appRoot = appRepoRoot()
    const previewScript = appRoot ? path.join(appRoot, 'scripts', 'ui-preview.mjs') : ''
    const visionScript = appRoot ? path.join(appRoot, 'scripts', 'ui-vision-review.mjs') : ''
    if (!appRoot || !fs.existsSync(previewScript)) return { shots: [], err: 'Vorschau-Skript nicht gefunden.' }
    previewRunning = true // Lock: nur EINE Vorschau gleichzeitig (gemeinsamer `.preview-wt`-Pfad)
    try {
      // 1) Screenshots des Branch-Stands erzeugen (frischer Worktree → bauen → schießen → aufräumen).
      const cap = await spawnCollect(previewScript, ['--branch', branch, '--repo', repo], appRoot, 180_000)
      let parsed: { shots?: { name: string; path: string }[]; error?: string }
      try {
        parsed = JSON.parse(lastJsonLine(cap.out))
      } catch {
        return { shots: [], err: cap.err ? 'Vorschau: ' + cap.err : 'Vorschau-Ausgabe nicht lesbar.' }
      }
      if (parsed.error) return { shots: [], err: parsed.error }
      const rawShots = parsed.shots ?? []
      const shots = rawShots
        .map((s) => {
          try {
            return { name: s.name, dataUrl: pngToDataUrl(s.path) }
          } catch {
            return { name: s.name, dataUrl: '' }
          }
        })
        .filter((s) => s.dataUrl)
      if (shots.length === 0) return { shots: [], err: 'Kein lesbarer Screenshot.' }
      // 2) Optional: advisory Vision-Urteil zu EINEM repräsentativen Shot (dashboard, sonst der erste).
      let vision: { verdict: string; text: string } | undefined
      if (wantVision && fs.existsSync(visionScript)) {
        const target = rawShots.find((s) => s.name === 'dashboard') ?? rawShots[0]
        if (target) {
          const vr = await spawnCollect(
            visionScript,
            ['--png', target.path, ...(goal ? ['--goal', goal] : [])],
            appRoot,
            180_000
          )
          try {
            const vp = JSON.parse(lastJsonLine(vr.out)) as { verdict?: string; text?: string; error?: string }
            vision = vp.text
              ? { verdict: typeof vp.verdict === 'string' ? vp.verdict : 'unknown', text: vp.text }
              : { verdict: 'unknown', text: vp.error ? 'Vision: ' + vp.error : 'Kein Vision-Urteil.' }
          } catch {
            vision = { verdict: 'unknown', text: vr.err ? 'Vision: ' + vr.err : 'Vision-Ausgabe nicht lesbar.' }
          }
        }
      }
      return { shots, vision }
    } finally {
      previewRunning = false
    }
  })

  ipcMain.handle(IPC.selfsteerRestart, (): void => {
    if (app.isPackaged) {
      app.relaunch()
      app.exit(0)
    } else {
      // Dev: app.relaunch() würde den extern laufenden Vite-Dev-Server verwaisen → weißer Screen.
      // Renderer neu laden genügt; Main-/Preload-Änderungen restartet electron-vite selbst beim Dateiwechsel.
      if (!window.isDestroyed()) window.webContents.reload()
    }
  })

  ipcMain.handle(IPC.vaultOpenExternal, (_event, url: unknown): void => {
    // Nur http/https erlauben — kein file://, javascript: o. Ä.
    if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
      void shell.openExternal(url)
    }
  })

  // 6.3: Training-Handlers — Spezialisten aus ~/.claude/training/ lesen + live-Watcher.
  const trainingDir = path.join(app.getPath('home'), '.claude', 'training')

  ipcMain.handle(IPC.trainingList, (): TrainingSpecialist[] =>
    listTrainingSpecialists(trainingDir)
  )

  ipcMain.handle(IPC.trainingProgress, (_event, name: unknown): TrainingProgress | null => {
    if (typeof name !== 'string') return null
    const base = path.resolve(trainingDir)
    const dir = path.resolve(path.join(trainingDir, path.basename(name)))
    if (dir !== base && !dir.startsWith(base + path.sep)) return null
    return readProgress(dir)
  })

  ipcMain.handle(IPC.trainingOpenFolder, (_event, name: unknown): void => {
    if (typeof name !== 'string') return
    const base = path.resolve(trainingDir)
    const dir = path.resolve(path.join(trainingDir, path.basename(name)))
    if (dir !== base && !dir.startsWith(base + path.sep)) return
    if (!fs.existsSync(dir)) return
    void shell.openPath(dir)
  })

  ipcMain.handle(IPC.trainingPickFiles, async (_event, multi: unknown): Promise<string[]> => {
    const isMulti = multi === true
    const result = await dialog.showOpenDialog(window, {
      properties: isMulti ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'aseprite'] }]
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle(IPC.trainingSaveRequest, (_event, name: unknown, req: unknown): void => {
    if (typeof name !== 'string') return
    const base = path.resolve(trainingDir)
    const dir = path.resolve(path.join(trainingDir, path.basename(name)))
    if (dir !== base && !dir.startsWith(base + path.sep)) return
    writeRequest(dir, req as TrainingRequest)
  })

  ipcMain.handle(IPC.trainingGetRequest, (_event, name: unknown): TrainingRequest | null => {
    if (typeof name !== 'string') return null
    const base = path.resolve(trainingDir)
    const dir = path.resolve(path.join(trainingDir, path.basename(name)))
    if (dir !== base && !dir.startsWith(base + path.sep)) return null
    return readRequest(dir)
  })

  // 6.x: Backend-Training-Runner — Producer (Specialist) entwirft Spec → Main macht PixelLab-REST →
  // SEPARATER Judge bewertet (Doer≠Judge). Kein Agent-Bash/-Subagent nötig; läuft im Main wie Self-Steering.
  const sendTraining = (e: TrainingEvent): void => {
    if (!window.isDestroyed()) window.webContents.send(IPC.trainingEvent, e)
  }
  const fwd = (p: string): string => p.replace(/\\/g, '/')

  ipcMain.handle(IPC.trainingStart, async (_event, name: unknown): Promise<TrainingStartResult> => {
    if (typeof name !== 'string' || name.trim() === '') return { status: 'error', message: 'Kein Specialist.' }
    if (bgJob) return { status: 'busy' }
    const base = path.resolve(trainingDir)
    const dir = path.resolve(path.join(trainingDir, path.basename(name)))
    if (dir !== base && !dir.startsWith(base + path.sep)) return { status: 'error', message: 'Ungültiger Name.' }
    const req = readRequest(dir)
    if (!req || req.status !== 'queued') return { status: 'norequest' }
    const repo = appRepoRoot()
    if (!repo) return { status: 'norepo' }
    const key = readPixelLabKey(repo)
    if (!key) return { status: 'nokey', message: 'Kein PixelLab-Key (.mcp.json / PIXELLAB_API_KEY).' }

    const total = Math.max(1, Math.min(20, req.runs || 1))
    const startedAtMs = Date.now()
    const domain = 'Pixel-Art / PixelLab'
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    const producer = loadAgentDefinition(app.getPath('home'), repo, name) // Specialist-Agent gleichen Namens
    const inspiration =
      (Array.isArray(req.inspiration) ? req.inspiration : []).map((p) => `- ${fwd(p)}`).join('\n') || '(keine)'
    // Harte Größenvorgabe (Main erzwingt sie exakt) + freie Hinweise an die Analyse des Producers.
    const targetW = clampSize(req.width ?? 64)
    const targetH = clampSize(req.height ?? 64)
    const notesBlock =
      req.notes && req.notes.trim()
        ? `\nZUSÄTZLICHE HINWEISE des Nutzers (unbedingt beachten):\n${req.notes.trim()}\n`
        : ''
    let completed = 0
    // 7.8: letzter Lauf des Batches → fließt in EINEN Stub am Batch-Ende (nicht pro Lauf — der Vault
    // bleibt kuratierbar; die Lauf-Details liegen weiter in progress.json/brain.md).
    let lastScore = 0
    let lastFinding = ''

    writeProgress(dir, { running: true, current: 0, total, label: `${name}: startet…`, startedAtMs, avgRunMs: 0 })
    // bgJob=session als LETZTE Aktion vor try → ein Wurf in der Vorbereitung (writeProgress/Parsing)
    // kann den einzigen Session-Slot nicht dauerhaft auf „busy" verklemmen (das finally gibt ihn frei).
    const session: Session = { abort: new AbortController(), stopped: false }
    startBgJob(session, { kind: 'training', label: name, since: Date.now() })
    try {
      for (let i = 1; i <= total; i++) {
        if (session.stopped) break
        const avgRunMs = i > 1 ? Math.round((Date.now() - startedAtMs) / (i - 1)) : 0

        // ── Producer: NUR eine pixflux-Spec entwerfen (read-only, Vision) ──
        sendTraining({ kind: 'phase', phase: `Lauf ${i}/${total}: Producer entwirft Spec…` })
        writeProgress(dir, { running: true, current: i, total, label: `Lauf ${i}/${total}: Producer`, startedAtMs, avgRunMs })
        const producerPrompt =
          'TRAININGS-Modus (PRODUCER). Du entwirfst NUR eine PixelLab-Spec — du erzeugst KEIN Bild (das macht ' +
          'das System per REST). Sieh dir die ZIEL-REFERENZ per Vision an und entwirf einen präzisen pixflux-Prompt, ' +
          'der die Figur referenztreu trifft (Farben EXAKT benennen!).\n' +
          `ZIEL-REFERENZ (Read/Vision): ${fwd(req.reference)}\nSTIL-INSPIRATION:\n${inspiration}\n` +
          `Dein Gehirn (optional lesen): ${fwd(dir)}/brain.md\n` +
          `ZIELGRÖSSE: ${targetW}×${targetH} px (FIX vom Nutzer vorgegeben — die description so wählen, dass sie ` +
          `bei dieser Auflösung funktioniert; die Größe selbst setzt das System).${notesBlock}\n` +
          'Gib AUSSCHLIESSLICH EINEN JSON-Block aus, sonst nichts:\n```json\n' +
          `{"description":"<präziser pixflux-Prompt: Figur + EXAKTE Farben aus der Referenz + Stil>","width":${targetW},"height":${targetH},"no_background":true}\n` +
          '```'
        let pText = ''
        await runQuery(producerPrompt, {
          onEvent: (ev) => {
            if (session.stopped) return
            if (ev.kind === 'text') pText += ev.text
            sendTraining({ kind: 'agent', event: ev })
          },
          abortController: session.abort,
          cwd: repo,
          permissionMode: 'bypassPermissions',
          canUseTool: allowAll,
          disabledTools: READ_ONLY_DISABLED, // 7.11: Producer entwirft nur eine Spec (kein Write/Edit/Shell)
          agent: producer ?? undefined
        })
        if (session.stopped) break
        const spec = parseSpec(pText)
        spec.width = targetW // Größe hart erzwingen — unabhängig davon, was der Producer ausgibt
        spec.height = targetH

        // ── PixelLab-REST im Main ──
        sendTraining({ kind: 'phase', phase: `Lauf ${i}/${total}: PixelLab generiert (${spec.width}×${spec.height})…` })
        let png: Buffer
        try {
          png = await generatePixflux(key, spec)
        } catch (e) {
          sendTraining({ kind: 'phase', phase: 'PixelLab-Fehler: ' + (e instanceof Error ? e.message : String(e)) })
          break
        }
        const runPath = path.join(dir, 'runs', `run-${Date.now().toString(36)}.png`)
        fs.mkdirSync(path.join(dir, 'runs'), { recursive: true })
        fs.writeFileSync(runPath, png)

        // ── SEPARATER Judge (Doer≠Judge, kein Agent = neutral) ──
        sendTraining({ kind: 'phase', phase: `Lauf ${i}/${total}: Judge bewertet…` })
        const judgePrompt =
          'Du bist ein STRENGER, ADVERSARIALER Pixel-Art-Judge (Bug-Hunt, kein Wohlwollen). Du hast das Asset ' +
          'NICHT gebaut. Bewerte, wie gut das produzierte Sprite die Referenz trifft.\n' +
          `REFERENZ (Soll): ${fwd(req.reference)}\nPRODUZIERT (Ist): ${fwd(runPath)}\nSieh BEIDE per Vision an (Read).\n` +
          'Rubrik je 0–100 (erst Befund, dann Zahl): Erkennbarkeit · Silhouette/Proportionen · Palette/Farbtreue · ' +
          'Schattierung/Volumen · Sauberkeit. Modus streng-anker → Referenztreue STARK gewichten. Kalibrierung: ' +
          'referenztreuer Profi 85–95, solide mit klaren Abweichungen 55–70, grob getroffen 40–55, verfehlt <40.\n' +
          'RÜCKGABE: erst die 5 Kriterien mit Befund+Zahl, dann 1-Satz-Fazit, dann ALLERLETZTE Zeile EXAKT `SCORE: <0-100>`.'
        let jText = ''
        await runQuery(judgePrompt, {
          onEvent: (ev) => {
            if (session.stopped) return
            if (ev.kind === 'text') jText += ev.text
            sendTraining({ kind: 'judge', event: ev })
          },
          abortController: session.abort,
          cwd: repo,
          permissionMode: 'bypassPermissions',
          canUseTool: allowAll,
          disabledTools: READ_ONLY_DISABLED // kein agent → neutraler Judge
        })
        if (session.stopped) break

        const score = parseScore(jText) ?? 50
        const finding = jText.replace(/SCORE:.*$/is, '').replace(/\s+/g, ' ').trim().slice(0, 180)
        lastScore = score
        lastFinding = finding
        appendRun(dir, domain, {
          task: `PixelLab-Lauf ${spec.width}×${spec.height}`,
          score,
          ts: new Date().toISOString().slice(0, 19),
          note: `streng-anker, Doer!=Judge. ${finding}`
        })
        appendBrain(dir, `\n- Backend-Lauf (Score ${score}): ${finding.slice(0, 150)}`)
        completed = i
        sendTraining({ kind: 'phase', phase: `Lauf ${i}/${total}: Score ${score}` })
      }
    } finally {
      session.abort.abort()
      endBgJob(session)
    }

    writeProgress(dir, {
      running: false,
      current: completed,
      total,
      label: completed >= total ? `Fertig (${completed} Läufe)` : `Gestoppt nach ${completed}/${total}`,
      startedAtMs,
      avgRunMs: completed > 0 ? Math.round((Date.now() - startedAtMs) / completed) : 0
    })
    if (completed > 0) setRequestStatus(dir, 'done')
    // 7.8: EIN Stub pro Trainings-Batch ins Projekt-Gehirn (best-effort). Nur wenn mind. ein Lauf lief.
    if (completed > 0) {
      writeBrainStub({
        kind: 'training',
        title: `${name} (${domain})`,
        score: lastScore,
        note: `${completed}/${total} Läufe · letzter Befund: ${lastFinding}`
      })
    }
    sendTraining({ kind: 'phase', phase: completed >= total ? 'fertig' : 'gestoppt' })
    return { status: session.stopped ? 'stopped' : 'done', completed }
  })

  ipcMain.handle(IPC.trainingStop, (): void => {
    if (bgJob) {
      bgJob.stopped = true
      bgJob.abort.abort()
      bgJob = null
      sendJobStatus(null) // 7.29b: Indikator sofort löschen (sonst bliebe „Training läuft" stehen)
    }
  })

  // Training-Watcher: chokidar auf trainingDir, analog vault-watcher.
  // Startet nur, wenn der Ordner schon existiert — sonst kein Crash.
  if (fs.existsSync(trainingDir)) {
    const tw = chokidar.watch(trainingDir, {
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 }
    })
    tw.on('add', (p: string) => {
      if (p.endsWith('.md') || p.endsWith('.json')) {
        if (!window.isDestroyed()) window.webContents.send(IPC.trainingChanged)
      }
    })
    tw.on('change', (p: string) => {
      if (p.endsWith('.md') || p.endsWith('.json')) {
        if (!window.isDestroyed()) window.webContents.send(IPC.trainingChanged)
      }
    })
    tw.on('unlink', (p: string) => {
      if (p.endsWith('.md') || p.endsWith('.json')) {
        if (!window.isDestroyed()) window.webContents.send(IPC.trainingChanged)
      }
    })
    tw.on('error', () => {
      // Fehler abfangen — kein Crash.
    })
    trainingWatcher = { close: () => tw.close() }
  }
}
