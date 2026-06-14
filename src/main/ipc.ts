import * as fs from 'fs'
import * as path from 'path'
import chokidar from 'chokidar'
import { app, dialog, ipcMain, shell } from 'electron'
import type { BrowserWindow } from 'electron'
import { BUILTIN_TOOLS, IPC } from '../shared/agent'
import type {
  AgentEvent,
  ApplyResultMsg,
  CatalogEntry,
  ChooseFolderResult,
  GateResult,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  ReviewResult,
  SelfSteerEvent,
  SelfSteerHistoryEntry,
  SelfSteerStartResult,
  SendOptions,
  SendResult,
  ToolInfo,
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
import * as selfsteer from './selfsteer'
import { createVaultWatcher } from './vault-watcher'
import { listTrainingSpecialists, readProgress, readRequest, writeRequest } from './training'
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

// G5: aktiver Self-Steering-Lauf (ein Worktree zur Zeit). null = keiner.
let selfSteer: {
  repo: string
  dir: string
  branch: string
  task: string
  verdict?: 'pass' | 'fail' | 'unknown' // G5.2: Reviewer-Urteil (advisory)
  gateOk?: boolean // G5.2: letztes Gate-Ergebnis (für Verlauf-Outcome 'gatefail')
} | null = null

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
const disabledTools = new Set<string>()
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
      await runQuery(prompt, {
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
        appBrainCore: readAppBrainCore()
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
  ipcMain.handle(IPC.toolsList, (): ToolInfo[] =>
    BUILTIN_TOOLS.map((tool) => ({
      id: tool.id,
      label: tool.label,
      description: tool.description,
      kind: 'builtin',
      enabled: !disabledTools.has(tool.id)
    }))
  )

  ipcMain.handle(IPC.toolsSetEnabled, (_event, id: unknown, enabled: unknown): void => {
    // Nur bekannte Tool-IDs akzeptieren (kein Schreiben beliebiger Strings in die Sperrliste).
    if (typeof id !== 'string' || typeof enabled !== 'boolean') return
    if (!BUILTIN_TOOLS.some((tool) => tool.id === id)) return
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
    const repo = appRepoRoot()
    if (!repo) return { status: 'norepo', message: 'App-Repo (mit .git) nicht gefunden.' }
    if (!selfsteer.isClean(repo)) {
      return { status: 'dirty', message: 'Der Live-Ordner hat uncommittete Änderungen — erst committen/stashen.' }
    }
    const id = Date.now().toString(36).slice(-6)
    let wt: { dir: string; branch: string }
    try {
      wt = selfsteer.prepareWorktree(repo, task, id)
    } catch (e) {
      return { status: 'error', message: e instanceof Error ? e.message : String(e) }
    }
    selfSteer = { repo, dir: wt.dir, branch: wt.branch, task }

    const session: Session = { abort: new AbortController(), stopped: false }
    current = session
    sendSelfSteer({ kind: 'phase', phase: 'running' })

    const builder = loadAgentDefinition(app.getPath('home'), repo, 'builder')
    const preamble =
      'Du arbeitest im SELF-STEERING-Modus an deinem EIGENEN Code (Git-Worktree, cwd). Mach NUR die ' +
      'folgende Aufgabe — chirurgisch + minimal, im Stil der Codebase. Lies bei Bedarf ' +
      '`app-brain/architecture.md` + `CLAUDE.md`. Fasse KEINE Secrets an (`.env*`, `.mcp.json`). Du darfst ' +
      '`npm run verify` zur Selbstkontrolle ausführen. Committe NICHT (das übernimmt das System).\n\nAUFGABE:\n' +
      task

    // Permissiv: im isolierten Worktree ohne Prompts arbeiten (bypassPermissions ruft canUseTool nicht).
    const allowAll: CanUseTool = (_t, input) => Promise.resolve({ behavior: 'allow', updatedInput: input })
    try {
      await runQuery(preamble, {
        onEvent: (event) => {
          if (!session.stopped) sendSelfSteer({ kind: 'agent', event })
        },
        abortController: session.abort,
        cwd: wt.dir,
        permissionMode: 'bypassPermissions',
        canUseTool: allowAll,
        disabledTools: [],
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
      return { status: 'aborted' }
    }
    const changed = selfsteer.commitWorktree(wt.dir, `self-steer: ${task.slice(0, 72)}`)
    sendSelfSteer({ kind: 'phase', phase: changed ? 'committed' : 'nochange' })
    return { status: changed ? 'committed' : 'nochange' }
  })

  ipcMain.handle(IPC.selfsteerGate, async (): Promise<GateResult> => {
    if (!selfSteer) return { ok: false }
    const res = await selfsteer.runGate(selfSteer.dir, (text) => sendSelfSteer({ kind: 'gate', text }))
    if (selfSteer) selfSteer.gateOk = res.ok // für Verlauf-Outcome (gatefail vs. discarded)
    return res
  })

  // G5.2: Reviewer-Agent (Doer≠Judge) — eigener read-only-Lauf prüft den Diff VOR der Freigabe.
  ipcMain.handle(IPC.selfsteerReview, async (): Promise<ReviewResult> => {
    if (!selfSteer) return { verdict: 'unknown' }
    if (current) return { verdict: 'unknown' }
    const ss = selfSteer
    const diff = selfsteer.getDiff(ss.repo, ss.branch)
    if (diff.trim() === '') return { verdict: 'unknown' }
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
        disabledTools: ['Write', 'Edit'], // Reviewer ist read-only (catalog erzwingt tools: nicht)
        agent: reviewer ?? undefined,
        appBrainCore: readAppBrainCore()
      })
    } finally {
      session.abort.abort()
      if (current === session) current = null
    }
    const verdict = selfsteer.parseVerdict(text)
    if (selfSteer) selfSteer.verdict = verdict
    return { verdict }
  })

  ipcMain.handle(IPC.selfsteerDiff, (): string =>
    selfSteer ? selfsteer.getDiff(selfSteer.repo, selfSteer.branch) : ''
  )

  ipcMain.handle(IPC.selfsteerApply, (_event, auto: unknown): ApplyResultMsg => {
    if (!selfSteer) return { status: 'error', message: 'Kein aktiver Lauf.' }
    const ss = selfSteer
    // G5.3: Auto-Anwenden nur bei Reviewer-PASS und ohne Schutzpfade (Main erzwingt es, nicht nur die UI).
    if (auto === true) {
      if (ss.verdict !== 'pass') return { status: 'blocked', reason: 'Reviewer nicht PASS' }
      if (selfsteer.touchesProtectedPaths(selfsteer.getDiff(ss.repo, ss.branch))) {
        return { status: 'blocked', reason: 'berührt Schutzpfade (Self-Steering/Build/Secrets)' }
      }
    }
    const res = selfsteer.applyChange(
      ss.repo,
      ss.branch,
      ss.dir,
      `self-steer: ${ss.task.slice(0, 72)}`
    )
    if (!res.merged) return { status: 'error', message: res.err }
    selfsteer.appendHistory(selfSteerHistoryFile, {
      task: ss.task,
      outcome: 'applied',
      verdict: ss.verdict,
      auto: auto === true,
      ts: Date.now()
    })
    selfSteer = null
    return { status: 'applied', pushed: res.pushed }
  })

  ipcMain.handle(IPC.selfsteerDiscard, (): void => {
    if (selfSteer) {
      const ss = selfSteer
      selfsteer.discard(ss.repo, ss.dir, ss.branch)
      selfsteer.appendHistory(selfSteerHistoryFile, {
        task: ss.task,
        outcome: ss.gateOk === false ? 'gatefail' : 'discarded',
        verdict: ss.verdict,
        ts: Date.now()
      })
      selfSteer = null
    }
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
