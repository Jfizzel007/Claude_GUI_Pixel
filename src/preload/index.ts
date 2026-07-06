import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC } from '../shared/agent'
import type {
  AgentEvent,
  CatalogEntry,
  ChatSession,
  ChatSessionMeta,
  ChooseFolderResult,
  ExposedApi,
  FrictionCapture,
  FrictionCaptureResult,
  PromoteCandidate,
  PromoteApplyInput,
  PromoteApplyResult,
  GitChangesResult,
  PermissionDecision,
  PermissionMode,
  AdviseResult,
  ApplyResultMsg,
  AutoSessionResult,
  ScheduleConfig,
  OnboardingStatus,
  OnboardingResult,
  GateResult,
  BgJobStatus,
  BrainEntry,
  BrainHealthReport,
  LessonCandidate,
  LogLevel,
  PixelLabExportResult,
  PixelLabStatus,
  LessonSaveResult,
  LoopResult,
  PermissionRequest,
  PlanResult,
  ReviewResult,
  SelfSteerEvent,
  SelfSteerHistoryEntry,
  SelfSteerStartResult,
  SelfSteerTarget,
  SelfSteerPreview,
  SendOptions,
  SendResult,
  TodoItem,
  ToolInfo,
  TrainingEvent,
  TrainingProgress,
  TrainingRequest,
  TrainingSpecialist,
  TrainingStartResult,
  UndoResult,
  VaultChange,
  VaultFile,
  VaultGraphData,
  VaultReadResult,
  VaultWriteResult
} from '../shared/agent'
import type { ReviewQueueEntry, RunSummary } from '../shared/selfsteer-runs'

