// Quellen-neutraler, normalisierter Eventstrom — Seed des zentralen Event-Mappers
// (vault/concepts/agent-event-mapping.md). Wächst mit (Tool-Events folgen in 1.2 etc.).
// PURE Typen/Konstanten, KEIN Node-/Electron-Import — von main, preload und renderer nutzbar.

// 7.27c: nur als Typ (Zyklus wird beim Kompilieren gelöscht); selfsteer-runs.ts importiert SelfSteerStepRecord von hier.
import type { ReviewQueueEntry, RunSummary } from './selfsteer-runs'

/** Zustand des Agenten: denkt gerade nach (`thinking`) oder wartet auf Eingabe (`idle`). */
export type AgentStatus = 'thinking' | 'idle'

/**
 * Tool-Aufruf des Agenten (Read/Write/Edit/Bash/Web/…). `input` bleibt roh
 * (`Record<string, unknown>`) — die UI extrahiert sich die Kurzfassung (Dateiname,
 * Befehl …) selbst und kann das volle Objekt im Detail ausklappen. `id` korreliert
 * den späteren `tool_result` (Verzahnung im Verlauf, siehe agent-event-mapping.md).
 */
export interface ToolUse {
  id: string
  name: string
  input: Record<string, unknown>
}

/** Normalisiertes Event aus dem Hauptprozess an alle UI-Verbraucher.
 *  `speaker` (optional): beim Zwei-Agenten-Cross-Check markiert es, von welchem Diskutanten das Event stammt
 *  ('a'=Vorschlag, 'b'=Gegenprüfung, 'synth'=Synthese). Normaler Single-Agent-Chat lässt es weg (undefined). */
export type AgentEvent =
  | { kind: 'status'; status: AgentStatus; speaker?: 'a' | 'b' | 'check' | 'synth' }
  | { kind: 'text'; text: string; speaker?: 'a' | 'b' | 'check' | 'synth' }
  | { kind: 'tool_use'; tool: ToolUse; speaker?: 'a' | 'b' | 'check' | 'synth' }
  // `content` ist bereits zu lesbarem Text reduziert (quellen-neutral, UI bleibt simpel).
  | { kind: 'tool_result'; toolUseId: string; content: string; isError: boolean; speaker?: 'a' | 'b' | 'check' | 'synth' }
  // 7.10: SDK-`session_id` des laufenden Streams (für Multi-Turn-`resume` + Persistenz). Früh im
  // Stream emittiert (jede SDK-Nachricht trägt sie), damit der Renderer auch bei Abbruch resumen kann.
  | { kind: 'session'; sessionId: string }
  // Command-Sichtbarkeit: die im aktuellen Ordner WIRKLICH verfügbaren Slash-Befehle (aus der SDK-
  // init-Message). Der Composer zeigt sie beim Tippen von „/" und warnt bei unbekannten Befehlen —
  // gegen den Live-Befund „getipptes /dream → leerer Turn, GUI sagt erfolgreich".
  | { kind: 'commands'; commands: string[] }
  // 7.30a: Token-/Kosten-Verbrauch eines Turns — kommt aus der finalen SDK-`result`-Message (ein Event je Turn).
  | { kind: 'usage'; usage: SessionUsage; speaker?: 'a' | 'b' | 'check' | 'synth' }
  | { kind: 'done' }
  | { kind: 'error'; message: string }
  | { kind: 'aborted' }

/** 7.30a: kumulierter Token-/Kosten-Verbrauch (pro Turn bzw. aufsummiert je Session). */
export interface SessionUsage {
  inputTokens: number
  outputTokens: number
  costUsd: number // vom SDK gemeldete Äquivalent-Kosten (Max-Abo: Verbrauchs-Indikator, keine echte Rechnung)
}

/** Leerwert + reine Summen-Funktion (testbar). */
export const EMPTY_USAGE: SessionUsage = { inputTokens: 0, outputTokens: 0, costUsd: 0 }
export function addUsage(a: SessionUsage, b: SessionUsage): SessionUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    costUsd: a.costUsd + b.costUsd
  }
}

/** Endergebnis eines agent:send-Aufrufs (Rückgabe der invoke-Promise). */
export type SendStatus = 'done' | 'error' | 'aborted' | 'busy'

/** Rückgabe von `agent:send`: finaler Status + optionale Fehlermeldung. */
export interface SendResult {
  status: SendStatus
  error?: string
}

/** Denk-/Intelligenz-Stufe (SDK `effort`). `xhigh` bewusst weggelassen (sehr hoher Verbrauch). */
export type RunEffort = 'low' | 'medium' | 'high' | 'max'

/**
 * Pro-Nachricht-Optionen fürs Senden (3.x). Alle optional:
 * - `agentName`: im Dashboard ausgewählter Agent (System-Prompt-Append + dessen Modell).
 * - `model`: SDK-Modell-ID (z. B. `claude-opus-4-8`); ein Agent-Modell hat Vorrang.
 * - `thinking`: erweitertes Denken an (adaptiv) / aus.
 * - `effort`: Denk-/Intelligenz-Stufe.
 */
export interface SendOptions {
  agentName?: string
  model?: string
  thinking?: boolean
  effort?: RunEffort
  attachments?: string[] // Bildpfade, die der Agent per Read/Vision ansehen kann
  // 7.10: SDK-`session_id` einer fortzusetzenden Unterhaltung. Gesetzt ab der 2. Nachricht eines Chats
  // (oder beim Öffnen einer gespeicherten Session) → Multi-Turn-Kontext via `query({ resume })`.
  resumeSessionId?: string
  rounds?: number // Zwei-Agenten-Cross-Check: Debatten-Runden (1–3, Default 2); beim normalen Chat ignoriert
  // Zwei-Agenten-Cross-Check: Modell pro Sprecher (Diversität A≠B). Fehlt eines → Fallback auf `model`.
  // `synth` + der Konvergenz-Schiedsrichter nutzen immer `model` (neutral). Beim normalen Chat ignoriert.
  modelA?: string
  modelB?: string
}

/** Schmale, getypte Oberfläche, die der Preload via contextBridge bereitstellt. */
export interface AgentApi {
  send: (prompt: string, opts?: SendOptions) => Promise<SendResult>
  crossCheck: (topic: string, opts?: SendOptions) => Promise<SendResult> // Zwei-Agenten-Cross-Check (A→B→Synthese)
  stop: () => Promise<boolean>
  onEvent: (callback: (event: AgentEvent) => void) => () => void
  pickImages: () => Promise<string[]> // Datei-Dialog für Chat-Bild-Anhänge
}

