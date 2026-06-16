import * as fs from 'fs'
import * as path from 'path'
import chokidar from 'chokidar'
import { app, dialog, ipcMain, shell } from 'electron'
import type { BrowserWindow } from 'electron'
import { BUILTIN_TOOLS, IPC } from '../shared/agent'
import type { BrainLayer } from './brain'
import {
  buildFailNote,
  buildLessonDoc,
  buildWritebackStub,
  composeBrainContext,
  globalLessonRelPath,
  parseLessonCandidates,
  resolveProjectBrain,
  writebackStubPath
} from './brain'
import type { WritebackStub } from './brain'
import type {
  AdviseResult,
  AgentEvent,
  ApplyResultMsg,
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
  SelfSteerStartResult,
  SelfSteerStepRecord,
  SelfSteerTarget,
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
import { runQuery } from './agent'
import { listAgents, listSkills, loadAgentDefinition } from './catalog'
import { readTodos, writeTodos, readNote, writeNote } from './notes'
import { buildVaultGraph, listMarkdownFiles, readVaultFile, writeVaultFile } from './vault'
import { listSessions, loadSession, saveSession, deleteSession } from './sessions'
import { isGitRepo, changedFiles, fileDiff, discardFile } from './gitwork'
import * as selfsteer from './selfsteer'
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
import { generatePixflux, readPixelLabKey, clampSize } from './pixellab'
import { createPixellabMcp, PIXELLAB_TOOL_IDS, PIXELLAB_TOOL_CATALOG } from './pixellab-tools'
import { createGehirnMcp, writeGlobalLesson, GEHIRN_TOOL_IDS, GEHIRN_TOOL_CATALOG } from './gehirn-tools'
import type { TodoItem, TrainingProgress, TrainingRequest, TrainingSpecialist, VaultChange } from '../shared/agent'

// 1.1: genau eine aktive Query. `stopped` entkoppelt die UI-Reaktion von der (trägen)
// SDK-Abwicklung: nach Stop werden gepufferte Events verworfen und der Slot sofort freigegeben.
interface Session {
  abort: AbortController
  stopped: boolean
}

let current: Session | null = null

// 1.3: Arbeitsordner — Startwert ist der Home-Ordner des Benutzers.
let currentCwd = app.getPath('home')

// G4: zentraler Selbst-Kern (app-brain/core.md) der GUI. Best-effort gelesen (mehrere Kandidaten-Pfade,
// dev vs. paketiert), leer wenn nicht gefunden. Wird IMMER an Dashboard-Anfragen angehängt.
function readAppBrainCore(): string {
  const candidates = [
    path.join(app.getAppPath(), 'app-brain', 'core.md'),
    path.join(__dirname, '..', '..', 'app-brain', 'core.md'),
    path.join(process.cwd(), 'app-brain', 'core.md')
  ]
  for (const c of candidates) {
    try {
      return fs.readFileSync(c, 'utf8')
    } catch {
      // nächster Kandidat
    }
  }
  return ''
}

// 7.7 (Index-First): Projekt-Gehirn-Index (vault/index.md) der GUI. Wie core.md best-effort über
// Kandidatenpfade gelesen. Liefert Inhalt + Wurzel (Ordner der gefundenen index.md), damit der Agent
// Seiten gezielt per Read öffnen kann. Leer wenn nicht gefunden.
function readVaultIndex(): { content: string; root: string } {
  const candidates = [
    path.join(app.getAppPath(), 'vault'),
    path.join(__dirname, '..', '..', 'vault'),
    path.join(process.cwd(), 'vault')
  ]
  for (const root of candidates) {
    try {
      return { content: fs.readFileSync(path.join(root, 'index.md'), 'utf8'), root }
    } catch {
      // nächster Kandidat
    }
  }
  return { content: '', root: '' }
}

// 7.19: Projekt-Index des GEWÄHLTEN Ordners (cwd) — cwd-eigenes Gehirn zuerst, sonst (nur ohne Ordnerwahl)
// das GUI-eigene als Heimatbasis, sonst keiner. Liefert Inhalt + Wurzel + PLAN-Pointer. FS-IO, dünn.
function readProjectBrain(cwd: string = getCurrentCwd()): { content: string; root: string; planPath: string } {
  const exists = (p: string): boolean => {
    try {
      fs.accessSync(p)
      return true
    } catch {
      return false
    }
  }
  const choice = resolveProjectBrain(cwd, app.getPath('home'), exists)
  if (choice.vaultDir) {
    try {
      const content = fs.readFileSync(path.join(choice.vaultDir, 'index.md'), 'utf8')
      return { content, root: choice.vaultDir, planPath: choice.planPath }
    } catch {
      // index.md verschwand zwischen Prüfung und Lesen → wie ohne Vault behandeln.
    }
  }
  if (choice.useGuiFallback) {
    const gui = readVaultIndex() // GUI-eigenes Gehirn als Heimatbasis (kein Ordner gewählt)
    return { content: gui.content, root: gui.root, planPath: '' }
  }
  return { content: '', root: '', planPath: '' }
}

// 7.20: globaler (projektübergreifender) Gehirn-Index = app-brain/lessons/index.md — wie core.md best-effort
// über die App-Repo-Kandidaten gelesen, also IMMER verfügbar (unabhängig vom cwd). Leer wenn nicht vorhanden.
function readGlobalBrainIndex(): { content: string; root: string } {
  const candidates = [
    path.join(app.getAppPath(), 'app-brain', 'lessons'),
    path.join(__dirname, '..', '..', 'app-brain', 'lessons'),
    path.join(process.cwd(), 'app-brain', 'lessons')
  ]
  for (const root of candidates) {
    try {
      return { content: fs.readFileSync(path.join(root, 'index.md'), 'utf8'), root }
    } catch {
      // nächster Kandidat
    }
  }
  return { content: '', root: '' }
}

// 7.22: Schreibziel für globale Lessons (`merke_global`) = app-brain/lessons des GUI-Repos. Erster
// existierender Kandidat (gleiche Logik wie readGlobalBrainIndex), sonst null → Tool wird nicht eingehängt.
function appBrainLessonsDir(): string | null {
  const candidates = [
    path.join(app.getAppPath(), 'app-brain', 'lessons'),
    path.join(__dirname, '..', '..', 'app-brain', 'lessons'),
    path.join(process.cwd(), 'app-brain', 'lessons')
  ]
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c
    } catch {
      // nächster Kandidat
    }
  }
  return null
}

