import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type {
  AgentEvent,
  CatalogEntry,
  ChangedFile,
  ChatSession,
  ChatSessionMeta,
  LessonCandidate,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  RunEffort,
  SessionUsage
} from '../../shared/agent'
import { addUsage, EMPTY_USAGE } from '../../shared/agent'
import { ToolBlock } from './ToolBlock'
import { DiffView } from './DiffView'
import { TerminalPanel } from './Terminal'
import { SpriteDebug } from './SpriteDebug'
import { CrossCheckStage } from './CrossCheckStage'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/common'
import { appendText, buildCrossCheckHandoff, buildCrossCheckReportMd, finalize, finishTool, formatRecapFacts, isTrivialSession, shouldStickToBottom, startTool, transcriptToText } from './transcript'
import { slashHint } from './slash'
import { CROSSCHECK_SPEAKERS } from '../../shared/crosscheck'
import type { MessageItem, TranscriptItem } from './transcript'

// Chat-Markdown: Claude antwortet in Markdown -> rendern (wie GehirnView). html:false = kein Roh-HTML
// (XSS-sicher); linkify + breaks für chat-typische URLs/Zeilenumbrüche. Links + Code-Copy laufen über
// Event-Delegation (s. handleMsgClick). ZWEI Instanzen: `md` ohne Syntax-Highlighting WÄHREND des Token-
// Stroms (kein Highlighter-Lauf pro Token auf wachsendem Code), `mdHl` mit hljs sobald die Nachricht steht.
// Beide teilen denselben Fence-Renderer (Sprach-Label + Copy-Button), nur der Code-Body unterscheidet sich.
const md = new MarkdownIt({ html: false, linkify: true, breaks: true })
const mdHl = new MarkdownIt({ html: false, linkify: true, breaks: true })
const escapeHtml = md.utils.escapeHtml

// Fence-Renderer: <div.code-block> mit Kopf (Sprach-Label + Copy) + <pre><code>. `withHighlight` schaltet
// hljs zu (nur für fertige Nachrichten). Unbekannte/keine Sprache → escaped (kein Highlight). Typen werden
// aus der RenderRule-Signatur abgeleitet (token.info/.content sauber getypt).
const makeFence = (withHighlight: boolean): NonNullable<typeof md.renderer.rules.fence> => (tokens, idx) => {
  const token = tokens[idx]
  const lang = (token.info || '').trim().split(/\s+/g)[0]
  let body: string
  if (withHighlight && lang && hljs.getLanguage(lang)) {
    try {
      body = hljs.highlight(token.content, { language: lang, ignoreIllegals: true }).value
    } catch {
      body = escapeHtml(token.content)
    }
  } else {
    body = escapeHtml(token.content)
  }
  return (
    `<div class="code-block"><div class="code-block__head">` +
    `<span class="code-block__lang">${escapeHtml(lang || 'text')}</span>` +
    `<button class="code-block__copy" type="button">Kopieren</button></div>` +
    `<pre><code class="hljs">${body}</code></pre></div>`
  )
}
md.renderer.rules.fence = makeFence(false)
mdHl.renderer.rules.fence = makeFence(true)

// Delegierter Klick im gerenderten Markdown (Modul-scope, zustandslos → stabile Referenz, bricht die
// React.memo-Grenze von MessageBubble nicht): (1) Code-Block kopieren, (2) Links extern öffnen.
function handleMsgClick(e: MouseEvent<HTMLDivElement>): void {
  const target = e.target as HTMLElement
  const copyBtn = target.closest('.code-block__copy')
  if (copyBtn) {
    const code = copyBtn.closest('.code-block')?.querySelector('code')?.textContent ?? ''
    if (code) {
      void navigator.clipboard.writeText(code)
      const prev = copyBtn.textContent
      copyBtn.textContent = 'Kopiert!'
      window.setTimeout(() => {
        copyBtn.textContent = prev
      }, 1200)
    }
    return
  }
  const a = target.closest('a')
  if (!a) return
  e.preventDefault()
  const href = a.getAttribute('href') ?? ''
  if (href.startsWith('http://') || href.startsWith('https://')) {
    void window.api.vault.openExternal(href)
  }
}

// Eine Chat-Nachricht (Nutzer/Assistant), MEMOISIERT: re-rendert nur, wenn sich ihr `item` ändert. Die
// Reducer in transcript.ts halten fertige Items referenzstabil → md.render(text) (per useMemo) läuft für
// eine fertige Antwort genau EINMAL statt bei jedem Tastendruck/Token im Eltern-ChatView (O(Historie)/Token).
// Nur die streamende Bubble parst pro Token (ihr Text ändert sich) — das ist korrekt und bounded.
const MessageBubble = memo(function MessageBubble({ item }: { item: MessageItem }): JSX.Element {
  // Streaming → `md` (kein Highlight auf halboffenem Fence); fertig → `mdHl` (Syntax-Highlighting).
  const html = useMemo(
    () =>
      item.role === 'assistant' && item.text ? (item.state === 'streaming' ? md : mdHl).render(item.text) : '',
    [item.role, item.text, item.state]
  )
  return (
    <div className={`msg msg--${item.role}${item.speaker ? ` msg--speaker-${item.speaker}` : ''}`}>
      <span className="msg__role">
        {item.role === 'user' ? 'Du' : item.speaker ? CROSSCHECK_SPEAKERS[item.speaker].label : 'Claude'}
      </span>
      {item.role === 'assistant' && item.text ? (
        <div
          className="msg__md"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: html }}
          onClick={handleMsgClick}
        />
      ) : (
        <pre className="msg__text">{item.text || (item.state === 'streaming' ? '…' : '')}</pre>
      )}
    </div>
  )
})

// 7.10: stabile lokale Session-id (Dateiname-tauglich, vom Main per Whitelist geprüft).
function newSessionId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

// 7.30a: Token-Zahl kompakt (1234 → „1,2k", 1_200_000 → „1,2M"). Für den Verbrauchs-Badge.
function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.', ',')}k`
  return String(n)
}

// 7.10: kompaktes Datum für die Session-Liste (leer/ungültig → '').
function formatDate(iso: string): string {
  const d = new Date(iso)
  return iso && !isNaN(d.getTime())
    ? d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : ''
}

// 7.12: Kurz-Badge je git-Status (M=modified, A=added/neu, D=deleted, U=untracked, R=renamed).
function statusBadge(status: ChangedFile['status']): string {
  return { modified: 'M', added: 'A', deleted: 'D', untracked: 'U', renamed: 'R' }[status]
}

// Sprint A: Tools, die den Arbeitsordner verändern können → bei deren Ende das Diff-Panel nachziehen.
const MUTATOR_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Bash'])

const MODES: PermissionMode[] = ['default', 'acceptEdits', 'plan', 'bypassPermissions']
// 3.x: Modell-Auswahl (SDK-Modell-IDs) + Denk-/Intelligenz-Stufen (effort) fürs Dashboard.
const MODELS: { id: string; label: string }[] = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
]
const EFFORTS: { id: RunEffort; label: string }[] = [
  { id: 'low', label: 'Niedrig' },
  { id: 'medium', label: 'Mittel' },
  { id: 'high', label: 'Hoch' },
  { id: 'max', label: 'Maximal' }
]
const MODE_LABELS: Record<PermissionMode, string> = {
  default: 'Fragen (default)',
  acceptEdits: 'Edits automatisch',
  plan: 'Nur planen',
  bypassPermissions: 'Bypass (ohne Nachfrage)'
}

/**
 * Der Chat-Tab (Stufe-1-Funktionsumfang aus 1.1–1.5). Bleibt beim Tab-Wechsel GEMOUNTET und wird
 * nur per `hidden` (display:none) versteckt — so überleben Verlauf, Event-Subscription und ein
 * laufender Stream den Wechsel zu anderen Sidebar-Tabs.
 */