/**
 * 7.10 — Persistierte Chat-Session. Kopf-Daten (Liste) + Verlauf. `id` ist eine STABILE lokale id
 * (Renderer erzeugt sie bei „neuer Chat"); `sdkSessionId` = letzte SDK-`session_id` für `resume`
 * (Multi-Turn + Fortsetzen nach App-Neustart). `items` = serialisierter Verlauf des Renderers
 * (`TranscriptItem[]`), vom Hauptprozess als OPAKES JSON behandelt (kein Renderer-Typ-Import im Main).
 */
export interface ChatSessionMeta {
  id: string
  title: string
  createdAt: string // ISO
  updatedAt: string // ISO
  sdkSessionId?: string
  cwd?: string // Arbeitsordner zum Zeitpunkt der Session (informativ)
  usage?: SessionUsage // 7.30a: kumulierter Token-/Kosten-Verbrauch der Session (für Wiederanzeige nach Reload)
}
/** Vollständige Chat-Session: Kopfdaten aus `ChatSessionMeta` + opak serialisierter Verlauf (`items`). */
export interface ChatSession extends ChatSessionMeta {
  items: unknown[]
}

/** Session-Persistenz (7.10): auflisten, laden, speichern, löschen. */
export interface SessionsApi {
  list: () => Promise<ChatSessionMeta[]>
  load: (id: string) => Promise<ChatSession | null>
  save: (session: ChatSession) => Promise<void>
  remove: (id: string) => Promise<void>
}

/** 7.12 — eine geänderte Datei im Arbeitsordner (aus `git status`). */
export interface ChangedFile {
  path: string // relativ zum Arbeitsordner (POSIX-Trennzeichen)
  status: 'modified' | 'added' | 'deleted' | 'untracked' | 'renamed'
  staged: boolean
}
/** Ergebnis von `git:changes`: ob ein Repo vorliegt und welche Dateien geändert sind. */
export interface GitChangesResult {
  isRepo: boolean
  files: ChangedFile[]
}
/**
 * 7.12 — Diff-Ansicht der Chat-Edits: die Änderungen im Arbeitsordner (`currentCwd`) sehen und PRO DATEI
 * zurücknehmen. Wie die Source-Control-Ansicht in VSCode, auf den vom Chat-Agenten editierten Ordner.
 */
export interface GitApi {
  changes: () => Promise<GitChangesResult>
  fileDiff: (relPath: string) => Promise<string>
  discard: (relPath: string) => Promise<{ ok: boolean; err: string }>
}

/** Ergebnis eines Ordner-Wahl-Dialogs bzw. -Wechsels. */
export type ChooseFolderResult =
  | { status: 'changed'; cwd: string } // neuer Ordner gesetzt
  | { status: 'canceled'; cwd: string } // Dialog abgebrochen -> cwd unverändert
  | { status: 'busy'; cwd: string } // laufende Query -> Wechsel verweigert
  | { status: 'notfound'; cwd: string } // Pfad existiert nicht (mehr) -> cwd unverändert

/** Arbeitsordner-API: aktuellen Pfad abfragen, per Dialog wählen oder direkt setzen. */
export interface FolderApi {
  get: () => Promise<string>
  choose: () => Promise<ChooseFolderResult>
  // 3.x: Arbeitsordner direkt auf einen Pfad setzen (Ordner-Verwaltung -> Dashboard laden).
  set: (path: string) => Promise<ChooseFolderResult>
}

/** FP.5: Onboarding-Status des aktiven Fremd-Projekts. `applicable` nur für ein nacktes Fremd-Git-Repo
 * (kein vault/CLAUDE.md/.claude) — vorhandenes Setup wird respektiert (kein Banner). */
export interface OnboardingStatus {
  applicable: boolean
  hasVault: boolean
  hasClaudeMd: boolean
  hasClaudeDir: boolean
  gateSuggestion: string | null // Vorschlag für den Custom-Gate-Befehl (aus dem Profil), sonst null
  envWarning: boolean // `.env` existiert, ist aber nicht in `.gitignore`
}

/** FP.5: Ergebnis des Einrichtens (nur Fehlendes wird angelegt). */
export interface OnboardingResult {
  vaultCreated: boolean
  planCreated: boolean
  gateSet: string | null // gesetzter Gate-Befehl, sonst null
}

/** FP.5: Onboarding-Assistent für Fremd-Projekte (Status lesen + opt-in einrichten). */
export interface ProjectApi {
  onboardStatus: () => Promise<OnboardingStatus>
  onboard: (opts: { createVault: boolean; setGate: boolean }) => Promise<OnboardingResult>
}

/** Permission-Modus der Session — steuert, ob/wie vor Tool-Ausführungen gefragt wird. */
export type PermissionMode = 'default' | 'acceptEdits' | 'plan' | 'bypassPermissions'

/** Antwort der UI auf eine `PermissionRequest`: erlauben, verweigern — oder (nur Bash, einfacher Befehl)
 *  dieses Programm für den Rest der App-Laufzeit erlauben (`allowSession`, s. tool-permission.ts). */
export type PermissionDecision = 'allow' | 'deny' | 'allowSession'

/** Anfrage des Hauptprozesses an die UI: darf dieses (mutierende) Tool laufen? `id` korreliert die Antwort. */
export interface PermissionRequest {
  id: string
  toolName: string
  input: Record<string, unknown>
  title?: string
  // Bash-Session-Allowlist: erster Token des Befehls (z. B. „python") — gesetzt, wenn die UI
  // „<exe> immer erlauben (bis Neustart)" anbieten soll. Fehlt bei anderen Tools.
  sessionKey?: string
}

/** Permission-Gate-API: Modus lesen/setzen + eingehende Tool-Freigabe-Anfragen verwalten. */
export interface PermissionApi {
  get: () => Promise<PermissionMode>
  set: (mode: PermissionMode) => Promise<void>
  onRequest: (callback: (request: PermissionRequest) => void) => () => void
  respond: (id: string, decision: PermissionDecision) => void
  // Bash-Session-Allowlist sichtbar machen: der Main pusht die aktuelle Liste freigegebener Programme
  // (z. B. ['python']) nach jeder „immer erlauben"-Freigabe. Gibt Unsubscribe zurück.
  onSessionAllow: (callback: (programs: string[]) => void) => () => void
}