// 7.7/7.19/7.20: Gehirn-Kontext einer Dashboard-Anfrage = Selbst-Kern (immer) + Schichten „Index zuerst":
// (1) GLOBAL (projektübergreifend, app-brain/lessons — immer) + (2) PROJEKT (cwd-eigenes Gehirn, 7.19).
// Macht „Index zuerst" zum Mechanismus statt zur Prompt-Hoffnung — projektübergreifend UND projektbezogen.
// 7.21: `cwd` parametrisiert → der Self-Steering-Reviewer kann den Gehirn-Kontext des WORKTREES bekommen
// (Lessons-Karten), damit er den Diff gegen vergangene Fehler prüft. Default = Dashboard-cwd.
function readBrainContext(cwd: string = getCurrentCwd()): string {
  const layers: BrainLayer[] = []
  const global = readGlobalBrainIndex()
  if (global.content.trim()) {
    layers.push({ title: 'Globales Gehirn (projektübergreifend)', index: global.content, root: global.root })
  }
  const pb = readProjectBrain(cwd)
  if (pb.content.trim()) {
    layers.push({ title: 'Projekt-Gehirn', index: pb.content, root: pb.root, planPath: pb.planPath })
  }
  return composeBrainContext(readAppBrainCore(), layers)
}

// 7.8 (Auto-Write-back): Wurzel des EIGENEN App-Vault (<repo>/vault). Wie readVaultIndex, aber unabhängig
// von index.md (wir wollen auch schreiben können, wenn der Index gerade fehlt). '' = kein Vault gefunden.
function appVaultRoot(): string {
  const candidates = [
    path.join(app.getAppPath(), 'vault'),
    path.join(__dirname, '..', '..', 'vault'),
    path.join(process.cwd(), 'vault')
  ]
  for (const root of candidates) {
    try {
      if (fs.existsSync(root)) return root
    } catch {
      // nächster Kandidat
    }
  }
  return ''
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

// G5: Wurzel des EIGENEN App-Repos (für Self-Steering). Kandidaten wie oben; muss package.json + .git haben.
function appRepoRoot(): string | null {
  const candidates = [app.getAppPath(), path.join(__dirname, '..', '..'), process.cwd()]
  for (const c of candidates) {
    try {
      if (fs.existsSync(path.join(c, 'package.json')) && fs.existsSync(path.join(c, '.git'))) return c
    } catch {
      // nächster Kandidat
    }
  }
  return null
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
// Read-only-Rollen (Planner/Reviewer/Decider/Judge) in Self-Steering/Training: EINE Quelle der Wahrheit
// statt je Handler duplizierter Listen (so wird beim Hinzufügen eines mutierenden Tools keine vergessen).
// Enthält `Bash` → diese Rollen bekommen nie Shell.
const READ_ONLY_DISABLED: readonly string[] = ['Write', 'Edit', 'Bash']
// 7.11: Self-Steering-Builder dürfen Write/Edit im Worktree, aber KEIN Bash — sie laufen unter
// bypassPermissions+allowAll (ohne Nachfrage), und unbeaufsichtigtes Shell ist nicht sandboxed
// (rm/Netzwerk wären nicht worktree-begrenzt). Shell gibt es nur im permission-gated Chat.
const BUILDER_DISABLED: readonly string[] = ['Bash']
// Offene Permission-Anfragen: id -> Auflöser. Wird vom Renderer (permission:respond) gesetzt oder
// beim Abbruch auf deny aufgelöst -> ein Tool-Prompt bleibt nie hängen (stop-abort-Lesson).
const pendingPermissions = new Map<string, (decision: PermissionDecision) => void>()
let permissionSeq = 0

export function registerAgentIpc(window: BrowserWindow): void {
  const sendEvent = (event: AgentEvent): void => {
    if (!window.isDestroyed()) window.webContents.send(IPC.agentEvent, event)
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
    // In-process PixelLab-Tools für den Chat-Agent (Key bleibt im Main). repo = App-Repo mit .mcp.json.
    // Nur einhängen, wenn ein Key da ist UND nicht alle pixellab-Tools deaktiviert sind → kein Overhead
    // und „deaktiviert = gar nicht erst angeboten" (das Gating greift zusätzlich in canUseTool).
    const ssRepo = appRepoRoot()
    const pixellabEnabled = PIXELLAB_TOOL_IDS.some((id) => !disabledTools.has(id))
    // In-process-MCP-Server für den Chat-Agent zusammenstellen (Key/IO bleiben im Main).
    const mcpServers: Record<string, unknown> = {}
    if (ssRepo && pixellabEnabled && readPixelLabKey(ssRepo)) {
      mcpServers.pixellab = await createPixellabMcp(ssRepo)
    }
    // 7.22: „gehirn" (merke_global) — immer einhängen, solange nicht deaktiviert (kein Key/Repo nötig).
    const lessonsDir = appBrainLessonsDir()
    const gehirnEnabled = GEHIRN_TOOL_IDS.some((id) => !disabledTools.has(id))
    if (lessonsDir && gehirnEnabled) {
      mcpServers.gehirn = await createGehirnMcp(lessonsDir)
    }
    const mcpServersOpt = Object.keys(mcpServers).length > 0 ? mcpServers : undefined
    if (current) {
      return { status: 'busy' }
    }
    const session: Session = { abort: new AbortController(), stopped: false }
    current = session

    let result: SendResult = { status: 'done' }
    const onEvent = (event: AgentEvent): void => {
      // Nach Stop nichts mehr an die UI weiterleiten -> der Abbruch wirkt sofort, auch wenn der
      // SDK-Subprozess noch ein paar gepufferte Tokens nachliefert.
      if (session.stopped) return
      if (event.kind === 'error') result = { status: 'error', error: event.message }
      sendEvent(event)
    }

    // Permission-Prompt-Flow: das SDK ruft canUseTool für nicht vorab erlaubte Tools (Write/Edit im
    // 'default'-Modus). Wir fragen den Renderer und warten auf die Antwort. Bricht die Session ab,
    // wird die Anfrage auf deny aufgelöst -> nie hängend (stop-abort-Lesson).
    const canUseTool: CanUseTool = (toolName, input) =>
      new Promise<PermissionResult>((resolve) => {
        if (session.stopped || session.abort.signal.aborted) {
          resolve({ behavior: 'deny', message: 'Abgebrochen.' })
          return
        }
        // In-process PixelLab-Tools auto-erlauben (kontrolliert, Key im Main) — kein Prompt-Spam bei
        // mehreren rotate/animate-Aufrufen. ABER: deaktivierte (Werkzeuge-Ansicht) wirklich sperren —
        // MCP-Tools laufen NICHT durch buildToolOptions, deshalb hier gegen disabledTools prüfen.
        // In-process-MCP-Tools (pixellab + 7.22 gehirn) auto-erlauben — aber deaktivierte wirklich sperren
        // (MCP-Tools laufen NICHT durch buildToolOptions → hier gegen disabledTools prüfen).
        if (PIXELLAB_TOOL_IDS.includes(toolName) || GEHIRN_TOOL_IDS.includes(toolName)) {
          if (disabledTools.has(toolName)) {
            resolve({ behavior: 'deny', message: 'Werkzeug ist deaktiviert (Werkzeuge-Ansicht).' })
          } else {
            resolve({ behavior: 'allow', updatedInput: input })
          }
          return
        }
        const id = `perm_${++permissionSeq}`
        let settled = false
        function settle(decision: PermissionDecision): void {
          if (settled) return
          settled = true
          pendingPermissions.delete(id)
          session.abort.signal.removeEventListener('abort', onAbort)
          resolve(
            decision === 'allow'
              ? { behavior: 'allow', updatedInput: input }
              : { behavior: 'deny', message: 'Vom Benutzer abgelehnt.' }
          )
        }
        function onAbort(): void {
          settle('deny')
        }
        pendingPermissions.set(id, settle)
        // Abbruch (Stop/Fenster) -> deny, statt das SDK auf eine nie kommende Antwort warten zu lassen.
        // Listener wird in settle wieder entfernt (kein Akkumulieren über viele Tool-Aufrufe).
        session.abort.signal.addEventListener('abort', onAbort)
        if (!window.isDestroyed()) {
          const request: PermissionRequest = { id, toolName, input }
          window.webContents.send(IPC.permissionRequest, request)
        }
      })

    try {
      await runQuery(fullPrompt, {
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
        appBrainCore: readBrainContext(),
        mcpServers: mcpServersOpt,
        // 7.10: Multi-Turn — fortzusetzende SDK-Session (ab der 2. Nachricht / beim Öffnen einer
        // gespeicherten Session). Leerer/fehlender Wert = neue Unterhaltung.
        resume: typeof o.resumeSessionId === 'string' && o.resumeSessionId ? o.resumeSessionId : undefined
      })
    } finally {
      // Etwaige noch offene Permission-Prompts dieser Session schließen (deny). Greift, falls die
      // Query mit einem Fehler endete, WÄHREND ein Prompt offen war — sonst bliebe ein Map-Eintrag
      // zurück. Idempotent (bei done/Stop sind keine offen bzw. abort lief schon).
      session.abort.abort()
      // Slot nur freigeben, wenn ihn nicht bereits Stop/eine neue Query übernommen hat.
      if (current === session) current = null
    }
    return session.stopped ? { status: 'aborted' } : result
  })

  ipcMain.handle(IPC.agentStop, (): boolean => {
    if (!current) return false
    const session = current
    session.stopped = true
    session.abort.abort()
    current = null // Slot sofort frei -> direktes Neu-Senden möglich (alte Query läuft stumm aus).
    // UI sofort einfrieren: ein einziges aborted melden; weitere SDK-Events sind ab jetzt verworfen.
    sendEvent({ kind: 'aborted' })
    return true
  })

  // Chat-Bild-Anhänge: Datei-Dialog (Bilder), gibt die gewählten Pfade zurück.
  ipcMain.handle(IPC.agentPickImages, async (): Promise<string[]> => {
    const result = await dialog.showOpenDialog(window, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }]
    })
    return result.canceled ? [] : result.filePaths
  })

  // 1.3: Ordner-Handlers.
  ipcMain.handle(IPC.folderGet, (): string => currentCwd)

  ipcMain.handle(IPC.folderChoose, async (): Promise<ChooseFolderResult> => {
    // Wechsel während laufender Query verweigern (Backend-Sicherheitsnetz).
    if (current !== null) {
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
    return { status: 'changed', cwd: currentCwd }
  })

  // 3.x: Arbeitsordner direkt auf einen Pfad setzen (Ordner-Verwaltung). Validiert + busy-Schutz.
  ipcMain.handle(IPC.folderSet, (_event, target: unknown): ChooseFolderResult => {
    if (current !== null) return { status: 'busy', cwd: currentCwd }
    if (typeof target !== 'string' || target.trim() === '') {
      return { status: 'notfound', cwd: currentCwd }
    }
    try {
      if (!fs.statSync(target).isDirectory()) return { status: 'notfound', cwd: currentCwd }
    } catch {
      return { status: 'notfound', cwd: currentCwd }
    }
    currentCwd = target
    return { status: 'changed', cwd: currentCwd }
  })

  // 1.4: Permission-Modus lesen/setzen + Antwort des Renderers auf einen Tool-Prompt.
  ipcMain.handle(IPC.permissionGet, (): PermissionMode => currentMode)

  ipcMain.handle(IPC.permissionSet, (_event, mode: unknown): void => {
    if (mode === 'default' || mode === 'acceptEdits' || mode === 'plan' || mode === 'bypassPermissions') {
      currentMode = mode
    }
  })

  ipcMain.on(IPC.permissionRespond, (_event, id: unknown, decision: unknown): void => {
    if (typeof id !== 'string' || (decision !== 'allow' && decision !== 'deny')) return
    const settle = pendingPermissions.get(id)
    if (settle) settle(decision)
  })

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
    ...[...PIXELLAB_TOOL_CATALOG, ...GEHIRN_TOOL_CATALOG].map((tool) => ({
      id: tool.id,
      label: tool.label,
      description: tool.description,
      kind: 'mcp' as const,
      enabled: !disabledTools.has(tool.id)
    }))
  ])

  ipcMain.handle(IPC.toolsSetEnabled, (_event, id: unknown, enabled: unknown): void => {
    // Nur bekannte Tool-IDs akzeptieren (kein Schreiben beliebiger Strings in die Sperrliste).
    if (typeof id !== 'string' || typeof enabled !== 'boolean') return
    const known =
      BUILTIN_TOOLS.some((tool) => tool.id === id) ||
      PIXELLAB_TOOL_IDS.includes(id) ||
      GEHIRN_TOOL_IDS.includes(id)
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
    if (current) return [] // ein Lauf blockiert den Slot — kein Parallel-Call
    const prompt =
      'Du extrahierst aus einem Chat-Verlauf die WENIGEN, WIRKLICH wiederverwendbaren Erkenntnisse (Lessons/' +
      'Decisions) — keine Zusammenfassung, keine Belanglosigkeiten. Wenn nichts Merkenswertes da ist, gib `[]`. ' +
      'Höchstens 2. Antworte AUSSCHLIESSLICH mit einem JSON-Array von Objekten ' +
      '{"title": kurz, "body": Markdown (Erkenntnis + kurz WARUM/WIE), "area": ui|engine|art|training|infra|general, ' +
      '"scope": "global" für projektübergreifende Prinzipien | "project" für projektspezifisches}. KEINE Prosa ' +
      'außerhalb des Arrays.\n\nVERLAUF:\n' + transcript.slice(0, 16000)
    const session: Session = { abort: new AbortController(), stopped: false }
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    current = session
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
      if (current === session) current = null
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
    const rel = `lessons/${globalLessonRelPath(c.title)}`
    const res = writeVaultFile(vaultRoot, rel, buildLessonDoc({ title: c.title, body: c.body, area, tags: ['auto-lesson'] }))
    if (res.status !== 'ok') return { status: 'error', message: res.message }
    return { status: 'ok', path: rel, scope: 'project' }
  })

  // 7.12: Diff-Ansicht der Chat-Edits — git-Status/Diff/per-Datei-Rücknahme im aktuellen Arbeitsordner.
  // gitwork ist working-tree-fokussiert (nicht Worktree wie selfsteer); Rücknahme ist pro Datei + im UI
  // bestätigungspflichtig (destruktiv: setzt auf den letzten Commit zurück bzw. löscht neue Dateien).
  ipcMain.handle(IPC.gitChanges, (): GitChangesResult =>
    isGitRepo(currentCwd) ? { isRepo: true, files: changedFiles(currentCwd) } : { isRepo: false, files: [] }
  )
  ipcMain.handle(IPC.gitFileDiff, (_event, relPath: unknown): string =>
    typeof relPath === 'string' ? fileDiff(currentCwd, relPath) : ''
  )
  ipcMain.handle(IPC.gitDiscard, (_event, relPath: unknown): { ok: boolean; err: string } =>
    typeof relPath === 'string' ? discardFile(currentCwd, relPath) : { ok: false, err: 'Kein Pfad.' }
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
    if (!window.isDestroyed()) window.webContents.send(IPC.selfsteerEvent, e)
  }
  // G5.2: Verlauf außerhalb des Repos (userData) — darf den clean-Guard nicht verschmutzen.
  const selfSteerHistoryFile = path.join(app.getPath('userData'), 'self-steer-history.json')

  ipcMain.handle(IPC.selfsteerStart, async (_event, task: unknown): Promise<SelfSteerStartResult> => {
    if (typeof task !== 'string' || task.trim() === '') return { status: 'error', message: 'Leere Aufgabe.' }
    if (current) return { status: 'busy' }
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
    const preamble =
      'Du arbeitest im SELF-STEERING-Modus an deinem EIGENEN Code (Git-Worktree, cwd). Mach NUR die ' +
      'folgende Aufgabe — chirurgisch + minimal, im Stil der Codebase. Lies bei Bedarf ' +
      '`app-brain/architecture.md` + `CLAUDE.md`. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). Du darfst ' +
      '`npm run verify` zur Selbstkontrolle ausführen. Committe NICHT (das übernimmt das System).\n\nAUFGABE:\n' +
      task

    // Permissiv: im isolierten Worktree ohne Prompts arbeiten (bypassPermissions ruft canUseTool nicht).
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    // current=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
    const session: Session = { abort: new AbortController(), stopped: false }
    current = session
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
        appBrainCore: readAppBrainCore()
      })
    } finally {
      session.abort.abort()
      if (current === session) current = null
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
    if (current) return { steps: [] }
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
    current = session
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
      if (current === session) current = null
    }
    return { steps: selfsteer.parsePlan(text) }
  })

  ipcMain.handle(
    IPC.selfsteerStartLoop,
    async (_event, goal: unknown, rawSteps: unknown): Promise<LoopResult> => {
      if (typeof goal !== 'string' || goal.trim() === '') return { status: 'error', reason: 'Leeres Ziel.' }
      if (current) return { status: 'busy' }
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

      // current=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
      current = session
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
          if (changed) {
            // ── Gate ──
            stepEv(stepNo, 'gating')
            const gate = await selfsteer.runGate(wt.dir, (text) => sendSelfSteer({ kind: 'gate', text }))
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
              if (selfSteer) selfSteer.verdict = verdict
            }
          }

          const outcome = selfsteer.decideFixedStep(stepNo, { changed, gateOk, verdict })
          if (outcome.phase === 'failed') {
            stepEv(stepNo, 'failed', verdict)
            perStep.push({ title: step, outcome: 'failed', verdict })
            stoppedAt = stepNo
            reason = outcome.reason
            break
          }
          stepEv(stepNo, 'passed', verdict)
          perStep.push({ title: step, outcome: 'passed', verdict })
          lastGoodRef = selfsteer.revParseHead(wt.dir)
          completed = stepNo
        }
      } finally {
        session.abort.abort()
        if (current === session) current = null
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
    if (current) return { status: 'busy' }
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

    // session früh deklarieren (runReviewer-Closure nutzt es); current=session aber erst vor try setzen.
    const session: Session = { abort: new AbortController(), stopped: false }
    const builder = loadAgentDefinition(app.getPath('home'), guiRepo, 'builder')
    const reviewer = loadAgentDefinition(app.getPath('home'), guiRepo, 'reviewer')
    const decider = loadAgentDefinition(app.getPath('home'), guiRepo, 'decider')
    const MAX_STEPS = 8
    const MAX_CORRECTIONS = 1
    const core = readAppBrainCore()
    let completed = 0
    let lastGoodRef = selfsteer.revParseHead(wt.dir)
    const doneTitles: string[] = []
    const perStep: SelfSteerStepRecord[] = [] // 7.17 Audit
    let decided = 0
    let stoppedAt: number | undefined
    let reason: string | undefined

    const runReviewer = async (diff: string): Promise<'pass' | 'fail' | 'unknown'> => {
      let rtext = ''
      await runQuery(
        'Du bist ein ADVERSARIALER Code-Reviewer (frischer Blick, QA = Bug-Jagd). Prüfe NUR diesen Schritt-Diff ' +
          'streng: Bugs, Regressionen, Stil-/Konventionsbrüche (CLAUDE.md), Secrets unangetastet. Lies betroffene ' +
          'Dateien (cwd). Gib ZUERST kurz die Befunde, DANN als ALLERLETZTE Zeile exakt `VERDICT: PASS` oder ' +
          '`VERDICT: FAIL`.\n\nDIFF:\n' + diff,
        {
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
        }
      )
      return selfsteer.parseVerdict(rtext)
    }

    // current=session als LETZTE Aktion vor try → Vorbereitung kann den Slot nicht verklemmen.
    current = session
    try {
      for (let iter = 0; iter < MAX_STEPS; iter++) {
        if (session.stopped) {
          stoppedAt = decided
          reason = 'Abgebrochen.'
          break
        }

        // ── Decider: nächsten Schritt oder DONE (read-only) ──
        let dtext = ''
        const doneList = selfsteer.formatDoneList(doneTitles)
        const deciderPrompt =
          'Du steuerst einen AUTONOMEN Selbst-Verbesserungs-Loop dieser App (cwd = Worktree). ZIEL:\n' +
          goal +
          '\n\nBEREITS ERLEDIGT (verifiziert):\n' +
          doneList +
          '\n\nBISHERIGER DIFF (main..branch):\n' +
          (selfsteer.getDiff(repo, wt.branch, baseBranch) || '(leer)') +
          '\n\nEntscheide den EINEN nächsten konkreten, einzeln umsetzbaren Schritt Richtung Ziel — ODER gib ' +
          'exakt `DONE` aus, wenn das Ziel vollständig erfüllt ist. Gib NUR EINE Zeile aus: entweder `DONE` ' +
          'oder den nächsten Schritt als kurze Anweisung. Wiederhole keinen erledigten Schritt.'
        await runQuery(deciderPrompt, {
          onEvent: (event) => {
            if (session.stopped) return
            if (event.kind === 'text') dtext += event.text
            sendSelfSteer({ kind: 'agent', event })
          },
          abortController: session.abort,
          cwd: wt.dir,
          permissionMode: 'bypassPermissions',
          canUseTool: allowAllTool,
          disabledTools: READ_ONLY_DISABLED, // Decider entscheidet nur, ändert nichts
          agent: decider ?? undefined,
          appBrainCore: core
        })
        if (session.stopped) {
          stoppedAt = decided
          reason = 'Abgebrochen.'
          break
        }
        const decision = selfsteer.parseNextStep(dtext)
        if (decision.done || !decision.step) break // Ziel erreicht (oder kein Schritt mehr)

        decided += 1
        const stepNo = decided
        const step = decision.step
        const stepBase = selfsteer.revParseHead(wt.dir)
        const emit = (
          phase: 'building' | 'gating' | 'reviewing' | 'passed' | 'failed',
          verdict?: 'pass' | 'fail' | 'unknown',
          attempt?: number
        ): void => sendSelfSteer({ kind: 'step', index: stepNo, total: 0, title: step, phase, verdict, attempt })

        let ok = false
        let verdict: 'pass' | 'fail' | 'unknown' | undefined
        let failInfo = ''
        let attemptsUsed = 0 // 7.17 Audit: Anzahl Builder-Versuche (inkl. Korrektur)

        for (let attempt = 1; attempt <= MAX_CORRECTIONS + 1 && !session.stopped; attempt++) {
          attemptsUsed = attempt
          // ── Builder (Erstversuch oder Korrektur) ──
          emit('building', undefined, attempt)
          const builderPrompt =
            attempt === 1
              ? 'Du arbeitest im AUTONOMEN SELF-STEERING-MODUS an deinem EIGENEN Code (Git-Worktree, cwd). ' +
                'Frühere Schritte sind committet — bau darauf auf. Mach NUR den folgenden Schritt — chirurgisch + ' +
                'minimal, im Stil der Codebase. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). Committe NICHT.\n\n' +
                `SCHRITT ${stepNo}:\n${step}\n\nGESAMTZIEL (Kontext):\n${goal}`
              : 'KORREKTUR: Dein letzter Versuch für diesen Schritt hat die Prüfung NICHT bestanden. Behebe die ' +
                'Ursache — chirurgisch, im selben Worktree (cwd). Committe NICHT.\n\nFEHLER:\n' +
                failInfo +
                `\n\nSCHRITT ${stepNo}:\n${step}`
          await runQuery(builderPrompt, {
            onEvent: (event) => {
              if (!session.stopped) sendSelfSteer({ kind: 'agent', event })
            },
            abortController: session.abort,
            cwd: wt.dir,
            permissionMode: 'bypassPermissions',
            canUseTool: allowAllTool,
            disabledTools: BUILDER_DISABLED, // 7.11: Builder darf Write/Edit (Worktree), aber kein Shell (läuft unprompted)
            agent: builder ?? undefined,
            appBrainCore: core
          })
          if (session.stopped) break

          const changed = selfsteer.commitWorktree(wt.dir, `self-steer step ${stepNo} (try ${attempt}): ${step.slice(0, 50)}`)
          let gateOk: boolean | undefined
          let gateOut = ''
          if (changed) {
            // ── Gate ──
            emit('gating', undefined, attempt)
            const gate = await selfsteer.runGate(wt.dir, (text) => {
              gateOut += text
              sendSelfSteer({ kind: 'gate', text })
            })
            gateOk = gate.ok
            if (selfSteer) {
              selfSteer.gateOk = gate.ok
              selfSteer.gated = gate.gated // 7.23: kein echtes Gate → kein Auto-Apply
            }
            if (gate.ok) {
              // ── Reviewer (Schritt-Netto-Diff seit stepBase) ──
              emit('reviewing', undefined, attempt)
              verdict = await runReviewer(selfsteer.getDiffSince(wt.dir, stepBase))
              if (selfSteer) selfSteer.verdict = verdict
            }
          }

          const action = selfsteer.classifyAttempt({ changed, gateOk, verdict })
          if (action === 'ok') {
            ok = true
            break
          }
          if (action === 'stop') {
            failInfo = 'Der Builder hat nichts geändert.'
            break // keine Änderung → nicht weiter korrigieren
          }
          // action === 'retry': Korrekturversuch — Fehlerkontext für den nächsten Builder-Lauf setzen.
          failInfo = !gateOk
            ? 'Gate (verify/build) rot:\n' + gateOut.slice(-1500)
            : `Reviewer-Verdict: ${(verdict ?? 'unknown').toUpperCase()} (Befunde im Reviewer-Log).`
        }

        if (session.stopped) {
          stoppedAt = stepNo
          reason = 'Abgebrochen.'
          break
        }
        if (ok) {
          emit('passed', verdict)
          perStep.push({ title: step, outcome: 'passed', verdict, attempts: attemptsUsed })
          doneTitles.push(step)
          lastGoodRef = selfsteer.revParseHead(wt.dir)
          completed += 1
        } else {
          // Schritt nach Korrektur nicht bestanden → verwerfen; Decider entscheidet weiter.
          emit('failed', verdict)
          perStep.push({ title: step, outcome: 'failed', verdict, attempts: attemptsUsed })
          selfsteer.resetHard(wt.dir, lastGoodRef)
        }
      }
    } finally {
      session.abort.abort()
      if (current === session) current = null
    }

    selfsteer.resetHard(wt.dir, lastGoodRef) // Sicherheitsnetz: Branch = nur verifizierte Schritte
    if (selfSteer) {
      selfSteer.steps = completed
      selfSteer.perStep = perStep // 7.17 Audit
      selfSteer.stoppedReason = reason
    }

    const fin = selfsteer.finalizeLoop({ completed, stoppedAt, reason, emptyReason: 'Kein Schritt verifiziert.' })
    if (fin.discard) {
      // 7.22b: gescheiterter autonomer Lauf hinterlässt einen Fehler-Stub (schließt das 7.17-completed===0-Loch).
      writeBrainStub({
        kind: 'selfsteer',
        title: goal,
        outcome: selfSteer?.gateOk === false ? 'gatefail' : 'discarded',
        note: buildFailNote(reason, perStep.filter((s) => s.outcome === 'failed').map((s) => s.title))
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
    if (current) return { status: 'busy' }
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
    current = session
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
      if (current === session) current = null
    }
    const d = selfsteer.parseNextStep(text)
    return d.done || !d.step ? { status: 'done' } : { status: 'step', step: d.step }
  })

  ipcMain.handle(IPC.selfsteerGate, async (): Promise<GateResult> => {
    // 7.15: Gate ist ein Sub-Schritt — nur aus awaiting; awaiting→running sperrt parallelen Apply/Review.
    if (!selfSteer || !steerDispatch({ type: 'subBegin' })) return { ok: false }
    try {
      const res = await selfsteer.runGate(selfSteer.dir, (text) => sendSelfSteer({ kind: 'gate', text }))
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
    // current zuerst prüfen (sonst würde current=session unten eine laufende Chat-Session überschreiben).
    if (!selfSteer || current) return { verdict: 'unknown' }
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
    current = session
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
      if (current === session) current = null
      steerDispatch({ type: 'settle', hasPending: true }) // running → awaiting (Lauf bleibt zur Entscheidung)
    }
    const verdict = selfsteer.parseVerdict(text)
    if (selfSteer) selfSteer.verdict = verdict
    return { verdict }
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
      diffSnapshot: selfsteer.clampSnapshot(diff)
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
        diffSnapshot: selfsteer.clampSnapshot(diff)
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
    if (current || steerPhase !== 'idle') return { status: 'busy' } // kein Revert während eines Laufs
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
    if (!repo) return { name: '', path: '', isGui: false }
    const gui = appRepoRoot()
    return { name: path.basename(repo), path: repo, isGui: gui !== null && repo === gui }
  })

  ipcMain.handle(IPC.selfsteerHistory, (): SelfSteerHistoryEntry[] =>
    selfsteer.readHistory(selfSteerHistoryFile)
  )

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
    if (current) return { status: 'busy' }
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
    // current=session als LETZTE Aktion vor try → ein Wurf in der Vorbereitung (writeProgress/Parsing)
    // kann den einzigen Session-Slot nicht dauerhaft auf „busy" verklemmen (das finally gibt ihn frei).
    const session: Session = { abort: new AbortController(), stopped: false }
    current = session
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
      if (current === session) current = null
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
    if (current) {
      current.stopped = true
      current.abort.abort()
      current = null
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