// Sichere Bridge Haupt<->Renderer. Der Renderer bekommt KEINEN direkten ipcRenderer-/Node-Zugriff
// (contextIsolation: true) — nur diese schmale, getypte Oberfläche.
const api: ExposedApi = {
  agent: {
    send: (prompt: string, opts?: SendOptions): Promise<SendResult> =>
      ipcRenderer.invoke(IPC.agentSend, prompt, opts),
    crossCheck: (topic: string, opts?: SendOptions): Promise<SendResult> =>
      ipcRenderer.invoke(IPC.agentCrossCheck, topic, opts),
    stop: (): Promise<boolean> => ipcRenderer.invoke(IPC.agentStop),
    pickImages: (): Promise<string[]> => ipcRenderer.invoke(IPC.agentPickImages),
    onEvent: (callback: (event: AgentEvent) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: AgentEvent): void => callback(payload)
      ipcRenderer.on(IPC.agentEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.agentEvent, listener)
      }
    }
  },
  sessions: {
    list: (): Promise<ChatSessionMeta[]> => ipcRenderer.invoke(IPC.sessionsList),
    load: (id: string): Promise<ChatSession | null> => ipcRenderer.invoke(IPC.sessionsLoad, id),
    save: (session: ChatSession): Promise<void> => ipcRenderer.invoke(IPC.sessionsSave, session),
    remove: (id: string): Promise<void> => ipcRenderer.invoke(IPC.sessionsRemove, id)
  },
  lessons: {
    suggest: (transcript: string): Promise<LessonCandidate[]> => ipcRenderer.invoke(IPC.lessonsSuggest, transcript),
    save: (candidate: LessonCandidate): Promise<LessonSaveResult> => ipcRenderer.invoke(IPC.lessonsSave, candidate)
  },
  brain: {
    lessons: (): Promise<BrainEntry[]> => ipcRenderer.invoke(IPC.brainLessons),
    health: (): Promise<BrainHealthReport> => ipcRenderer.invoke(IPC.brainHealth)
  },
  friction: {
    capture: (data: FrictionCapture): Promise<FrictionCaptureResult> =>
      ipcRenderer.invoke(IPC.frictionCapture, data)
  },
  promote: {
    candidates: (): Promise<PromoteCandidate[]> => ipcRenderer.invoke(IPC.promoteCandidates),
    apply: (input: PromoteApplyInput): Promise<PromoteApplyResult> =>
      ipcRenderer.invoke(IPC.promoteApply, input),
    discard: (path: string): Promise<{ status: 'ok' } | { status: 'error'; message: string }> =>
      ipcRenderer.invoke(IPC.promoteDiscard, path)
  },
  recap: {
    generate: (transcript: string): Promise<string> => ipcRenderer.invoke(IPC.recapGenerate, transcript),
    selfsteer: (eventsFile: string): Promise<string> => ipcRenderer.invoke(IPC.recapSelfsteer, eventsFile)
  },
  pixellab: {
    status: (): Promise<PixelLabStatus> => ipcRenderer.invoke(IPC.pixellabStatus),
    readPng: (p: string): Promise<string> => ipcRenderer.invoke(IPC.pixellabReadPng, p),
    exportPng: (p: string): Promise<PixelLabExportResult> => ipcRenderer.invoke(IPC.pixellabExport, p)
  },
  log: {
    write: (level: LogLevel, msg: string, meta?: Record<string, unknown>): void => {
      void ipcRenderer.invoke(IPC.logWrite, { level, msg, meta })
    }
  },
  jobs: {
    stop: (): Promise<void> => ipcRenderer.invoke(IPC.jobsStop),
    onStatus: (callback: (status: BgJobStatus | null) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: BgJobStatus | null): void => callback(payload)
      ipcRenderer.on(IPC.jobsStatus, listener)
      return () => {
        ipcRenderer.removeListener(IPC.jobsStatus, listener)
      }
    }
  },
  git: {
    changes: (): Promise<GitChangesResult> => ipcRenderer.invoke(IPC.gitChanges),
    fileDiff: (relPath: string): Promise<string> => ipcRenderer.invoke(IPC.gitFileDiff, relPath),
    discard: (relPath: string): Promise<{ ok: boolean; err: string }> =>
      ipcRenderer.invoke(IPC.gitDiscard, relPath)
  },
  folder: {
    get: (): Promise<string> => ipcRenderer.invoke(IPC.folderGet),
    choose: (): Promise<ChooseFolderResult> => ipcRenderer.invoke(IPC.folderChoose),
    set: (path: string): Promise<ChooseFolderResult> => ipcRenderer.invoke(IPC.folderSet, path)
  },
  project: {
    onboardStatus: (): Promise<OnboardingStatus> => ipcRenderer.invoke(IPC.projectOnboardStatus),
    onboard: (opts: { createVault: boolean; setGate: boolean }): Promise<OnboardingResult> =>
      ipcRenderer.invoke(IPC.projectOnboard, opts)
  },
  permission: {
    get: (): Promise<PermissionMode> => ipcRenderer.invoke(IPC.permissionGet),
    set: (mode: PermissionMode): Promise<void> => ipcRenderer.invoke(IPC.permissionSet, mode),
    onRequest: (callback: (request: PermissionRequest) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: PermissionRequest): void => callback(payload)
      ipcRenderer.on(IPC.permissionRequest, listener)
      return () => {
        ipcRenderer.removeListener(IPC.permissionRequest, listener)
      }
    },
    respond: (id: string, decision: PermissionDecision): void => {
      ipcRenderer.send(IPC.permissionRespond, id, decision)
    },
    onSessionAllow: (callback: (programs: string[]) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: string[]): void => callback(payload)
      ipcRenderer.on(IPC.permissionSessionAllow, listener)
      return () => {
        ipcRenderer.removeListener(IPC.permissionSessionAllow, listener)
      }
    }
  },
  tools: {
    list: (): Promise<ToolInfo[]> => ipcRenderer.invoke(IPC.toolsList),
    setEnabled: (id: string, enabled: boolean): Promise<void> =>
      ipcRenderer.invoke(IPC.toolsSetEnabled, id, enabled)
  },
  catalog: {
    agents: (): Promise<CatalogEntry[]> => ipcRenderer.invoke(IPC.catalogAgents),
    skills: (): Promise<CatalogEntry[]> => ipcRenderer.invoke(IPC.catalogSkills)
  },
  notes: {
    readTodos: (): Promise<TodoItem[]> => ipcRenderer.invoke(IPC.notesReadTodos),
    writeTodos: (items: TodoItem[]): Promise<void> => ipcRenderer.invoke(IPC.notesWriteTodos, items),
    readNote: (): Promise<string> => ipcRenderer.invoke(IPC.notesReadNote),
    writeNote: (content: string): Promise<void> => ipcRenderer.invoke(IPC.notesWriteNote, content)
  },
  terminal: {
    start: (cols: number, rows: number): Promise<void> => ipcRenderer.invoke(IPC.terminalStart, cols, rows),
    onData: (callback: (data: string) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: string): void => callback(payload)
      ipcRenderer.on(IPC.terminalData, listener)
      return () => {
        ipcRenderer.removeListener(IPC.terminalData, listener)
      }
    },
    input: (data: string): void => ipcRenderer.send(IPC.terminalInput, data),
    resize: (cols: number, rows: number): void => ipcRenderer.send(IPC.terminalResize, cols, rows),
    kill: (): Promise<void> => ipcRenderer.invoke(IPC.terminalKill)
  },
  vault: {
    choose: (): Promise<{ status: 'changed' | 'canceled'; root: string }> =>
      ipcRenderer.invoke(IPC.vaultChoose),
    get: (): Promise<string> => ipcRenderer.invoke(IPC.vaultGet),
    list: (): Promise<VaultFile[]> => ipcRenderer.invoke(IPC.vaultList),
    read: (relPath: string): Promise<VaultReadResult> => ipcRenderer.invoke(IPC.vaultRead, relPath),
    write: (relPath: string, content: string): Promise<VaultWriteResult> =>
      ipcRenderer.invoke(IPC.vaultWrite, relPath, content),
    graph: (): Promise<VaultGraphData> => ipcRenderer.invoke(IPC.vaultGraph),
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke(IPC.vaultOpenExternal, url),
    onChange: (callback: (change: VaultChange) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: VaultChange): void => callback(payload)
      ipcRenderer.on(IPC.vaultChanged, listener)
      return () => {
        ipcRenderer.removeListener(IPC.vaultChanged, listener)
      }
    }
  },
  training: {
    list: (): Promise<TrainingSpecialist[]> => ipcRenderer.invoke(IPC.trainingList),
    onChange: (callback: () => void): (() => void) => {
      const listener = (): void => callback()
      ipcRenderer.on(IPC.trainingChanged, listener)
      return () => {
        ipcRenderer.removeListener(IPC.trainingChanged, listener)
      }
    },
    progress: (name: string): Promise<TrainingProgress | null> =>
      ipcRenderer.invoke(IPC.trainingProgress, name),
    openFolder: (name: string): Promise<void> =>
      ipcRenderer.invoke(IPC.trainingOpenFolder, name),
    pickFiles: (multi: boolean): Promise<string[]> =>
      ipcRenderer.invoke(IPC.trainingPickFiles, multi),
    saveRequest: (name: string, req: TrainingRequest): Promise<void> =>
      ipcRenderer.invoke(IPC.trainingSaveRequest, name, req),
    getRequest: (name: string): Promise<TrainingRequest | null> =>
      ipcRenderer.invoke(IPC.trainingGetRequest, name),
    start: (name: string): Promise<TrainingStartResult> => ipcRenderer.invoke(IPC.trainingStart, name),
    stop: (): Promise<void> => ipcRenderer.invoke(IPC.trainingStop),
    onEvent: (callback: (e: TrainingEvent) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: TrainingEvent): void => callback(payload)
      ipcRenderer.on(IPC.trainingEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.trainingEvent, listener)
      }
    }
  },
  selfsteer: {
    start: (task: string): Promise<SelfSteerStartResult> => ipcRenderer.invoke(IPC.selfsteerStart, task),
    plan: (goal: string): Promise<PlanResult> => ipcRenderer.invoke(IPC.selfsteerPlan, goal),
    startLoop: (goal: string, steps: string[]): Promise<LoopResult> =>
      ipcRenderer.invoke(IPC.selfsteerStartLoop, goal, steps),
    startAgentic: (goal: string): Promise<LoopResult> => ipcRenderer.invoke(IPC.selfsteerStartAgentic, goal),
    advise: (goal: string): Promise<AdviseResult> => ipcRenderer.invoke(IPC.selfsteerAdvise, goal),
    autoGoal: (): Promise<AdviseResult> => ipcRenderer.invoke(IPC.selfsteerAutoGoal),
    startAuto: (opts: { maxGoals: number; minutes: number }): Promise<AutoSessionResult> =>
      ipcRenderer.invoke(IPC.selfsteerStartAuto, opts),
    scheduleGet: (): Promise<ScheduleConfig> => ipcRenderer.invoke(IPC.selfsteerScheduleGet),
    scheduleSet: (cfg: ScheduleConfig): Promise<ScheduleConfig> =>
      ipcRenderer.invoke(IPC.selfsteerScheduleSet, cfg),
    scheduleTick: (): Promise<{ ran: boolean }> => ipcRenderer.invoke(IPC.selfsteerScheduleTick),
    gateConfigGet: (): Promise<string> => ipcRenderer.invoke(IPC.selfsteerGateConfigGet),
    gateConfigSet: (command: string): Promise<string> =>
      ipcRenderer.invoke(IPC.selfsteerGateConfigSet, command),
    probeConfigGet: (): Promise<string> => ipcRenderer.invoke(IPC.selfsteerProbeConfigGet),
    probeConfigSet: (command: string): Promise<string> =>
      ipcRenderer.invoke(IPC.selfsteerProbeConfigSet, command),
    gate: (): Promise<GateResult> => ipcRenderer.invoke(IPC.selfsteerGate),
    review: (): Promise<ReviewResult> => ipcRenderer.invoke(IPC.selfsteerReview),
    diff: (): Promise<string> => ipcRenderer.invoke(IPC.selfsteerDiff),
    apply: (auto?: boolean, force?: boolean): Promise<ApplyResultMsg> =>
      ipcRenderer.invoke(IPC.selfsteerApply, auto, force),
    applyModeGet: (): Promise<'merge' | 'pr'> => ipcRenderer.invoke(IPC.selfsteerApplyModeGet),
    applyModeSet: (mode: 'merge' | 'pr'): Promise<'merge' | 'pr'> =>
      ipcRenderer.invoke(IPC.selfsteerApplyModeSet, mode),
    discard: (): Promise<void> => ipcRenderer.invoke(IPC.selfsteerDiscard),
    undo: (): Promise<UndoResult> => ipcRenderer.invoke(IPC.selfsteerUndo),
    target: (): Promise<SelfSteerTarget> => ipcRenderer.invoke(IPC.selfsteerTarget),
    restart: (): Promise<void> => ipcRenderer.invoke(IPC.selfsteerRestart),
    history: (): Promise<SelfSteerHistoryEntry[]> => ipcRenderer.invoke(IPC.selfsteerHistory),
    runs: (): Promise<RunSummary[]> => ipcRenderer.invoke(IPC.selfsteerRuns),
    reviewQueue: (): Promise<ReviewQueueEntry[]> => ipcRenderer.invoke(IPC.selfsteerReviewQueue),
    applyRun: (
      run: { repo: string; branch: string; baseBranch: string; goal: string },
      force?: boolean
    ): Promise<ApplyResultMsg> => ipcRenderer.invoke(IPC.selfsteerApplyRun, run, force),
    preview: (run: { repo: string; branch: string; goal?: string }, vision?: boolean): Promise<SelfSteerPreview> =>
      ipcRenderer.invoke(IPC.selfsteerPreview, run, vision),
    onEvent: (callback: (e: SelfSteerEvent) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: SelfSteerEvent): void => callback(payload)
      ipcRenderer.on(IPC.selfsteerEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.selfsteerEvent, listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