/** Werkzeuge (3.1): Kategorie eines schaltbaren Eintrags. */
export type ToolKind = 'builtin' | 'mcp' | 'skill'

/** Katalog-Eintrag eines eingebauten Tools — PURE Daten, von main UND renderer genutzt. */
export interface ToolCatalogEntry {
  id: string // echter SDK-Toolname, z. B. 'Read'
  label: string // deutsche Anzeige
  description: string
  readOnly: boolean // Lese-Tool (steht in allowedTools -> kein Prompt) vs. mutierend (Write/Edit)
}

/**
 * Eingebaute Claude-Tools, die in der Agent-Session scharf sind (Schritt 1.2/1.4).
 * Quelle der Wahrheit für `agent.ts` (READ_ONLY/ALL_TOOLS werden hieraus abgeleitet) UND die
 * Werkzeuge-Ansicht. Reihenfolge = Anzeige-Reihenfolge. Bash bewusst NICHT (User-Entscheid;
 * echtes Terminal ist Schritt 1.5).
 */
export const BUILTIN_TOOLS: ToolCatalogEntry[] = [
  { id: 'Read', label: 'Datei lesen', description: 'Inhalt einer Datei lesen.', readOnly: true },
  { id: 'Glob', label: 'Dateien finden', description: 'Dateien per Namensmuster finden (Glob).', readOnly: true },
  { id: 'Grep', label: 'In Dateien suchen', description: 'Volltextsuche im Code/Dateien (Grep).', readOnly: true },
  { id: 'WebFetch', label: 'Webseite abrufen', description: 'Eine URL abrufen und lesen.', readOnly: true },
  { id: 'WebSearch', label: 'Web-Suche', description: 'Im Web nach Informationen suchen.', readOnly: true },
  { id: 'Write', label: 'Datei schreiben', description: 'Datei neu anlegen oder überschreiben.', readOnly: false },
  { id: 'Edit', label: 'Datei bearbeiten', description: 'Gezielte Änderungen in einer bestehenden Datei.', readOnly: false },
  // 7.11: Bash = volle Shell (git/npm/Skripte) — „alles wie in VSCode". Mächtigster Schalter (kann auch
  // schreiben/löschen). Standardmäßig AUS (ipc.ts seedet disabledTools) und permission-gated; nur im Chat.
  { id: 'Bash', label: 'Terminal / Befehle', description: 'Shell-Befehle ausführen (git, npm, Skripte). Sehr mächtig — nur mit Bestätigung; standardmäßig aus.', readOnly: false }
]

/** Ein schaltbares Werkzeug mit aktuellem An/Aus-Zustand (der Hauptprozess ist die Quelle der Wahrheit). */
export interface ToolInfo {
  id: string
  label: string
  description: string
  kind: ToolKind
  enabled: boolean
}

/**
 * Werkzeuge-Schalter (3.1). Deaktivierte Tools werden in `buildToolOptions` aus `tools`/`allowedTools`
 * entfernt -> das SDK gibt sie dem Modell gar nicht erst, in JEDEM Permission-Modus gesperrt.
 * Änderungen gelten ab der nächsten Anfrage (Liste wird bei `runQuery`-Start gelesen).
 */
export interface ToolsApi {
  list: () => Promise<ToolInfo[]>
  setEnabled: (id: string, enabled: boolean) => Promise<void>
}

/** Schmale Terminal-Oberfläche: ein eingebettetes Shell-Panel (node-pty + xterm.js, Schritt 1.5). */
export interface TerminalApi {
  start: (cols: number, rows: number) => Promise<void>
  onData: (callback: (data: string) => void) => () => void
  input: (data: string) => void
  resize: (cols: number, rows: number) => void
  kill: () => Promise<void>
}

/** Herkunfts-Ebene eines Katalog-Eintrags (Benutzer-Ebene vs. Projekt-Ebene). */
export type CatalogScope = 'user' | 'project'

/** Art des Katalog-Eintrags: Agent oder Skill. */
export type CatalogKind = 'agent' | 'skill'

/**
 * Ein Eintrag aus dem Agent-/Skill-Katalog (Schritt 3.2). `source` = absoluter Pfad zur
 * Quelldatei (für `title`-Tooltip). Scope trennt Benutzer- und Projekt-Ebene.
 */
export interface CatalogEntry {
  name: string
  description: string
  scope: CatalogScope
  kind: CatalogKind
  source: string
}

/** Katalog-API: Agents und Skills (Schritt 3.2). */
export interface CatalogApi {
  agents: () => Promise<CatalogEntry[]>
  skills: () => Promise<CatalogEntry[]>
}

/** Ein TODO-Eintrag (Schritt 3.3). KEIN id im Persistenz-Format — id wird nur im Renderer für React-Keys erzeugt. */
export interface TodoItem {
  text: string
  done: boolean
}

/** TODOs- und Notizen-API (Schritt 3.3). Daten als Markdown-Dateien im userData-Ordner. */
export interface NotesApi {
  readTodos: () => Promise<TodoItem[]>
  writeTodos: (items: TodoItem[]) => Promise<void>
  readNote: () => Promise<string>
  writeNote: (content: string) => Promise<void>
}

/** Art der Dateiänderung im Vault. */
export type VaultChangeType = 'add' | 'change' | 'unlink'

/** Eine Dateiänderung im Vault — `path` ist POSIX-Relativpfad ab Vault-Wurzel. */
export interface VaultChange {
  type: VaultChangeType
  path: string
}

/** Ein Vault-Eintrag: relativer POSIX-Pfad, Basisname ohne .md, Ordner. */
export interface VaultFile {
  /** Relativer POSIX-Pfad ab Vault-Wurzel, z. B. "lessons/foo.md" */
  path: string
  /** Basisname ohne .md, z. B. "foo" */
  name: string
  /** Ordner, z. B. "lessons" oder "" für Wurzeldateien */
  dir: string
}

/** Ergebnis eines vault:read-Aufrufs. */
export type VaultReadResult =
  | { status: 'ok'; content: string }
  | { status: 'error'; message: string }

/** Ergebnis eines vault:write-Aufrufs (G3: Editieren / „Merk-dir"). */
export type VaultWriteResult =
  | { status: 'ok'; path: string }
  | { status: 'error'; message: string }