export function ChatView({
  hidden,
  selectedAgent,
  onClearAgent
}: {
  hidden: boolean
  selectedAgent?: CatalogEntry | null
  onClearAgent?: () => void
}): JSX.Element {
  const [items, setItems] = useState<TranscriptItem[]>([])
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<string[]>([]) // Bild-Anhänge der nächsten Nachricht
  const [running, setRunning] = useState(false)
  // Fehler-Retry: schlägt ein Turn fehl, den letzten Prompt merken → „Erneut senden"-Knopf statt nur totem
  // [Fehler:]-Item. lastPromptRef ist im einmal registrierten onEvent-Closure lesbar (Ref, kein Re-Render).
  const [retryPrompt, setRetryPrompt] = useState('')
  const lastPromptRef = useRef('')
  // Zwei-Agenten-Cross-Check (opt-in): A schlägt vor, B prüft adversarial, dann Synthese.
  const [crossCheck, setCrossCheck] = useState<boolean>(() => localStorage.getItem('cgp-crosscheck') === '1')
  // Debatten-Runden (1–5): 1 = A→B→Synthese, 2 = A→B→A→B→Synthese, … 5 = sehr tiefe Recherche-Debatte.
  const [crossCheckRounds, setCrossCheckRounds] = useState<number>(() => {
    const n = parseInt(localStorage.getItem('cgp-crosscheck-rounds') ?? '2', 10)
    return n >= 1 && n <= 5 ? n : 2
  })
  // Diversität A≠B: Modell pro Sprecher (Default beide Opus → max. Denkleistung + verschiedene Personas;
  // umstellbar, um Modell-Mix wie Opus/Sonnet selbst zu testen). Fallback im Handler auf das Default-Modell.
  const [crossCheckModelA, setCrossCheckModelA] = useState<string>(
    () => localStorage.getItem('cgp-crosscheck-model-a') || 'claude-opus-4-8'
  )
  const [crossCheckModelB, setCrossCheckModelB] = useState<string>(
    () => localStorage.getItem('cgp-crosscheck-model-b') || 'claude-opus-4-8'
  )
  // Debatten-Export: steht am Verlaufs-Ende eine abgeschlossene Cross-Check-Debatte, biete „Bericht kopieren".
  // Nur im Leerlauf berechnen (im Stream ändert sich items pro Token); normale Chats brechen O(1) ab.
  const crossCheckReport = useMemo(() => (running ? '' : buildCrossCheckReportMd(items)), [running, items])
  const [reportCopied, setReportCopied] = useState(false)
  // Command-Sichtbarkeit: echte Slash-Befehle des aktuellen Ordners (SDK-init-Message, füllt sich ab dem
  // ersten Turn). Der Composer zeigt Treffer beim Tippen von „/" und warnt bei unbekannten Befehlen.
  const [slashCommands, setSlashCommands] = useState<string[]>([])
  const slash = useMemo(() => slashHint(input, slashCommands), [input, slashCommands])
  // Transducer: „Reibung festhalten" → roher Invarianten-Kandidat (dumm, kein LLM; vault/friction/).
  const [frictionOpen, setFrictionOpen] = useState(false)
  const [frictionFields, setFrictionFields] = useState({ action: '', state: '', expected: '', actual: '' })
  const [frictionMsg, setFrictionMsg] = useState('')
  const [cwd, setCwd] = useState('')
  const [busyHint, setBusyHint] = useState(false)
  const [mode, setMode] = useState<PermissionMode>('default')
  // 3.x: Modell/Thinking/Effort — persistiert (localStorage), pro Nachricht mitgesendet.
  const [model, setModel] = useState<string>(() => localStorage.getItem('cgp-model') || 'claude-opus-4-8')
  const [thinking, setThinking] = useState<boolean>(() => localStorage.getItem('cgp-thinking') !== '0')
  const [effort, setEffort] = useState<RunEffort>(
    () => (localStorage.getItem('cgp-effort') as RunEffort) || 'high'
  )
  // Queue offener Permission-Anfragen (Claude kann mehrere Tools in einem Turn anstoßen).
  const [pendingPrompts, setPendingPrompts] = useState<PermissionRequest[]>([])
  // Sichtbare Bash-Session-Freigaben: die vom Main gepushte Allowlist (echte Wahrheit, nicht die
  // Renderer-Vermutung). Zeigt „🔓 ohne Nachfrage: python" — beweist, dass „immer erlauben" griff.
  const [sessionAllow, setSessionAllow] = useState<string[]>([])
  const [bypassConfirm, setBypassConfirm] = useState(false)
  const [showTerminal, setShowTerminal] = useState(false)
  const transcriptRef = useRef<HTMLDivElement>(null)
  // Auto-Scroll-Guard: war der Nutzer (vor neuem Inhalt) am Boden? Im onScroll gesetzt (misst VOR dem
  // Anhängen), vom Autoscroll-Effekt gelesen. Default true → frische/geladene Session landet am Ende.
  const atBottomRef = useRef(true)
  const idRef = useRef(0)
  // 7.10: SDK-session_id des aktuellen Chats (für Multi-Turn-`resume`). Ref statt State → kein
  // Stale-Closure im einmal registrierten onEvent/handleSend, kein Re-Render beim Setzen.
  const sdkSessionRef = useRef<string>('')
  // Cross-Check-Übergabe: der Schluss einer Debatte liegt nur im sichtbaren Verlauf, nicht in der SDK-Session.
  // Nach einem Cross-Check hier den Kontext-Text parken → der NÄCHSTE Einzel-Agent-Aufruf stellt ihn voran
  // (einmalig), damit „Cross-Check aus → lesen → umsetzen" funktioniert.
  const crossCheckHandoffRef = useRef<string>('')
  // 7.10: Persistenz — Liste gespeicherter Sessions + aktive lokale Session-id (für Liste/Highlight)
  // und ein Drawer-Toggle. Refs spiegeln, was der einmal registrierte onEvent-/Effekt-Closure beim
  // Speichern braucht (Stale-Closure-Falle), plus der Verlauf selbst (itemsRef).
  const [sessions, setSessions] = useState<ChatSessionMeta[]>([])
  const [activeId, setActiveId] = useState<string>(newSessionId)
  const [showSessions, setShowSessions] = useState(false)
  const activeIdRef = useRef<string>(activeId)
  const createdAtRef = useRef<string>('')
  const titleRef = useRef<string>('')
  const itemsRef = useRef<TranscriptItem[]>([])
  // 7.30a: Token-/Kosten-Verbrauch der aktuellen Session (kumuliert). Ref für saveCurrent (kein Stale-Closure).
  const [usage, setUsage] = useState<SessionUsage>(EMPTY_USAGE)
  const usageRef = useRef<SessionUsage>(EMPTY_USAGE)
  // 7.12: Diff-Panel — Änderungen im Arbeitsordner sehen + pro Datei zurücknehmen (wie VSCode Source-Control).
  const [showDiff, setShowDiff] = useState(false)
  const [gitRepo, setGitRepo] = useState(true)
  const [changes, setChanges] = useState<ChangedFile[]>([])
  const [diffPath, setDiffPath] = useState('') // aktuell ausgewählte Datei
  const [diffText, setDiffText] = useState<string | null>('') // null = Diff lädt noch
  const diffReqRef = useRef(0) // laufende Nummer: nur die Antwort zur jüngsten Auswahl darf anzeigen
  const [confirmDiscard, setConfirmDiscard] = useState('') // relPath, dessen Rücknahme bestätigt werden soll
  // Sprint A: der einmal registrierte onEvent-Closure muss den aktuellen Panel-Zustand sehen
  // (Stale-Closure-Falle) → Refs spiegeln showDiff/diffPath, damit der Live-Refresh korrekt greift.
  const showDiffRef = useRef(showDiff)
  const diffPathRef = useRef(diffPath)
  // Supersede-Guard: der tool_result-Handler feuert refreshChanges fire-and-forget pro Mutator-Tool. Bei
  // async-git würden 20 Edits → 20 parallele `git status`-Kinder (Stampede). Stattdessen: höchstens EIN
  // Refresh in Flight; kommen währenddessen weitere, läuft danach genau EIN nachgelagerter (Endstand).
  const refreshInFlightRef = useRef(false)
  const refreshPendingRef = useRef(false)
  const folderGenRef = useRef(0) // zählt Ordnerwechsel: eine Liste aus dem vorigen Ordner wird verworfen
  // 7.22c: Lesson-Vorschläge aus dem aktuellen Chat (annehmen/editieren/verwerfen).
  const [showLessons, setShowLessons] = useState(false)
  const [lessonCands, setLessonCands] = useState<LessonCandidate[] | null>(null) // null = noch nicht gesucht
  const [lessonBusy, setLessonBusy] = useState(false)
  const [lessonMsg, setLessonMsg] = useState('')
  // 7.27a: Session-Recap (hybrid) — lokale Fakten (immer korrekt) + LLM-Erzählung (Sonnet, nur bei Inhalt).
  const [showRecap, setShowRecap] = useState(false)
  const [recapFacts, setRecapFacts] = useState('')
  const [recapText, setRecapText] = useState('') // LLM-Narrativ ('' = keins/leer)
  const [recapBusy, setRecapBusy] = useState(false)

  // Eindeutige id für Text-Bubbles. Außerhalb des setItems-Updaters aufrufen (der bleibt rein).
  function freshId(): string {
    idRef.current += 1
    return `m${idRef.current}`
  }

  // 7.22c: Erkenntnisse aus dem aktuellen Chat vorschlagen lassen (LLM-Extraktion über den Verlauf).
  async function suggestLessons(): Promise<void> {
    setShowLessons(true)
    if (running) {
      setLessonMsg('Läuft gerade — bitte nach der Antwort erneut.')
      return
    }
    setLessonMsg('')
    setLessonCands(null)
    setLessonBusy(true)
    const cands = await window.api.lessons.suggest(transcriptToText(items))
    setLessonBusy(false)
    setLessonCands(cands)
    if (cands.length === 0) setLessonMsg('Keine merkenswerten Erkenntnisse gefunden.')
  }
  function updateCand(i: number, patch: Partial<LessonCandidate>): void {
    setLessonCands((prev) => (prev ? prev.map((c, j) => (j === i ? { ...c, ...patch } : c)) : prev))
  }
  function discardLesson(i: number): void {
    setLessonCands((prev) => (prev ? prev.filter((_, j) => j !== i) : prev))
  }
  // 7.27a: Recap erzeugen — Hybrid. Lokale Fakten SOFORT (deterministisch); LLM-Erzählung nur bei echtem
  // Inhalt (leer/trivial → kein Aufruf, kein Halluzinieren = Probe). Läuft etwas → Hinweis statt Parallel-Call.
  async function generateRecap(): Promise<void> {
    setShowRecap(true)
    setRecapText('')
    const snapshot = items
    setRecapFacts(formatRecapFacts(snapshot))
    if (isTrivialSession(snapshot)) return // Probe: nichts passiert → nur Fakten, kein LLM
    if (running) {
      setRecapText('(Läuft gerade — Erzählung nach der Antwort erneut anfordern.)')
      return
    }
    setRecapBusy(true)
    const text = await window.api.recap.generate(transcriptToText(snapshot))
    setRecapBusy(false)
    setRecapText(text || '(Keine Erzählung erzeugt.)')
  }

  async function saveLesson(i: number): Promise<void> {
    const c = lessonCands?.[i]
    if (!c) return
    const res = await window.api.lessons.save(c)
    if (res.status === 'ok') {
      // Per Referenz entfernen (nicht per Index) — robust, falls sich die Liste während des await änderte.
      setLessonCands((prev) => (prev ? prev.filter((x) => x !== c) : prev))
      setLessonMsg(`✓ Gemerkt (${res.scope === 'global' ? 'global' : 'Projekt'}): ${res.path}`)
    } else {
      setLessonMsg('Fehler: ' + res.message)
    }
  }

  // Beim Mount aktuellen Ordner + Permission-Modus laden.
  useEffect(() => {
    void window.api.folder.get().then(setCwd)
    void window.api.permission.get().then(setMode)
  }, [])

  // 3.x: Wird das Dashboard sichtbar, den Ordner neu lesen — die Ordner-Verwaltung kann ihn
  // zwischenzeitlich gewechselt haben (cwd lebt im Hauptprozess).
  useEffect(() => {
    if (!hidden) void window.api.folder.get().then(setCwd)
  }, [hidden])

  // Permission-Anfragen des Hauptprozesses einreihen.
  useEffect(() => {
    return window.api.permission.onRequest((request) => {
      setPendingPrompts((prev) => [...prev, request])
    })
  }, [])

  // Bash-Session-Freigaben sichtbar halten: der Main pusht die aktuelle Allowlist nach jeder Freigabe.
  useEffect(() => window.api.permission.onSessionAllow(setSessionAllow), [])

  // Den EINEN Eventstrom abonnieren und in Verlaufs-Items übersetzen (Logik in transcript.ts).
  useEffect(() => {
    const off = window.api.agent.onEvent((event: AgentEvent) => {
      if (event.kind === 'text') {
        const newId = freshId()
        setItems((prev) => appendText(prev, event.text, newId, event.speaker))
      } else if (event.kind === 'tool_use') {
        setItems((prev) => startTool(prev, event.tool))
      } else if (event.kind === 'tool_result') {
        setItems((prev) => finishTool(prev, event.toolUseId, event.content, event.isError))
        // Sprint A: Diff-Panel live nachziehen, sobald ein datei-änderndes Tool fertig ist — aber
        // nur wenn das Panel offen ist (sonst kein git-Aufruf). Tool-Name aus dem gespiegelten Verlauf.
        if (showDiffRef.current) {
          const t = itemsRef.current.find((it) => it.type === 'tool' && it.id === event.toolUseId)
          if (t && t.type === 'tool' && MUTATOR_TOOLS.has(t.name)) void refreshChanges()
        }
      } else if (event.kind === 'session') {
        // 7.10: SDK-session_id merken → die nächste Nachricht setzt den Chat fort (Multi-Turn).
        sdkSessionRef.current = event.sessionId
      } else if (event.kind === 'commands') {
        // Command-Sichtbarkeit: echte Slash-Befehle des aktuellen Ordners (aus der SDK-init-Message).
        setSlashCommands(event.commands)
      } else if (event.kind === 'usage') {
        // 7.30a: Turn-Verbrauch aufaddieren. Ref direkt (sofort frisch für saveCurrent) + State (Anzeige).
        usageRef.current = addUsage(usageRef.current, event.usage)
        setUsage(usageRef.current)
      } else if (event.kind === 'done') {
        setRunning(false)
        setItems((prev) => finalize(prev, 'done'))
        setPendingPrompts([])
        // Sprint A: am Laufende den Endstand sicher zeigen (fängt auch Edits ab, die das
        // Panel beim tool_result noch nicht kannte) — nur wenn offen.
        if (showDiffRef.current) void refreshChanges()
      } else if (event.kind === 'error') {
        setRunning(false)
        setItems((prev) => finalize(prev, 'error', `[Fehler: ${event.message}]`, freshId()))
        setPendingPrompts([])
        if (lastPromptRef.current) setRetryPrompt(lastPromptRef.current) // „Erneut senden" anbieten
      } else if (event.kind === 'aborted') {
        setRunning(false)
        setItems((prev) => finalize(prev, 'aborted', '[abgebrochen]', freshId()))
        // Offene Prompts gehören zur beendeten Anfrage -> verwerfen, kein hängendes Banner.
        setPendingPrompts([])
      }
    })
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps -- genau EIN Abo; refreshChanges liest nur Refs
  }, [])

  // Auto-Scroll-Guard: bei echtem Nutzer-Scroll merken, ob (nahezu) am Boden — der Wert wird VOR dem
  // nächsten Inhalts-Append gemessen, deshalb hier (onScroll) statt im Effekt danach. `dataset` macht es
  // headless prüfbar (ui-verify), ohne ein Re-Render auszulösen.
  function onTranscriptScroll(): void {
    const el = transcriptRef.current
    if (!el) return
    const atBottom = shouldStickToBottom({ scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight })
    atBottomRef.current = atBottom
    el.dataset.verifyAtbottom = String(atBottom)
  }

  // Autoscroll ans Ende — NUR wenn der Nutzer vor dem neuen Inhalt am Boden war (sonst bliebe man beim
  // Hochscrollen/Lesen nicht stehen, sondern würde pro Token zurückgerissen). Auto-Scroll-Guard, Lauf-2-#1.
  // rAF-koalesziert (Lauf-2-#2): der scrollTop-Write erzwingt einen Layout-Flush — bei Token-Rate über
  // der Framerate liefen sonst N Flushes/Frame (Layout-Thrashing). Ein bereits angefordertes Frame deckt
  // alle Token bis dahin ab; scrollHeight + Guard werden IM Callback frisch gelesen (Refs, kein Stale-
  // Closure — [[lessons/raf-loop-stale-closure-react]]).
  const scrollRafRef = useRef(0)
  useEffect(() => {
    if (!atBottomRef.current || scrollRafRef.current !== 0) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0
      const el = transcriptRef.current
      if (el && atBottomRef.current) el.scrollTop = el.scrollHeight
    })
  }, [items])
  // Unmount: ausstehendes Frame aufräumen UND das Ref zurücksetzen (cancel mit 0 ist ein No-Op).
  // Ohne Reset klemmt der StrictMode-Doppel-Mount (setup→cleanup→setup) das Ref auf einer gecancelten
  // Frame-id → der Guard oben blockiert dauerhaft jedes neue Frame = Auto-Scroll im Dev tot
  // (Reviewer-Blocker; [[lessons/pty-lifecycle-strictmode-race]]).
  useEffect(
    () => () => {
      cancelAnimationFrame(scrollRafRef.current)
      scrollRafRef.current = 0
    },
    []
  )

  // 7.31b: Escape schließt offene Overlay-Panels (Sessions/Diff/Lessons/Recap) — Tastatur-Bedienbarkeit.
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key !== 'Escape') return
      setShowSessions(false)
      setShowDiff(false)
      setShowLessons(false)
      setShowRecap(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 7.10: Verlauf in einer Ref spiegeln — das Speichern (einmaliger Effekt) liest sie statt einer
  // veralteten Closure. Vor dem Speicher-Effekt deklariert ⇒ beim Turn-Ende ist die Ref schon aktuell.
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  // Sprint A: Panel-Zustand in Refs spiegeln (für den Live-Refresh aus dem onEvent-Closure).
  useEffect(() => {
    showDiffRef.current = showDiff
  }, [showDiff])
  useEffect(() => {
    diffPathRef.current = diffPath
  }, [diffPath])

  // Ordner gewechselt → Liste und Diff gehören zum alten Ordner: leeren und bei offenem Panel neu laden.
  useEffect(() => {
    folderGenRef.current++
    clearDiff()
    setChanges([])
    setConfirmDiscard('') // sonst nähme eine offene Rückfrage die Datei im NEUEN Ordner zurück
    if (showDiffRef.current) void refreshChanges()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- soll nur auf den Ordnerwechsel reagieren
  }, [cwd])

  // 7.10: gespeicherte Sessions beim Mount in die Liste laden.
  useEffect(() => {
    void refreshSessions()
  }, [])

  // 7.10: Am Turn-Ende (running -> false) die aktuelle Session persistieren (best-effort).
  // saveCurrent liest ausschließlich Refs (kein Stale-Closure) — bewusst NUR bei `running`-Wechsel,
  // deshalb nicht in den Deps (sonst Speichern bei jedem Render).
  useEffect(() => {
    if (!running && itemsRef.current.length > 0) void saveCurrent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])

  // ── 7.10: Session-Persistenz ───────────────────────────────────────────────
  async function refreshSessions(): Promise<void> {
    setSessions(await window.api.sessions.list())
  }

  // Aktuelle Session (Verlauf + sdk-id) speichern. Leerer Verlauf → nichts.
  async function saveCurrent(): Promise<void> {
    const items = itemsRef.current
    if (!items.length) return
    if (!createdAtRef.current) createdAtRef.current = new Date().toISOString()
    const session: ChatSession = {
      id: activeIdRef.current,
      title: titleRef.current || 'Chat',
      createdAt: createdAtRef.current,
      updatedAt: new Date().toISOString(),
      sdkSessionId: sdkSessionRef.current || undefined,
      cwd,
      usage: usageRef.current,
      items
    }
    await window.api.sessions.save(session)
    await refreshSessions()
  }

  // Reset auf eine frische, leere Session (neue id, kein resume). `save` = vorigen Stand sichern.
  function resetToNew(save: boolean): void {
    if (save) void saveCurrent()
    const id = newSessionId()
    setActiveId(id)
    activeIdRef.current = id
    createdAtRef.current = ''
    titleRef.current = ''
    sdkSessionRef.current = ''
    crossCheckHandoffRef.current = '' // frische Session → keine alte Cross-Check-Übergabe
    itemsRef.current = []
    setItems([])
    setRetryPrompt('') // kein alter Fehler-Retry in der neuen Session
    lastPromptRef.current = '' // kein sessionübergreifender Retry-Prompt (Härtung)
    atBottomRef.current = true // neue Session startet am Ende (Auto-Scroll-Guard)
    usageRef.current = EMPTY_USAGE
    setUsage(EMPTY_USAGE)
    setPendingPrompts([])
    setShowSessions(false)
  }

  // Gespeicherte Session öffnen: Verlauf laden + `resume` auf deren sdk-id → Fortsetzen.
  async function openSession(id: string): Promise<void> {
    if (running || id === activeIdRef.current) {
      setShowSessions(false)
      return
    }
    void saveCurrent() // den bisherigen Chat sichern, bevor wir wechseln
    const s = await window.api.sessions.load(id)
    if (!s) return
    const loaded = s.items as TranscriptItem[]
    setActiveId(s.id)
    activeIdRef.current = s.id
    createdAtRef.current = s.createdAt
    titleRef.current = s.title
    sdkSessionRef.current = s.sdkSessionId || ''
    // Endet die geladene Session mit einer Cross-Check-Debatte, sie dem nächsten Einzel-Agenten übergeben
    // (gleiches „lesen → umsetzen" auch nach Wiederöffnen); sonst leer.
    crossCheckHandoffRef.current = buildCrossCheckHandoff(loaded)
    itemsRef.current = loaded
    setItems(loaded)
    setRetryPrompt('') // Fehler-Retry gilt nur für die zuletzt gesendete Nachricht, nicht über Sessions
    lastPromptRef.current = '' // kein sessionübergreifender Retry-Prompt (Härtung)
    atBottomRef.current = true // frisch geladene Session ans Ende scrollen (Auto-Scroll-Guard)
    const u = s.usage ?? EMPTY_USAGE // 7.30a: gespeicherten Verbrauch wieder anzeigen
    usageRef.current = u
    setUsage(u)
    setPendingPrompts([])
    setShowSessions(false)
  }

  async function removeSession(id: string): Promise<void> {
    await window.api.sessions.remove(id)
    // War es der aktive Chat → frisch starten, OHNE den gelöschten Stand zurückzuschreiben.
    if (id === activeIdRef.current) resetToNew(false)
    await refreshSessions()
  }

  // ── 7.12: Diff-Panel (Chat-Edits sehen/zurücknehmen) ───────────────────────
  async function refreshChanges(): Promise<void> {
    // Coalescing: läuft schon einer? → nur „dirty" merken, danach genau einmal nachziehen (kein Stampede).
    if (refreshInFlightRef.current) {
      refreshPendingRef.current = true
      return
    }
    refreshInFlightRef.current = true
    const gen = folderGenRef.current
    try {
      const res = await window.api.git.changes()
      if (gen !== folderGenRef.current) return // Ordner inzwischen gewechselt; `finally` zieht bei Bedarf nach
      setGitRepo(res.isRepo)
      setChanges(res.files)
      // Ausgewählte Datei nicht mehr geändert? → Diff leeren. (Ref statt State: diese Funktion wird
      // auch aus dem einmal registrierten onEvent-Closure aufgerufen — dort ist `diffPath` veraltet.)
      if (diffPathRef.current && !res.files.some((f) => f.path === diffPathRef.current)) {
        clearDiff()
      }
    } finally {
      refreshInFlightRef.current = false
      if (refreshPendingRef.current) {
        refreshPendingRef.current = false
        void refreshChanges() // ein nachgelagerter Lauf fängt den Endstand der Salve ab
      }
    }
  }

  function toggleDiff(): void {
    const next = !showDiff
    setShowDiff(next)
    if (next) void refreshChanges()
  }

  async function selectDiffFile(p: string): Promise<void> {
    const req = ++diffReqRef.current
    setDiffPath(p)
    setDiffText(null)
    const text = await window.api.git.fileDiff(p)
    if (req === diffReqRef.current) setDiffText(text) // überholte Antwort (A nach B) verwerfen
  }

  /** Auswahl leeren und eine noch laufende Diff-Anfrage entwerten. */
  function clearDiff(): void {
    diffReqRef.current++
    setDiffPath('')
    setDiffText('')
  }

  async function doDiscard(p: string): Promise<void> {
    setConfirmDiscard('')
    const res = await window.api.git.discard(p)
    if (!res.ok) return // Fehler: nichts kaputt, Liste bleibt
    if (diffPath === p) clearDiff()
    await refreshChanges()
  }

  function handlePickImages(): void {
    try {
      const p = window.api.agent.pickImages?.()
      if (p) void p.then((files) => { if (files.length) setAttachments((prev) => [...prev, ...files]) }).catch(() => {})
    } catch {/* ignorieren */}
  }

  async function handleSend(overridePrompt?: string): Promise<void> {
    const prompt = (overridePrompt ?? input).trim()
    if (!prompt || running) return
    lastPromptRef.current = prompt // für „Erneut senden" bei Fehler
    setRetryPrompt('') // ein neuer/Retry-Sendevorgang löst den alten Fehler ab
    // 7.10: erste Nachricht prägt Titel + Erstellzeit der Session (für Liste/Persistenz).
    if (!titleRef.current) titleRef.current = prompt.slice(0, 60)
    if (!createdAtRef.current) createdAtRef.current = new Date().toISOString()
    const fromInput = overridePrompt === undefined
    const atts = fromInput ? attachments : [] // Retry sendet nur den Text neu, ohne (evtl. fremde) Anhänge
    if (fromInput) {
      setInput('')
      setAttachments([])
    }
    setRunning(true)
    const userId = freshId()
    const assistantId = freshId()
    const userText = atts.length
      ? `${prompt}\n📎 ${atts.map((a) => a.split(/[\\/]/).pop() ?? a).join(', ')}`
      : prompt
    atBottomRef.current = true // eine eigene Absende-Aktion springt immer ans Ende (Auto-Scroll-Guard)
    setItems((prev) => [
      ...prev,
      { type: 'message', id: userId, role: 'user', text: userText },
      // Cross-Check: KEINE leere Platzhalter-Bubble (die erste Runde 'a' startet ihre eigene; sonst bliebe ein
      // leerer, sprecher-loser Rest, wenn die erste getaggte Bubble den Platzhalter beim Wechsel schließt).
      ...(crossCheck
        ? []
        : [
            {
              type: 'message' as const,
              id: assistantId,
              role: 'assistant' as const,
              text: '',
              state: 'streaming' as const
            }
          ])
    ])
    try {
      if (crossCheck) {
        // Zwei-Agenten-Cross-Check: A (Vorschlag) → B (Gegenprüfung) → Synthese (read-only, ~3 Aufrufe).
        await window.api.agent.crossCheck(prompt, {
          model, // Default für Synthese + Konvergenz-Schiedsrichter (neutral)
          effort,
          rounds: crossCheckRounds,
          modelA: crossCheckModelA,
          modelB: crossCheckModelB
        })
        // Übergabe parken: die gerade gelaufene Debatte (sichtbar in items) bekommt der NÄCHSTE Einzel-Agent
        // als Kontext (sichtbarer Verlauf ≠ Modell-Gedächtnis; der Cross-Check persistiert in keine SDK-Session).
        crossCheckHandoffRef.current = buildCrossCheckHandoff(itemsRef.current)
      } else {
        // selectedAgent (Dashboard-Auswahl): Hauptprozess hängt dessen System-Prompt + Modell an.
        // model/thinking/effort: Dashboard-Regler (ein gewählter Agent nutzt sein eigenes Modell).
        // Cross-Check-Übergabe (einmalig): Debatten-Schluss als Kontext voranstellen, dann verbrauchen.
        const handoff = crossCheckHandoffRef.current
        crossCheckHandoffRef.current = ''
        await window.api.agent.send(handoff ? `${handoff}\n\n---\n\n${prompt}` : prompt, {
          agentName: selectedAgent?.name,
          model,
          thinking,
          effort,
          attachments: atts,
          // 7.10: ab der 2. Nachricht die laufende SDK-Session fortsetzen (Multi-Turn-Kontext).
          resumeSessionId: sdkSessionRef.current || undefined
        })
      }
    } finally {
      setRunning(false)
    }
  }

  async function handleStop(): Promise<void> {
    await window.api.agent.stop()
  }

  async function handleChooseFolder(): Promise<void> {
    const result = await window.api.folder.choose()
    if (result.status === 'changed') {
      setCwd(result.cwd)
    } else if (result.status === 'busy') {
      setBusyHint(true)
      setTimeout(() => setBusyHint(false), 3000)
    }
  }

  // bypass darf nur nach ausdrücklicher Warnung scharf werden; alle anderen Modi direkt.
  function handleModeChange(next: PermissionMode): void {
    if (next === mode) return
    if (next === 'bypassPermissions') {
      setBypassConfirm(true)
      return
    }
    setMode(next)
    void window.api.permission.set(next)
  }

  function confirmBypass(): void {
    setMode('bypassPermissions')
    void window.api.permission.set('bypassPermissions')
    setBypassConfirm(false)
  }

  function respondPermission(id: string, decision: PermissionDecision): void {
    window.api.permission.respond(id, decision)
    setPendingPrompts((prev) => prev.filter((request) => request.id !== id))
  }

  const currentPrompt = pendingPrompts[0]

  return (
    <div
      className="chatview"
      style={{ display: hidden ? 'none' : 'flex' }}
      data-verify="chat"
      data-verify-streaming={running}
      data-verify-sessions={showSessions}
      data-verify-changes={showDiff}
    >
      <header className="chatview__topbar">
        <div className="app__folder">
          <span className="app__folder-path" title={cwd}>
            {cwd || '…'}
          </span>
          {busyHint && (
            <span className="app__folder-busy">Ordnerwechsel während laufender Antwort nicht möglich</span>
          )}
          <button
            className="app__folder-btn"
            onClick={() => void handleChooseFolder()}
            disabled={running}
            title="Arbeitsordner wählen"
          >
            Ordner wählen
          </button>
        </div>
        <label className="app__mode">
          <span className="app__mode-label">Rechte:</span>
          <select
            className="app__mode-select"
            value={mode}
            disabled={running}
            onChange={(e) => handleModeChange(e.target.value as PermissionMode)}
            title="Permission-Modus (gilt ab der nächsten Anfrage)"
          >
            {MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_LABELS[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="app__mode">
          <span className="app__mode-label">Modell:</span>
          <select
            className="app__mode-select"
            value={model}
            onChange={(e) => {
              setModel(e.target.value)
              localStorage.setItem('cgp-model', e.target.value)
            }}
            title={
              selectedAgent
                ? `Gewählter Agent „${selectedAgent.name}" nutzt sein eigenes Modell`
                : 'Modell (gilt ab der nächsten Anfrage)'
            }
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="app__mode">
          <span className="app__mode-label">Intelligenz:</span>
          <select
            className="app__mode-select"
            value={effort}
            onChange={(e) => {
              const v = e.target.value as RunEffort
              setEffort(v)
              localStorage.setItem('cgp-effort', v)
            }}
            title="Denk-/Intelligenz-Stufe (effort)"
          >
            {EFFORTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="app__think" title="Erweitertes Denken (adaptiv) an/aus">
          <input
            type="checkbox"
            checked={thinking}
            onChange={(e) => {
              setThinking(e.target.checked)
              localStorage.setItem('cgp-thinking', e.target.checked ? '1' : '0')
            }}
          />
          <span className="app__mode-label">Thinking</span>
        </label>
        <button
          className="app__term-btn"
          data-verify="chat-sessions-toggle"
          onClick={() => {
            setShowSessions((value) => !value)
            void refreshSessions()
          }}
          aria-pressed={showSessions}
          title="Gespeicherte Chats (Verlauf) ein-/ausblenden"
        >
          {showSessions ? '🗂 Verlauf ▾' : '🗂 Verlauf ▸'}
        </button>
        <button
          className="app__term-btn"
          data-verify="chat-changes-toggle"
          onClick={toggleDiff}
          aria-pressed={showDiff}
          title="Änderungen im Arbeitsordner (Diff) ansehen / zurücknehmen"
        >
          {showDiff ? '± Änderungen ▾' : '± Änderungen ▸'}
        </button>
        <button
          className="app__term-btn"
          onClick={() => {
            if (!showLessons) void suggestLessons()
            else setShowLessons(false)
          }}
          aria-pressed={showLessons}
          title="Erkenntnisse aus diesem Chat vorschlagen + ins Gehirn merken (7.22c)"
        >
          {showLessons ? '💡 Lessons ▾' : '💡 Lessons ▸'}
        </button>
        <button
          className="app__term-btn"
          onClick={() => {
            if (!showRecap) void generateRecap()
            else setShowRecap(false)
          }}
          aria-pressed={showRecap}
          title="Kurzer Recap dieser Session — lokale Fakten + Sonnet-Erzählung (7.27a)"
        >
          {showRecap ? '📝 Recap ▾' : '📝 Recap ▸'}
        </button>
        <button
          className="app__term-btn"
          onClick={() => setShowTerminal((value) => !value)}
          aria-pressed={showTerminal}
          title="Eingebettetes Terminal ein-/ausblenden"
        >
          {showTerminal ? 'Terminal ▾' : 'Terminal ▸'}
        </button>
        {/* 7.30a: Token-/Kosten-Verbrauch dieser Session (aus den SDK-`result`-Messages). Nur wenn schon was lief. */}
        {(usage.inputTokens > 0 || usage.outputTokens > 0) && (
          <span
            className="app__usage"
            title={`Diese Session — Eingabe: ${usage.inputTokens.toLocaleString('de-DE')} · Ausgabe: ${usage.outputTokens.toLocaleString('de-DE')} Tokens · ≈ $${usage.costUsd.toFixed(2)} (Max-Abo: Verbrauchs-Indikator, keine echte Rechnung)`}
          >
            ▦ {formatTokens(usage.inputTokens + usage.outputTokens)} Tok · ≈ ${usage.costUsd.toFixed(2)}
          </span>
        )}
      </header>

      <div className="stage">
        {/* Dezente Pixel-Hintergrundszene (2.4): unten verankert, hinter dem Verlauf, scrollt nicht mit.
            Deckkraft pro Theme über --scenery-op (tokens.css); rein dekorativ. */}
        <div className="scenery" aria-hidden="true" />

        {/* 7.10: Verlauf-Drawer — gespeicherte Chats, „neuer Chat", Fortsetzen/Löschen. */}
        {showSessions && (
          <aside className="sessions">
            <div className="sessions__head">
              <span className="sessions__title">Chats</span>
              <button className="sessions__new" onClick={() => resetToNew(true)} disabled={running} title="Neuen Chat starten">
                ＋ Neuer Chat
              </button>
            </div>
            <div className="sessions__list">
              {sessions.length === 0 && <p className="sessions__empty">Noch keine gespeicherten Chats.</p>}
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className={`sessions__item${s.id === activeId ? ' sessions__item--active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => void openSession(s.id)}
                  onKeyDown={(e) => {
                    if (e.currentTarget !== e.target) return // gebubbeltes keydown aus dem Löschen-Button ignorieren
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      void openSession(s.id)
                    }
                  }}
                  title={s.title}
                >
                  <div className="sessions__item-main">
                    <span className="sessions__item-title">{s.title || 'Chat'}</span>
                    <span className="sessions__item-date">{formatDate(s.updatedAt)}</span>
                  </div>
                  <button
                    className="sessions__item-del"
                    onClick={(e) => {
                      e.stopPropagation()
                      void removeSession(s.id)
                    }}
                    title="Chat löschen"
                    aria-label="Chat löschen"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}
        {/* 7.12: Diff-Panel — Änderungen im Arbeitsordner sehen + pro Datei zurücknehmen. */}
        {showDiff && (
          <div className="diffpanel">
            <div className="diffpanel__head">
              <span className="diffpanel__title" title={cwd}>± Änderungen — {cwd || '…'}</span>
              <button className="diffpanel__btn" onClick={() => void refreshChanges()} title="Aktualisieren" aria-label="Aktualisieren">
                ⟳
              </button>
              <button className="diffpanel__btn" onClick={() => setShowDiff(false)} title="Schließen" aria-label="Schließen">
                ✕
              </button>
            </div>
            {!gitRepo ? (
              <p className="diffpanel__empty">
                Kein Git-Repo im Arbeitsordner — Diff/Rücknahme gibt es nur in einem Git-Projekt. Wähle oben
                einen Ordner mit Git.
              </p>
            ) : changes.length === 0 ? (
              <p className="diffpanel__empty">Keine Änderungen im Arbeitsordner.</p>
            ) : (
              <div className="diffpanel__body">
                <div className="diffpanel__files">
                  {changes.map((f) => (
                    <div
                      key={f.path}
                      className={`diffpanel__file${f.path === diffPath ? ' diffpanel__file--active' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => void selectDiffFile(f.path)}
                      onKeyDown={(e) => {
                        if (e.currentTarget !== e.target) return // gebubbeltes keydown aus dem Discard-Button ignorieren
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          void selectDiffFile(f.path)
                        }
                      }}
                      title={f.path}
                    >
                      <span className={`diffpanel__badge diffpanel__badge--${f.status}`}>
                        {statusBadge(f.status)}
                      </span>
                      <span className="diffpanel__path">{f.path}</span>
                      <button
                        className="diffpanel__discard"
                        title="Diese Datei zurücknehmen (auf letzten Commit)"
                        aria-label="Diese Datei zurücknehmen (auf letzten Commit)"
                        onClick={(e) => {
                          e.stopPropagation()
                          setConfirmDiscard(f.path)
                        }}
                      >
                        ↩
                      </button>
                    </div>
                  ))}
                </div>
                <div className="diffpanel__diff">
                  {diffPath && diffText === null ? (
                    <p className="diffpanel__empty">Lade Diff…</p>
                  ) : diffPath ? (
                    <DiffView diff={diffText ?? ''} />
                  ) : (
                    <p className="diffpanel__empty">Eine Datei wählen, um den Diff zu sehen.</p>
                  )}
                </div>
              </div>
            )}
            {confirmDiscard && (
              <div className="diffpanel__confirm">
                <span className="diffpanel__confirm-text">
                  <code>{confirmDiscard}</code> auf den letzten Commit zurücksetzen? Die Änderungen werden
                  verworfen.
                </span>
                <button className="warn__btn warn__btn--danger" onClick={() => void doDiscard(confirmDiscard)}>
                  Zurücknehmen
                </button>
                <button className="warn__btn" onClick={() => setConfirmDiscard('')}>
                  Abbrechen
                </button>
              </div>
            )}
          </div>
        )}
        {/* 7.22c: Lessons-Panel — Erkenntnisse aus dem Chat vorschlagen, editieren, ins Gehirn übernehmen. */}
        {showLessons && (
          <div className="diffpanel">
            <div className="diffpanel__head">
              <span className="diffpanel__title">💡 Erkenntnisse merken</span>
              <button className="diffpanel__btn" onClick={() => void suggestLessons()} title="Erneut vorschlagen" aria-label="Erneut vorschlagen" disabled={lessonBusy}>
                ⟳
              </button>
              <button className="diffpanel__btn" onClick={() => setShowLessons(false)} title="Schließen" aria-label="Schließen">
                ✕
              </button>
            </div>
            {lessonBusy && <p className="diffpanel__empty">Suche Erkenntnisse im Verlauf…</p>}
            {lessonMsg && <p className="lessons__msg">{lessonMsg}</p>}
            {!lessonBusy && lessonCands && lessonCands.length > 0 && (
              <div className="lessons__list">
                {lessonCands.map((c, i) => (
                  <div key={i} className="lessons__card">
                    <input
                      className="lessons__title"
                      value={c.title}
                      onChange={(e) => updateCand(i, { title: e.target.value })}
                      placeholder="Titel"
                    />
                    <textarea
                      className="lessons__body"
                      value={c.body}
                      onChange={(e) => updateCand(i, { body: e.target.value })}
                      rows={4}
                      placeholder="Erkenntnis (Markdown)"
                    />
                    <div className="lessons__row">
                      <select
                        className="app__mode-select"
                        value={c.scope}
                        onChange={(e) => updateCand(i, { scope: e.target.value as LessonCandidate['scope'] })}
                        title="Projekt-Gehirn (vault/) oder globales Gehirn (app-brain)"
                      >
                        <option value="project">Projekt</option>
                        <option value="global">Global</option>
                      </select>
                      <input
                        className="lessons__area"
                        value={c.area}
                        onChange={(e) => updateCand(i, { area: e.target.value })}
                        title="area"
                      />
                      <button className="selfsteer__btn selfsteer__btn--primary" onClick={() => void saveLesson(i)}>
                        Übernehmen
                      </button>
                      <button className="selfsteer__btn" onClick={() => discardLesson(i)}>
                        Verwerfen
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showRecap && (
          <div className="diffpanel">
            <div className="diffpanel__head">
              <span className="diffpanel__title">📝 Session-Recap</span>
              <button className="diffpanel__btn" onClick={() => void generateRecap()} title="Neu zusammenfassen" aria-label="Neu zusammenfassen" disabled={recapBusy}>
                ⟳
              </button>
              <button className="diffpanel__btn" onClick={() => setShowRecap(false)} title="Schließen" aria-label="Schließen">
                ✕
              </button>
            </div>
            <p className="recap__facts">{recapFacts}</p>
            {recapBusy && <p className="diffpanel__empty">Sonnet fasst die Session zusammen…</p>}
            {!recapBusy && recapText && <p className="recap__text">{recapText}</p>}
          </div>
        )}

        <div className="transcript" ref={transcriptRef} data-verify="transcript" onScroll={onTranscriptScroll}>
          {items.length === 0 && <p className="chat__empty">Stelle Claude eine Frage…</p>}
          {items.map((item) =>
            item.type === 'tool' ? (
              <ToolBlock key={item.id} item={item} />
            ) : (
              <MessageBubble key={item.id} item={item} />
            )
          )}
        </div>
      </div>

      {bypassConfirm && (
        <div className="warn">
          <div className="warn__text">
            <strong>⚠️ Bypass aktivieren?</strong> In diesem Modus führt Claude alle Tools — auch Schreiben und
            Löschen — <strong>ohne jede Nachfrage</strong> aus, im gewählten Ordner (der bis <code>C:\</code> reichen
            kann). Nur nutzen, wenn du sicher bist.
          </div>
          <div className="warn__actions">
            <button className="warn__btn warn__btn--danger" onClick={confirmBypass}>
              Bypass aktivieren
            </button>
            <button className="warn__btn" onClick={() => setBypassConfirm(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {currentPrompt && (
        <div className="perm">
          <div className="perm__text">
            Claude möchte <strong>{currentPrompt.toolName}</strong>
            {promptTarget(currentPrompt) && (
              <>
                {' '}
                auf <code>{promptTarget(currentPrompt)}</code>
              </>
            )}{' '}
            ausführen.
            {pendingPrompts.length > 1 && (
              <span className="perm__queue"> (+{pendingPrompts.length - 1} weitere)</span>
            )}
          </div>
          <div className="perm__actions">
            <button
              className="perm__btn perm__btn--allow"
              onClick={() => respondPermission(currentPrompt.id, 'allow')}
            >
              Erlauben
            </button>
            {currentPrompt.sessionKey && (
              <button
                className="perm__btn perm__btn--session"
                title={`Alle einfachen „${currentPrompt.sessionKey}"-Befehle bis zum App-Neustart ohne Nachfrage erlauben. Befehle mit Verkettung/Umleitung (&&, |, >, …) fragen weiterhin.`}
                onClick={() => respondPermission(currentPrompt.id, 'allowSession')}
              >
                {`✓ „${currentPrompt.sessionKey}“ immer erlauben`}
              </button>
            )}
            <button
              className="perm__btn perm__btn--deny"
              onClick={() => respondPermission(currentPrompt.id, 'deny')}
            >
              Ablehnen
            </button>
          </div>
        </div>
      )}

      {showTerminal && <TerminalPanel />}

      {/* Cross-Check-Modus: zwei Sprecher-Figuren statt der einen (Stufe 2). */}
      {crossCheck ? <CrossCheckStage /> : <SpriteDebug />}

      {selectedAgent && (
        <div className="agent-badge">
          <span className="agent-badge__icon">🤖</span>
          <span className="agent-badge__text">
            Aktiver Agent: <strong>{selectedAgent.name}</strong> — Nachrichten laufen über diesen Agenten
          </span>
          <button
            className="agent-badge__clear"
            onClick={() => onClearAgent?.()}
            title="Zurück zum normalen Claude"
          >
            ✕ Normal
          </button>
        </div>
      )}

      {/* Bild-Anhänge der nächsten Nachricht */}
      {attachments.length > 0 && (
        <div className="composer__attachments">
          {attachments.map((a, i) => (
            <span key={i} className="composer__chip" title={a}>
              🖼 {a.split(/[\\/]/).pop() ?? a}
              <button
                className="composer__chip-x"
                onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                aria-label="Anhang entfernen"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {retryPrompt && !running && (
        <div className="chat__retry" data-verify="chat-retry">
          <span className="chat__retry-text">Anfrage fehlgeschlagen.</span>
          <button className="chat__retry-btn" onClick={() => void handleSend(retryPrompt)}>
            ⟳ Erneut senden
          </button>
          <button className="chat__retry-x" onClick={() => setRetryPrompt('')} aria-label="Verwerfen" title="Verwerfen">
            ✕
          </button>
        </div>
      )}
      {sessionAllow.length > 0 && (
        <div className="chat__sessionallow" data-verify="chat-session-allow">
          🔓 Ohne Nachfrage bis Neustart: {sessionAllow.map((p) => `„${p}"`).join(', ')}
          <span className="chat__sessionallow-hint"> (nur einfache Befehle — Verkettung/Umleitung fragt weiter)</span>
        </div>
      )}
      {(slash.matches.length > 0 || slash.unknown) && (
        <div className={`chat__slash${slash.unknown ? ' chat__slash--warn' : ''}`} data-verify="chat-slash-hint">
          {slash.unknown ? (
            <span>
              {'⚠ Dieser Befehl ist im aktuellen Ordner '}
              <strong>nicht verfügbar</strong>
              {' — er würde ohne Wirkung verpuffen. Projekt-Befehle kommen über „Ordner wählen“.'}
            </span>
          ) : (
            <span>
              Befehle hier: {slash.matches.map((c) => `/${c}`).join(' · ')}
              {slash.extra > 0 && ` · +${slash.extra} weitere (weitertippen filtert)`}
            </span>
          )}
        </div>
      )}
      {crossCheckReport !== '' && !running && (
        <div className="chat__ccexport" data-verify="chat-crosscheck-export">
          <button
            className="chat__ccexport-btn"
            title="Die komplette Debatte (Thema, alle Beiträge, Synthese) als Markdown in die Zwischenablage kopieren."
            onClick={() => {
              void navigator.clipboard.writeText(crossCheckReport)
              setReportCopied(true)
              window.setTimeout(() => setReportCopied(false), 1500)
            }}
          >
            {reportCopied ? '✓ Kopiert!' : '📋 Debatte als Bericht kopieren'}
          </button>
        </div>
      )}
      <div className="composer">
        <button
          className="composer__btn composer__btn--attach"
          onClick={handlePickImages}
          disabled={running}
          title="Bild anhängen (der Agent sieht es; pixellab-meister kann daraus Richtungen/Animation machen)"
          aria-label="Bild anhängen (der Agent sieht es; pixellab-meister kann daraus Richtungen/Animation machen)"
        >
          📎
        </button>
        <label
          className="composer__crosscheck"
          data-verify="chat-crosscheck-toggle"
          title="Zwei-Agenten-Cross-Check: Agent A und Agent B debattieren rundenweise (A↔B), dann eine Synthese. Read-only."
        >
          <input
            type="checkbox"
            checked={crossCheck}
            onChange={(e) => {
              setCrossCheck(e.target.checked)
              localStorage.setItem('cgp-crosscheck', e.target.checked ? '1' : '0')
            }}
          />
          🤝 Cross-Check
        </label>
        {crossCheck && (
          <label
            className="composer__crosscheck"
            data-verify="chat-crosscheck-rounds"
            title="Debatten-Runden: 1 = A→B→Synthese · 2 = A→B→A→B→Synthese · 3–5 = immer tiefer (mehr Aufrufe, höhere Kosten)."
          >
            Runden
            <select
              value={crossCheckRounds}
              onChange={(e) => {
                const n = Number(e.target.value)
                setCrossCheckRounds(n)
                localStorage.setItem('cgp-crosscheck-rounds', String(n))
              }}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5</option>
            </select>
          </label>
        )}
        {crossCheck && (
          <label
            className="composer__crosscheck composer__crosscheck--a"
            data-verify="chat-crosscheck-model-a"
            title="Modell für Agent A (Pragmatiker/Macher). Default Opus; umstellbar für Modell-Mix."
          >
            A
            <select
              value={crossCheckModelA}
              onChange={(e) => {
                setCrossCheckModelA(e.target.value)
                localStorage.setItem('cgp-crosscheck-model-a', e.target.value)
              }}
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {crossCheck && (
          <label
            className="composer__crosscheck composer__crosscheck--b"
            data-verify="chat-crosscheck-model-b"
            title="Modell für Agent B (Systemdenker/Skeptiker). Default Opus; umstellbar für Modell-Mix."
          >
            B
            <select
              value={crossCheckModelB}
              onChange={(e) => {
                setCrossCheckModelB(e.target.value)
                localStorage.setItem('cgp-crosscheck-model-b', e.target.value)
              }}
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="composer__crosscheck composer__friction-btn"
          data-verify="chat-friction-toggle"
          title="Reibung/Bruch jetzt festhalten → roher Invarianten-Kandidat (vault/friction/). Dumm: kein LLM."
          onClick={() => setFrictionOpen((v) => !v)}
        >
          ⚠ Reibung
        </button>
        {frictionMsg && <span className="composer__friction-msg">{frictionMsg}</span>}
        {frictionOpen && (
          <div className="composer__friction-form" data-verify="chat-friction-form">
            <input
              placeholder="Aktion: was wolltest du?"
              value={frictionFields.action}
              onChange={(e) => setFrictionFields((f) => ({ ...f, action: e.target.value }))}
            />
            <input
              placeholder="Zustand (Tab/Modus)"
              value={frictionFields.state}
              onChange={(e) => setFrictionFields((f) => ({ ...f, state: e.target.value }))}
            />
            <input
              placeholder="Erwartet"
              value={frictionFields.expected}
              onChange={(e) => setFrictionFields((f) => ({ ...f, expected: e.target.value }))}
            />
            <input
              placeholder="Passiert"
              value={frictionFields.actual}
              onChange={(e) => setFrictionFields((f) => ({ ...f, actual: e.target.value }))}
            />
            <button
              type="button"
              data-verify="chat-friction-submit"
              onClick={async () => {
                const res = await window.api.friction.capture({
                  ...frictionFields,
                  context: `cwd: ${cwd || '—'}`
                })
                if (res.status === 'ok') {
                  setFrictionFields({ action: '', state: '', expected: '', actual: '' })
                  setFrictionOpen(false)
                  setFrictionMsg('Reibung festgehalten ✓')
                  window.setTimeout(() => setFrictionMsg(''), 3000)
                } else {
                  setFrictionMsg(res.message)
                }
              }}
            >
              Festhalten
            </button>
          </div>
        )}
        <textarea
          className="composer__input"
          value={input}
          placeholder="Frage eingeben… (Enter sendet, Shift+Enter = neue Zeile)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void handleSend()
            }
          }}
        />
        {running ? (
          <button className="composer__btn composer__btn--stop" onClick={() => void handleStop()}>
            Stop
          </button>
        ) : (
          <button className="composer__btn" onClick={() => void handleSend()} disabled={!input.trim()}>
            Senden
          </button>
        )}
      </div>
    </div>
  )
}

/** Kurzfassung des Ziels für den Permission-Prompt (Write/Edit tragen `file_path`, Bash `command`). */
function promptTarget(request: PermissionRequest): string {
  const filePath = request.input['file_path']
  if (typeof filePath === 'string') return filePath
  // 7.11: Bash → den auszuführenden Befehl zeigen (gekürzt), damit man vor dem Erlauben sieht, was läuft.
  const command = request.input['command']
  if (typeof command === 'string') return command.length > 300 ? `${command.slice(0, 300)}…` : command
  return ''
}