/** Ein Knoten im Vault-Graph (G3): eine .md-Seite. `area` aus Frontmatter, `dir` = Ordner/Typ. */
export interface VaultNode {
  id: string // POSIX-Relativpfad (= VaultFile.path)
  name: string // Titel (H1) oder Dateiname
  dir: string // Ordner (decisions/lessons/…) bzw. '' für Wurzel
  area?: string // Frontmatter area, falls vorhanden
  degree: number // Anzahl Kanten
}

/** Eine (gerichtete) Wikilink-Kante zwischen zwei Seiten. */
export interface VaultEdge {
  source: string // id der verlinkenden Seite
  target: string // id der verlinkten Seite
}

/** Vault als Graph + automatische „Insights" (Lücken/Hubs) — Vorbild llm_wiki. */
export interface VaultGraphData {
  nodes: VaultNode[]
  edges: VaultEdge[]
  insights: {
    isolated: string[] // Seiten ohne Verbindung (degree 0) — „Wissenslücken"
    hubs: { id: string; degree: number }[] // am stärksten verknüpfte Seiten
    brokenLinks: number // Wikilinks, deren Ziel nicht existiert
  }
}

/** Vault-API (Schritt 4.1/4.2): Obsidian-Vault lesen, navigieren und auf Änderungen reagieren. */
export interface VaultApi {
  choose: () => Promise<{ status: 'changed' | 'canceled'; root: string }>
  get: () => Promise<string>
  list: () => Promise<VaultFile[]>
  read: (relPath: string) => Promise<VaultReadResult>
  /** G3: Datei schreiben/anlegen (pfadsicher, nur .md innerhalb der Wurzel). */
  write: (relPath: string, content: string) => Promise<VaultWriteResult>
  graph: () => Promise<VaultGraphData> // G3: Knoten + Wikilink-Kanten + Insights
  openExternal: (url: string) => Promise<void>
  /** Abonniert Vault-Dateiänderungen (add/change/unlink). Gibt Unsubscribe zurück. */
  onChange: (callback: (change: VaultChange) => void) => () => void
}

// ---- Training (6.3/6.4) -----------------------------------------------------

/** Ein einzelner Trainingslauf eines Spezialisten. */
export interface TrainingRun {
  task: string
  score: number
  ts?: string
  note?: string
}

/** Ein trainierter Spezialist mit Score-Verlauf und Gehirn-Markdown. */
export interface TrainingSpecialist {
  name: string
  domain: string
  scores: number[]
  brain: string
}

/** Fortschritt eines laufenden Trainings — aus progress.json gelesen. */
export interface TrainingProgress {
  running: boolean
  current: number
  total: number
  label: string
  startedAtMs: number
  avgRunMs: number
}

/** Ein Trainings-Auftrag — wird als request.json im Spezialisten-Verzeichnis gespeichert. */
export interface TrainingRequest {
  reference: string
  runs: number
  judge: string
  inspiration: string[]
  requestedAtMs: number
  status: string
  width?: number // optionale harte Größenvorgabe (px), vom Main exakt erzwungen
  height?: number
  notes?: string // freie Hinweise an die Analyse des Producers (Soft-Guidance)
}

/** Ergebnis von `training.start` (Backend-Runner, 6.x). */
export type TrainingStartResult =
  | { status: 'done' | 'stopped'; completed: number }
  | { status: 'busy' | 'norequest' | 'norepo' | 'nokey' | 'error'; message?: string }

/** Live-Events des Trainings-Laufs (eigener Kanal): Producer-/Judge-Streams + Phasen. */
export type TrainingEvent =
  | { kind: 'agent'; event: AgentEvent } // Producer (Specialist) Stream
  | { kind: 'judge'; event: AgentEvent } // separater Judge (Doer≠Judge)
  | { kind: 'phase'; phase: string }

/** Training-API: Spezialisten aus ~/.claude/training/ lesen, live-Updates abonnieren, Lauf starten. */
export interface TrainingApi {
  list: () => Promise<TrainingSpecialist[]>
  onChange: (cb: () => void) => () => void
  progress: (name: string) => Promise<TrainingProgress | null>
  openFolder: (name: string) => Promise<void>
  pickFiles: (multi: boolean) => Promise<string[]>
  saveRequest: (name: string, req: TrainingRequest) => Promise<void>
  getRequest: (name: string) => Promise<TrainingRequest | null>
  start: (name: string) => Promise<TrainingStartResult> // 6.x: Backend-Loop (Producer→PixelLab→Judge)
  stop: () => Promise<void>
  onEvent: (cb: (e: TrainingEvent) => void) => () => void
}

// ---- Self-Steering (G5.1) ----------------------------------------------------

/** Ergebnis von `selfsteer.start` (Builder-Lauf im Worktree fertig). */
export type SelfSteerStartResult =
  | { status: 'committed' | 'nochange' | 'aborted' }
  | { status: 'busy' | 'dirty' | 'norepo' | 'error'; message?: string }

/** Ergebnis des Gates (verify + build im Worktree). */
export interface GateResult {
  ok: boolean
  gated?: boolean // 7.23: false = kein verify/build-Skript im Ziel-Repo → kein automatisches Gate gelaufen
}

/** 7.25: Ergebnis des Vorschlags-Modus (Decider als read-only Berater — schlägt vor, führt NICHTS aus). */
export type AdviseResult =
  | { status: 'step'; step: string } // konkreter Vorschlag für den nächsten Schritt
  | { status: 'done' } // nichts Sinnvolles offen / Ziel erreicht
  | { status: 'busy' }
  | { status: 'norepo' }
  | { status: 'error'; message: string }

/** 7.23: Ziel-Repo eines Self-Steering-Laufs (das gewählte Projekt bzw. die GUI selbst). */
export interface SelfSteerTarget {
  name: string // Basisname des Repos (Anzeige)
  path: string // absoluter Pfad ('' = kein Git-Repo gefunden)
  isGui: boolean // true = die GUI baut sich selbst um; false = Fremd-Projekt
  gateSuggestion: string | null // Sprint D: Gate-Befehl-Vorschlag aus dem Projekt-Profil (Placeholder), sonst null
}

/** Vision-Slice 2/3: On-Demand-Screenshots des Branch-Stands (PNG als data-URL); `err` = warum leer.
 *  `vision` = optionales advisory Opus-Urteil zum repräsentativen Shot (Slice 3). */
export interface SelfSteerPreview {
  shots: { name: string; dataUrl: string }[]
  vision?: { verdict: string; text: string } // verdict: 'ok'|'concern'|'unknown'
  err?: string
}

/** Self-Edit-Affordance: Wirkt eine angewandte Änderung erst nach Neustart? `restart` = Hauptprozess/
 *  Build/Preload betroffen → App neu starten; `reload` = nur Renderer → Ctrl+R/HMR; `none` = Docs/Skripte. */
export type RestartImpact = 'restart' | 'reload' | 'none'

/** Ergebnis von `selfsteer.apply` (Merge → main + Push). `blocked` = Leitplanke gegriffen. */
export type ApplyResultMsg =
  | { status: 'applied'; pushed: boolean; restart?: RestartImpact } // restart: Hinweis, ob Neustart nötig
  // FP.7: PR-Modus — Branch gepusht + (optional) Draft-PR; `main` UNBERÜHRT. prUrl null = gh nicht verfügbar.
  | { status: 'pr'; pushed: boolean; prUrl: string | null; ghErr?: string }
  // G5.3/Enforcement: verweigert. `forceable` = manueller Apply berührt Schutzdateien → mit
  // ausdrücklicher Bestätigung (force) erzwingbar. Secrets (.env*/.mcp.json) sind NIE forceable.
  | { status: 'blocked'; reason: string; forceable?: boolean }
  | { status: 'error'; message: string }

/** Live-Events des Self-Steering-Laufs (eigener Kanal): Builder-/Reviewer-Events + Gate-Ausgabe + Phasen. */
export type SelfSteerEvent =
  | { kind: 'agent'; event: AgentEvent }
  | { kind: 'review'; event: AgentEvent }
  | { kind: 'gate'; text: string }
  | { kind: 'phase'; phase: string }
  // G5.4: Fortschritt im Mehrschritt-Loop (innere Streams laufen über agent/review/gate).
  | {
      kind: 'step'
      index: number
      total: number // 0 = unbekannt (autonomer Loop, G5.5)
      title: string
      phase: 'building' | 'gating' | 'reviewing' | 'passed' | 'failed'
      verdict?: 'pass' | 'fail' | 'unknown'
      attempt?: number // G5.5: Korrektur-Versuch (1 = Erstversuch, 2 = nach Selbstkorrektur)
    }
  // G5.2: welches autonom gewählte Ziel der Auto-Loop GERADE abarbeitet (für die Live-Anzeige).
  | { kind: 'autoGoal'; index: number; goal: string }
  // G5.3: Lebenszyklus der Auto-Session (running=true beim Start, false am Ende mit Ergebnis) — so zeigt
  // die Live-Anzeige auch vom Scheduler ausgelöste Läufe identisch zu manuell gestarteten.
  | { kind: 'autoSession'; running: boolean; goals?: AutoGoalRecord[] }

/** Ergebnis des Planners (G5.4): das Ziel in konkrete Schritte zerlegt (≤5). */
export interface PlanResult {
  steps: string[]
}

/** Ergebnis eines Mehrschritt-Loops (G5.4). Worktree bleibt danach für Apply/Diff/Discard stehen. */
export interface LoopResult {
  status: 'done' | 'stopped' | 'error' | 'busy' | 'dirty' | 'norepo'
  stoppedAt?: number // 1-basierter Schritt, an dem der Loop hielt (bei 'stopped')
  completed?: number // Anzahl verifizierter Schritte (auf dem Branch, anwendbar)
  reason?: string
}

/** Ergebnis des Reviewer-Agents (G5.2, Doer≠Judge): adversariales Urteil vor der Freigabe. */
export interface ReviewResult {
  verdict: 'pass' | 'fail' | 'unknown'
  reviewNote?: string // vollständiger Reviewer-Text (für Audit/Anzeige)
}

/** 7.17 Audit: Ergebnis eines einzelnen Loop-Schritts (für den aufklappbaren Verlauf). */
export interface SelfSteerStepRecord {
  title: string
  outcome: 'passed' | 'failed'
  verdict?: 'pass' | 'fail' | 'unknown'
  attempts?: number // Korrektur-Versuche (autonomer Loop); fehlt/1 = ohne Korrektur
  reviewNote?: string // vollständiger Reviewer-Text dieses Schritts (für Audit/Anzeige)
}

/** Ein Eintrag im Self-Steering-Verlauf (G5.2). In userData persistiert (nicht im Repo → dirtyt nichts). */
export interface SelfSteerHistoryEntry {
  task: string
  outcome: 'applied' | 'discarded' | 'gatefail' | 'pr'
  verdict?: 'pass' | 'fail' | 'unknown'
  auto?: boolean // G5.3: automatisch angewandt (Reviewer PASS, keine Schutzpfade)
  steps?: number // G5.4: Anzahl Schritte (Mehrschritt-Loop); fehlt = Einzellauf
  ts: number
  // 7.16 Rollback: Merge-Commit + Stand davor (nur bei 'applied') → „Rückgängig" möglich.
  mergeSha?: string
  preMergeSha?: string
  reverted?: boolean // 7.16: dieser Apply wurde per Revert rückgängig gemacht
  repo?: string // 7.23: Ziel-Repo des Laufs (für „Rückgängig" am richtigen Repo; fehlt = GUI-Repo, alt)
  // 7.17 Audit-Trail (aufklappbar in der UI):
  pushed?: boolean // nach dem Merge/Push erfolgreich gepusht? ('applied' bzw. FP.7 'pr')
  prUrl?: string // FP.7: URL des erstellten Draft-PR (nur 'pr', falls gh verfügbar)
  usage?: SessionUsage // FP.8: Token-/Kosten-Verbrauch des Laufs
  stoppedReason?: string // warum der Lauf endete (z. B. „Schritt 3: Gate rot.")
  perStep?: SelfSteerStepRecord[] // Schritt-für-Schritt-Ergebnis (Mehrschritt-Loop)
  reviewNote?: string // letzter vollständiger Reviewer-Text des Laufs (für Audit/Anzeige)
  diffSnapshot?: string // angewandter/verworfener Diff (gekürzt)
}

/** Ergebnis von `selfsteer.undo` (7.16): den jüngsten Apply per `git revert` zurücknehmen. */
export type UndoResult =
  | { status: 'reverted'; pushed: boolean }
  | { status: 'none' } // kein rückgängig machbarer Apply im Verlauf
  | { status: 'stale' } // es gibt neuere Commits → nur der jüngste Apply ist sicher rückgängig
  | { status: 'dirty' } // Live-Ordner hat uncommittete Änderungen
  | { status: 'busy' } // ein Lauf/Vorgang ist aktiv
  | { status: 'norepo' }
  | { status: 'error'; message: string }

/**
 * G5: Konfiguration des autonomen Auto-Laufs/Zeitplans. In `userData/selfsteer-schedule.json` persistiert.
 * `intervalMinutes` = Abstand zwischen Auto-Läufen; `timeBudgetMinutes` = Zeitbudget je Auto-Session;
 * `maxGoals` = max. Ziele je Session; `lastRun` = letzter Start (ms) bzw. null. Werte werden geclampt.
 */
export interface ScheduleConfig {
  enabled: boolean
  intervalMinutes: number
  timeBudgetMinutes: number
  maxGoals: number
  lastRun: number | null
}

/** G5: ein autonom gewähltes + abgearbeitetes Ziel einer Auto-Session (für den Abschluss-Report). */
export interface AutoGoalRecord {
  goal: string
  completed: number // verifizierte Schritte (0 = nichts → kein Branch)
}

/** G5: Ergebnis einer Auto-Session (mehrere Ziele nacheinander, KEIN Auto-Merge). */
export interface AutoSessionResult {
  status: 'done' | 'stopped' | 'busy' | 'norepo' | 'dirty'
  goals: AutoGoalRecord[]
  reason?: string
  missionComplete?: boolean // Sprint C: Autonomie fand nichts Offenes/Sicheres mehr (Mission abgeschlossen)
}

/** Self-Steering-API (G5.1): die App ändert ihren eigenen Code isoliert + mit Freigabe. */
export interface SelfSteerApi {
  start: (task: string) => Promise<SelfSteerStartResult> // Worktree + Builder-Lauf + commit
  plan: (goal: string) => Promise<PlanResult> // G5.4: Ziel → Schrittliste (Planner)
  startLoop: (goal: string, steps: string[]) => Promise<LoopResult> // G5.4: Schritte sequentiell abarbeiten
  startAgentic: (goal: string) => Promise<LoopResult> // G5.5: autonomer Loop (Decider + Selbstkorrektur)
  advise: (goal: string) => Promise<AdviseResult> // 7.25: Vorschlags-Modus (read-only Berater, keine Ausführung)
  autoGoal: () => Promise<AdviseResult> // G5.1: Decider wählt AUTONOM ein sicheres Ziel aus dem Backlog (read-only)
  startAuto: (opts: { maxGoals: number; minutes: number }) => Promise<AutoSessionResult> // G5.2: autonomer Auto-Loop (mehrere Ziele, KEIN Merge)
  scheduleGet: () => Promise<ScheduleConfig> // G5.3: Zeitplan lesen (geclampt)
  scheduleSet: (cfg: ScheduleConfig) => Promise<ScheduleConfig> // G5.3: Zeitplan speichern (geclampt, persistiert)
  scheduleTick: () => Promise<{ ran: boolean }> // G5.3: Heartbeat — startet fälligen Auto-Lauf (nur bei offener App)
  gateConfigGet: () => Promise<string> // CG: Custom-Gate-Befehl des aktiven Repos ('' = keiner)
  gateConfigSet: (command: string) => Promise<string> // CG: Custom-Gate-Befehl fürs aktive Repo setzen (leer = löschen)
  probeConfigGet: () => Promise<string> // Builder-Exec Stufe 1: read-only Probe-Befehl des aktiven Repos ('' = keiner)
  probeConfigSet: (command: string) => Promise<string> // Builder-Exec Stufe 1: Probe-Befehl fürs aktive Repo setzen (leer = löschen)
  gate: () => Promise<GateResult> // npm run verify + build im Worktree
  review: () => Promise<ReviewResult> // G5.2: Reviewer-Agent (Doer≠Judge) prüft den Diff
  diff: () => Promise<string> // unified diff main..branch
  apply: (auto?: boolean, force?: boolean) => Promise<ApplyResultMsg> // merge → main + push (auto: G5.3-Guards; force: Schutzpfad-Bestätigung beim manuellen Apply)
  applyModeGet: () => Promise<'merge' | 'pr'> // FP.7: Apply-Modus des aktiven Repos (Default merge)
  applyModeSet: (mode: 'merge' | 'pr') => Promise<'merge' | 'pr'> // FP.7: PR-Modus pro Repo opt-in
  discard: () => Promise<void> // Worktree + Branch verwerfen (main makellos)
  undo: () => Promise<UndoResult> // 7.16: den jüngsten Apply per git revert zurücknehmen
  target: () => Promise<SelfSteerTarget> // 7.23: welches Repo ist Ziel (gewähltes Projekt vs. GUI selbst)
  restart: () => Promise<void> // app.relaunch()
  history: () => Promise<SelfSteerHistoryEntry[]> // G5.2: Verlauf der Selbst-Änderungen
  runs: () => Promise<RunSummary[]> // 7.27c: Headless-Audits (Nachtläufe) als lesbare Summaries
  reviewQueue: () => Promise<ReviewQueueEntry[]> // Sprint E: awaiting-review-Läufe (Branch existiert), risiko-annotiert + vorsortiert
  applyRun: (run: { repo: string; branch: string; baseBranch: string; goal: string }, force?: boolean) => Promise<ApplyResultMsg> // Sprint E: einen Review-Queue-Branch mergen + pushen (Branch-only, gleiche Leitplanken wie manueller Apply)
  preview: (run: { repo: string; branch: string; goal?: string }, vision?: boolean) => Promise<SelfSteerPreview> // Vision-Slice 2/3: On-Demand-Screenshots (+ optional Opus-Vision-Urteil)
  onEvent: (cb: (e: SelfSteerEvent) => void) => () => void
}

/** 7.22c: ein aus dem Chat-Verlauf extrahierter Lesson-Vorschlag (vor dem Übernehmen editierbar). */
export interface LessonCandidate {
  title: string
  body: string
  area: string // ui|engine|art|training|infra|general
  scope: 'project' | 'global' // Projekt-Gehirn (cwd/vault) oder globales Gehirn (app-brain/lessons)
}

/** 7.22c: Ergebnis des Übernehmens eines Lesson-Vorschlags. */
export type LessonSaveResult =
  | { status: 'ok'; path: string; scope: 'project' | 'global' }
  | { status: 'error'; message: string }

/** 7.22c: Erkenntnisse aus dem aktuellen Chat vorschlagen + übernehmen (ins Projekt- oder globale Gehirn). */
export interface LessonsApi {
  suggest: (transcript: string) => Promise<LessonCandidate[]> // 0–2 Kandidaten aus dem Verlauf (LLM-Extraktion)
  save: (candidate: LessonCandidate) => Promise<LessonSaveResult>
}

/** 7.26b: ein Gehirn-Index-Eintrag (`- [[slug]] — hook`) — Rohstoff für den Idle-Erinnerungs-Hinweis. */
export interface BrainEntry {
  slug: string // z. B. „lessons/cjs-main-esm-dep-startfehler"
  hook: string // Einzeiler hinter dem Slug (Stichworte für die lokale Relevanz-Suche)
}

/** Gehirn-Gesundheit: passive Frühwarn-Kennzahlen über einen Lessons-Index (dumm, kein LLM). */
export interface BrainHealth {
  indexChars: number
  maxChars: number
  truncatedChars: number // wie viel der Karte pro Anfrage gekappt wird (>0 = /dream fällig)
  referenced: number // Lesson-Verweise im Index
  lessonFiles: number // tatsächliche Lesson-Dateien
  lyingBullets: string[] // Verweis ohne Datei (Index lügt)
  orphanLessons: string[] // Datei ohne Verweis (Dunkelmaterie)
}
/** Gehirn-Gesundheit für beide Indizes (null = nicht vorhanden). */
export interface BrainHealthReport {
  project: BrainHealth | null
  global: BrainHealth | null
  // Summe des pro Anfrage WIRKLICH injizierten Gehirn-Kontexts (Kern + gekappte Schichten) in Zeichen.
  // `truncatedChars` misst nur PRO Index; dieser Wert ist das, was insgesamt ins Kontextfenster geht und
  // wächst, wenn das Gedächtnis kompoundiert (CLAUDE.md: „volle Kontextfenster verschlechtern die Qualität").
  injectedChars: number
}

/** 7.26b: read-only Zugriff aufs Gehirn für die Companion-Figur (lokal, ohne SDK/Kosten). */
export interface BrainApi {
  lessons: () => Promise<BrainEntry[]> // globaler + Projekt-Index, geparst + dedupliziert
  health: () => Promise<BrainHealthReport> // passive Gehirn-Gesundheit (read-only)
}

/** 7.27a: Session-Recap — erzählende Zusammenfassung des Verlaufs (LLM, Sonnet). Leer → '' (kein Aufruf). */
export interface RecapApi {
  generate: (transcript: string) => Promise<string> // '' bei zu wenig Substanz / belegtem Slot
  selfsteer: (eventsFile: string) => Promise<string> // 7.27c/2: Nachtlauf erzählen (per Audit-id); '' trivial/belegt
}

/** 7.29b: Status eines laufenden Hintergrund-Jobs (für den tab-übergreifenden Indikator). null = keiner läuft. */
export interface BgJobStatus {
  kind: 'selfsteer' | 'training'
  label: string // z. B. Self-Steering-Ziel bzw. Trainings-Specialist (gekürzt)
  since: number // Start-Zeitstempel (ms) — die Laufzeit rechnet der Renderer live aus
}

/** 7.30b: PixelLab-Status — Key vorhanden? Guthaben (USD)? Abruf-Fehler? Für Anzeige + Ausgrauen ohne Key. */
export interface PixelLabStatus {
  hasKey: boolean
  balanceUsd?: number // nur wenn Key da + Abruf erfolgreich
  error?: string // Key da, aber Abruf scheiterte (Netz/HTTP) — UI zeigt's, kein Crash
}
/** 7.30c: Ergebnis eines Sprite-Exports (Save-Dialog). saved=false = abgebrochen oder Fehler. */
export interface PixelLabExportResult {
  saved: boolean
  dest?: string
  error?: string
}
/** PixelLab-API: Status + Key-Guthaben abfragen, erzeugtes Sprite laden oder per Dialog exportieren. */
export interface PixelLabApi {
  status: () => Promise<PixelLabStatus>
  readPng: (path: string) => Promise<string> // 7.30c: erzeugtes Sprite als data-URL für die Chat-Vorschau ('' = nicht lesbar)
  exportPng: (path: string) => Promise<PixelLabExportResult> // 7.30c: Sprite per Save-Dialog kopieren
}

/** 7.31a: Log-Schweregrad (geteilt Main/Renderer). */
export type LogLevel = 'info' | 'warn' | 'error'
/** 7.31a: Renderer schreibt ins zentrale Diagnose-Log (rotierende Datei im Hauptprozess). Fire-and-forget. */
export interface LogApi {
  write: (level: LogLevel, msg: string, meta?: Record<string, unknown>) => void
}

/** 7.29b: Hintergrund-Job-Indikator: Status abonnieren + laufenden Job stoppen (entkoppelt vom Chat). */
export interface JobsApi {
  onStatus: (cb: (status: BgJobStatus | null) => void) => () => void
  stop: () => Promise<void> // bricht den laufenden Hintergrund-Job ab (Self-Steering/Training)
}

/** Transducer: roh festgehaltener Reibungs-/Bruch-Fall (Invarianten-Kandidat). Alle Felder optional außer „mind. eins". */
export interface FrictionCapture {
  action?: string // was wolltest du tun
  state?: string // Zustand (Tab/Modus/Datei …)
  expected?: string // was erwartet
  actual?: string // was passiert
  context?: string // optionaler Auto-Kontext (cwd/Tab/Zeit)
}
export type FrictionCaptureResult = { status: 'ok'; path: string } | { status: 'error'; message: string }

/** Transducer-API: einen Reibungs-Kandidaten festhalten (DUMM — nur Serialisierung, kein LLM). */
export interface FrictionApi {
  capture: (data: FrictionCapture) => Promise<FrictionCaptureResult>
}

/** Promotions-Loop: ein roher Kandidaten-Stub (aus App-Vault `daily/` oder `friction/`), den der Mensch promoten kann. */
export interface PromoteCandidate {
  path: string // relativer Vault-Pfad des Stubs (daily/… oder friction/…)
  kind: 'daily' | 'friction'
  title: string // Vorschlag (erste Überschrift bzw. Dateiname)
  body: string // Vorschlag-Inhalt (ohne Frontmatter/Überschrift)
}
export type PromoteApplyInput = { path: string; title: string; area: string; body: string }
export type PromoteApplyResult =
  | { status: 'ok'; lessonPath: string; evicted: number }
  | { status: 'error'; message: string }

/** Promotions-API: Kandidaten listen + promoten (Einfügen-und-Verdrängen) ODER verwerfen (Stub löschen). */
export interface PromoteApi {
  candidates: () => Promise<PromoteCandidate[]>
  apply: (input: PromoteApplyInput) => Promise<PromoteApplyResult>
  discard: (path: string) => Promise<{ status: 'ok' } | { status: 'error'; message: string }>
}

/** Gesamte via `contextBridge` exponierte API: Sammlung aller Sub-APIs für den Renderer. */
export interface ExposedApi {
  agent: AgentApi
  sessions: SessionsApi
  lessons: LessonsApi
  brain: BrainApi
  recap: RecapApi
  friction: FrictionApi
  promote: PromoteApi
  jobs: JobsApi
  pixellab: PixelLabApi
  log: LogApi
  git: GitApi
  folder: FolderApi
  project: ProjectApi
  permission: PermissionApi
  tools: ToolsApi
  terminal: TerminalApi
  catalog: CatalogApi
  notes: NotesApi
  vault: VaultApi
  training: TrainingApi
  selfsteer: SelfSteerApi
}

/** IPC-Kanalnamen zentral — main und preload teilen sie, kein Vertippen. */
export const IPC = {
  agentSend: 'agent:send',
  agentCrossCheck: 'agent:cross-check',
  agentStop: 'agent:stop',
  agentEvent: 'agent:event',
  agentPickImages: 'agent:pickImages',
  sessionsList: 'sessions:list',
  sessionsLoad: 'sessions:load',
  sessionsSave: 'sessions:save',
  sessionsRemove: 'sessions:remove',
  lessonsSuggest: 'lessons:suggest',
  lessonsSave: 'lessons:save',
  frictionCapture: 'friction:capture',
  promoteCandidates: 'promote:candidates',
  promoteApply: 'promote:apply',
  promoteDiscard: 'promote:discard',
  brainLessons: 'brain:lessons',
  brainHealth: 'brain:health',
  recapGenerate: 'recap:generate',
  recapSelfsteer: 'recap:selfsteer',
  jobsStatus: 'jobs:status',
  jobsStop: 'jobs:stop',
  pixellabStatus: 'pixellab:status',
  pixellabReadPng: 'pixellab:read-png',
  pixellabExport: 'pixellab:export',
  logWrite: 'log:write',
  gitChanges: 'git:changes',
  gitFileDiff: 'git:file-diff',
  gitDiscard: 'git:discard',
  folderGet: 'folder:get',
  folderChoose: 'folder:choose',
  folderSet: 'folder:set',
  projectOnboardStatus: 'project:onboard-status',
  projectOnboard: 'project:onboard',
  permissionGet: 'permission:get',
  permissionSet: 'permission:set',
  permissionRequest: 'permission:request',
  permissionRespond: 'permission:respond',
  permissionSessionAllow: 'permission:session-allow', // Main → Renderer: aktuelle Bash-Session-Freigaben (sichtbar machen)
  toolsList: 'tools:list',
  toolsSetEnabled: 'tools:set-enabled',
  catalogAgents: 'catalog:agents',
  catalogSkills: 'catalog:skills',
  notesReadTodos: 'notes:read-todos',
  notesWriteTodos: 'notes:write-todos',
  notesReadNote: 'notes:read-note',
  notesWriteNote: 'notes:write-note',
  terminalStart: 'terminal:start',
  terminalData: 'terminal:data',
  terminalInput: 'terminal:input',
  terminalResize: 'terminal:resize',
  terminalKill: 'terminal:kill',
  vaultChoose: 'vault:choose',
  vaultGet: 'vault:get',
  vaultList: 'vault:list',
  vaultRead: 'vault:read',
  vaultWrite: 'vault:write',
  vaultGraph: 'vault:graph',
  vaultOpenExternal: 'vault:open-external',
  vaultChanged: 'vault:changed',
  trainingList: 'training:list',
  trainingChanged: 'training:changed',
  trainingProgress: 'training:progress',
  trainingOpenFolder: 'training:openFolder',
  trainingPickFiles: 'training:pickFiles',
  trainingSaveRequest: 'training:saveRequest',
  trainingGetRequest: 'training:getRequest',
  trainingStart: 'training:start',
  trainingStop: 'training:stop',
  trainingEvent: 'training:event',
  selfsteerStart: 'selfsteer:start',
  selfsteerPlan: 'selfsteer:plan',
  selfsteerStartLoop: 'selfsteer:start-loop',
  selfsteerStartAgentic: 'selfsteer:start-agentic',
  selfsteerAdvise: 'selfsteer:advise',
  selfsteerAutoGoal: 'selfsteer:auto-goal',
  selfsteerStartAuto: 'selfsteer:start-auto',
  selfsteerScheduleGet: 'selfsteer:schedule:get',
  selfsteerScheduleSet: 'selfsteer:schedule:set',
  selfsteerScheduleTick: 'selfsteer:schedule:tick',
  selfsteerGateConfigGet: 'selfsteer:gate-config:get',
  selfsteerGateConfigSet: 'selfsteer:gate-config:set',
  selfsteerProbeConfigGet: 'selfsteer:probe-config:get',
  selfsteerProbeConfigSet: 'selfsteer:probe-config:set',
  selfsteerApplyModeGet: 'selfsteer:apply-mode:get',
  selfsteerApplyModeSet: 'selfsteer:apply-mode:set',
  selfsteerGate: 'selfsteer:gate',
  selfsteerReview: 'selfsteer:review',
  selfsteerDiff: 'selfsteer:diff',
  selfsteerApply: 'selfsteer:apply',
  selfsteerDiscard: 'selfsteer:discard',
  selfsteerUndo: 'selfsteer:undo',
  selfsteerTarget: 'selfsteer:target',
  selfsteerRestart: 'selfsteer:restart',
  selfsteerHistory: 'selfsteer:history',
  selfsteerRuns: 'selfsteer:runs',
  selfsteerReviewQueue: 'selfsteer:review-queue', // Sprint E: awaiting-review-Läufe mit noch vorhandenem Branch
  selfsteerApplyRun: 'selfsteer:apply-run', // Sprint E: einen Review-Queue-Branch manuell mergen (Branch-only)
  selfsteerPreview: 'selfsteer:preview', // Vision-Slice 2: On-Demand-Screenshot, wie die App auf einem Branch aussieht
  selfsteerEvent: 'selfsteer:event'
} as const
