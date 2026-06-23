// Gehirn-Tab (Schritt 4.1/4.2): Obsidian-Vault-Viewer mit Markdown-Renderer, [[Wikilinks]] und Live-Watcher.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import MarkdownIt from 'markdown-it'
import type { VaultFile, VaultGraphData, PromoteCandidate, BrainHealth, BrainHealthReport } from '../../shared/agent'
import { preprocessWikilinks, resolveWikilink } from './vault-link'
import { VaultGraph } from './VaultGraph'

// markdown-it ohne Roh-HTML (kein html: true) — kein XSS aus .md-Dateien.
const md = new MarkdownIt({ html: false, linkify: true, breaks: false })

export function GehirnView(): JSX.Element {
  const [root, setRoot] = useState<string>('')
  const [files, setFiles] = useState<VaultFile[]>([])
  const [current, setCurrent] = useState<string>('')
  const [html, setHtml] = useState<string>('')
  const [history, setHistory] = useState<string[]>([])
  const [notice, setNotice] = useState<string>('')
  const [loading, setLoading] = useState(false)
  // 4.2: Kürzlich geänderte/neue Dateipfade — für Markierungs-Badge.
  const [changed, setChanged] = useState<Set<string>>(new Set())
  // G3: Ansicht (Seiten | Graph) + Graph-Daten.
  const [view, setView] = useState<'pages' | 'graph'>('pages')
  const [graph, setGraph] = useState<VaultGraphData | null>(null)
  // G3b: Editieren + „Merk-dir".
  const [raw, setRaw] = useState('')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [memoOpen, setMemoOpen] = useState(false)
  const [memoType, setMemoType] = useState<'lesson' | 'daily'>('lesson')
  const [memoTitle, setMemoTitle] = useState('')
  const [memoArea, setMemoArea] = useState('general')
  const [memoText, setMemoText] = useState('')
  // Promotions-Loop: rohe Kandidaten (App-Vault daily/+friction/) → editieren → in index.md+lessons/ promoten.
  const [candOpen, setCandOpen] = useState(false)
  const [candidates, setCandidates] = useState<PromoteCandidate[]>([])
  const [candEdit, setCandEdit] = useState<{ path: string; title: string; area: string; body: string } | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState<string | null>(null)
  // Gehirn-Gesundheit: passive Frühwarn-Kennzahlen (read-only, kein LLM).
  const [healthOpen, setHealthOpen] = useState(false)
  const [health, setHealth] = useState<BrainHealthReport | null>(null)

  // Scroll-Reset beim Seitenwechsel.
  const contentRef = useRef<HTMLDivElement>(null)
  // 4.2: Ref auf `current`, damit der einmalig aufgesetzte onChange-Effect
  // immer den aktuellen Wert liest (kein veralteter Closure).
  const currentRef = useRef<string>('')

  /** Öffnet eine Vault-Datei und aktualisiert Verlauf + HTML. */
  const open = useCallback(
    async (relPath: string, pushHistory = true): Promise<void> => {
      setLoading(true)
      try {
        const result = await window.api.vault.read(relPath)
        if (result.status === 'ok') {
          setHtml(md.render(preprocessWikilinks(result.content)))
          setRaw(result.content)
          setEditing(false)
          setCurrent((prev) => {
            if (pushHistory && prev && prev !== relPath) {
              setHistory((h) => [...h, prev])
            }
            return relPath
          })
          currentRef.current = relPath
          // 4.2: Markierung beim Öffnen einer geänderten Datei entfernen.
          setChanged((s) => {
            if (!s.has(relPath)) return s
            const next = new Set(s)
            next.delete(relPath)
            return next
          })
          setNotice('')
          if (contentRef.current) {
            contentRef.current.scrollTop = 0
          }
        } else {
          setNotice(`Fehler: ${result.message}`)
        }
      } finally {
        setLoading(false)
      }
    },
    []
  )

  /** Initialer Ladevorgang: Vault-Pfad + Dateiliste + erste Datei. */
  const loadVault = useCallback(
    async (vaultRoot: string): Promise<void> => {
      setRoot(vaultRoot)
      setFiles([])
      setCurrent('')
      currentRef.current = ''
      setHtml('')
      setHistory([])
      setNotice('')
      setChanged(new Set())

      const list = await window.api.vault.list()
      setFiles(list)

      if (list.length > 0) {
        // index.md bevorzugen, sonst erste Datei.
        const index = list.find((f) => f.path === 'index.md')
        await open(index ? index.path : list[0].path, false)
      }
    },
    [open]
  )

  useEffect(() => {
    void window.api.vault.get().then(async (savedRoot) => {
      if (savedRoot) {
        await loadVault(savedRoot)
      }
    })
  }, [loadVault])

  // 7.31b: Escape schließt das „Merk-dir"-Panel bzw. den Editor — Tastatur-Bedienbarkeit.
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key !== 'Escape') return
      setMemoOpen(false)
      setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 4.2: Einmaliger Watcher — reagiert auf add/change/unlink aus dem Hauptprozess.
  // Kein Re-Subscribe bei current-Wechsel: currentRef gibt immer den aktuellen Wert.
  useEffect(() => {
    const unsubscribe = window.api.vault.onChange((change) => {
      // Dateiliste immer neu laden (add/unlink ändern die Liste, change nicht — trotzdem reload
      // ist günstig und einfacher als Diff-Logik).
      void window.api.vault.list().then(setFiles)

      if (change.type === 'add' || change.type === 'change') {
        setChanged((s) => new Set(s).add(change.path))
        // Offene Datei wurde extern geändert → Inhalt aktualisieren.
        if (change.type === 'change' && change.path === currentRef.current) {
          void (async () => {
            const result = await window.api.vault.read(change.path)
            if (result.status === 'ok') {
              setHtml(md.render(preprocessWikilinks(result.content)))
            }
          })()
        }
      } else if (change.type === 'unlink') {
        setChanged((s) => {
          const next = new Set(s)
          next.delete(change.path)
          return next
        })
        // Gelöschte Datei war offen → Hinweis anzeigen, Inhalt stehen lassen.
        if (change.path === currentRef.current) {
          setNotice('Diese Datei wurde gelöscht.')
        }
      }
    })
    return unsubscribe
  }, [])

  // G3: Graph (neu) laden, wenn die Graph-Ansicht aktiv wird oder sich Dateien ändern.
  useEffect(() => {
    if (view === 'graph') void window.api.vault.graph().then(setGraph)
  }, [view, files])

  /** Vault-Auswahl-Dialog öffnen. */
  async function chooseVault(): Promise<void> {
    const result = await window.api.vault.choose()
    if (result.status === 'changed') {
      await loadVault(result.root)
    }
  }

  /** Zurück-Navigation. */
  function goBack(): void {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    void open(prev, false)
  }

  /** Link-Klick-Handler für den gerenderten Markdown-Bereich. */
  function handleLinkClick(e: React.MouseEvent<HTMLDivElement>): void {
    const a = (e.target as HTMLElement).closest('a')
    if (!a) return
    e.preventDefault()

    const href = a.getAttribute('href') ?? ''

    if (href.startsWith('wikilink:')) {
      let rawTarget: string
      try {
        rawTarget = decodeURIComponent(href.slice('wikilink:'.length))
      } catch {
        // Kaputtes Percent-Encoding (z. B. handgetippter wikilink:-Link) -> Hinweis statt Crash.
        setNotice('Ungültiger Link.')
        return
      }
      const resolved = resolveWikilink(files, current, rawTarget)
      if (resolved) {
        void open(resolved)
      } else {
        setNotice(`Ziel nicht gefunden: ${rawTarget}`)
      }
      return
    }

    if (href.startsWith('http://') || href.startsWith('https://')) {
      void window.api.vault.openExternal(href)
      return
    }

    // Alle anderen Schemas (file://, mailto:, etc.) ignorieren — kein Navigieren.
  }

  /** G3b: aktuelle Seite bearbeiten. */
  function startEdit(): void {
    setDraft(raw)
    setEditing(true)
  }
  async function saveEdit(): Promise<void> {
    const res = await window.api.vault.write(current, draft)
    if (res.status === 'ok') {
      setEditing(false)
      await open(current, false)
    } else {
      setNotice(`Speichern fehlgeschlagen: ${res.message}`)
    }
  }

  /** slug aus Titel (Umlaute → ascii, Rest → kebab). */
  function slugify(s: string): string {
    return s
      .toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
  }

  /** G3b: „Merk-dir" — neue Lesson oder Eintrag in die heutige Daily Note. */
  async function saveMemo(): Promise<void> {
    const text = memoText.trim()
    if (!text) return
    const today = new Date().toISOString().slice(0, 10)
    let relPath: string
    let content: string
    if (memoType === 'lesson') {
      const title = memoTitle.trim()
      if (!title) {
        setNotice('Bitte einen Titel für die Lesson angeben.')
        return
      }
      relPath = `lessons/${slugify(title) || 'lesson'}.md`
      content = `---\narea: ${memoArea}\ntags: []\n---\n\n# ${title}\n\n${text}\n`
    } else {
      relPath = `daily/${today}.md`
      const existing = await window.api.vault.read(relPath)
      content =
        existing.status === 'ok'
          ? existing.content.replace(/\s*$/, '') + `\n- ${text}\n`
          : `---\narea: general\ntags: [daily]\n---\n\n# Daily — ${today}\n\n## Notizen\n- ${text}\n`
    }
    const res = await window.api.vault.write(relPath, content)
    if (res.status === 'ok') {
      setMemoOpen(false)
      setMemoTitle('')
      setMemoText('')
      const list = await window.api.vault.list()
      setFiles(list)
      setView('pages')
      await open(res.path, false)
    } else {
      setNotice(`Merken fehlgeschlagen: ${res.message}`)
    }
  }

  /** Promotions-Loop: Kandidaten (App-Vault) laden. */
  const loadCandidates = useCallback(async (): Promise<void> => {
    setCandidates(await window.api.promote.candidates())
  }, [])

  // Beim Mount einmal laden (für die Zähler-Anzeige am Knopf); App-Vault, kein LLM.
  useEffect(() => {
    void loadCandidates()
  }, [loadCandidates])

  /** Den (mensch-editierten) Kandidaten promoten → lessons/ + index.md (Einfügen-und-Verdrängen) + Stub weg. */
  async function promoteCandidate(): Promise<void> {
    if (!candEdit || !candEdit.title.trim()) {
      setNotice('Bitte einen Titel angeben.')
      return
    }
    const res = await window.api.promote.apply(candEdit)
    if (res.status === 'ok') {
      setCandEdit(null)
      await loadCandidates()
      const list = await window.api.vault.list()
      setFiles(list)
      setNotice(`Promotet → ${res.lessonPath}${res.evicted > 0 ? ` (${res.evicted} alte verdrängt)` : ''}`)
    } else {
      setNotice(`Promoten fehlgeschlagen: ${res.message}`)
    }
  }

  /** Gehirn-Gesundheit laden (read-only). */
  async function loadHealth(): Promise<void> {
    setHealth(await window.api.brain.health())
  }

  /** Eine Gesundheits-Zeile (Projekt/Global) rendern. */
  function renderHealth(label: string, h: BrainHealth | null): JSX.Element {
    if (!h) {
      return (
        <div className="gehirn__health-row">
          <strong>{label}:</strong> <span className="gehirn__cand-empty">kein Index</span>
        </div>
      )
    }
    const pct = h.indexChars > 0 ? Math.round((h.truncatedChars / h.indexChars) * 100) : 0
    return (
      <div className="gehirn__health-row">
        <strong>{label}:</strong> {h.indexChars} Z.{' '}
        {h.truncatedChars > 0 ? (
          <span className="gehirn__cand-confirm">({pct}% gekappt → /dream fällig)</span>
        ) : (
          <span>(unter Cap ✓)</span>
        )}{' '}
        · {h.referenced} verlinkt / {h.lessonFiles} Dateien
        {h.lyingBullets.length > 0 && (
          <span className="gehirn__cand-confirm"> · {h.lyingBullets.length} lügende Verweise</span>
        )}
        {h.orphanLessons.length > 0 && <span> · {h.orphanLessons.length} verwaiste Seiten</span>}
      </div>
    )
  }

  /** Einen Kandidaten verwerfen (Stub löschen, ohne zu promoten) — nach Inline-Bestätigung. */
  async function discardCandidate(p: string): Promise<void> {
    const res = await window.api.promote.discard(p)
    if (res.status === 'ok') {
      setConfirmDiscard(null)
      await loadCandidates()
    } else {
      setNotice(`Verwerfen fehlgeschlagen: ${res.message}`)
    }
  }

  // Dateien nach Ordner gruppieren.
  const grouped = useMemo(() => {
    const map = new Map<string, VaultFile[]>()
    for (const f of files) {
      const dir = f.dir || ''
      if (!map.has(dir)) map.set(dir, [])
      map.get(dir)!.push(f)
    }
    return map
  }, [files])

  // Leerer Zustand: kein Vault gewählt.
  if (!root) {
    return (
      <div className="gehirn gehirn--empty" data-verify="gehirn">
        <p className="gehirn__empty-hint">
          Wähle einen Obsidian-Vault-Ordner, um deine Notizen hier zu lesen.
        </p>
        <button type="button" className="gehirn__choose-btn" onClick={() => void chooseVault()}>
          📁 Vault wählen
        </button>
      </div>
    )
  }

  return (
    <div className="gehirn" data-verify="gehirn">
      {/* Kopfzeile */}
      <div className="gehirn__head">
        <button type="button" className="gehirn__choose-btn" onClick={() => void chooseVault()}>
          📁 Vault wählen
        </button>
        <button
          type="button"
          className="gehirn__back-btn"
          onClick={goBack}
          disabled={history.length === 0}
          title="Zurück"
        >
          ← Zurück
        </button>
        <span className="gehirn__current" title={current}>
          {current || '—'}
        </span>
        {loading && <span className="gehirn__loading">Lade…</span>}
        {view === 'pages' && current && !editing && (
          <button type="button" className="gehirn__act-btn" onClick={startEdit} title="Diese Seite bearbeiten">
            ✏️ Bearbeiten
          </button>
        )}
        {view === 'pages' && (
          <button
            type="button"
            className="gehirn__act-btn"
            onClick={() => setMemoOpen((v) => !v)}
            title="Schnell etwas merken (Lesson / Daily Note)"
          >
            ✎ Merk-dir
          </button>
        )}
        <button
          type="button"
          className="gehirn__act-btn"
          data-verify="gehirn-candidates"
          onClick={() => {
            setCandOpen((v) => !v)
            setCandEdit(null)
            setConfirmDiscard(null)
            void loadCandidates()
          }}
          title="Rohe Kandidaten (daily/-Stubs + friction/) als Lessons ins Gehirn promoten"
        >
          📥 Kandidaten{candidates.length > 0 ? ` (${candidates.length})` : ''}
        </button>
        <button
          type="button"
          className="gehirn__act-btn"
          data-verify="gehirn-health"
          onClick={() => {
            setHealthOpen((v) => !v)
            void loadHealth()
          }}
          title="Passive Gehirn-Gesundheit: Trunkierungsdruck, lügende Verweise, verwaiste Seiten (read-only)"
        >
          🩺 Gesundheit
        </button>
        <div className="gehirn__viewtoggle">
          <button
            type="button"
            className={`gehirn__toggle${view === 'pages' ? ' gehirn__toggle--active' : ''}`}
            onClick={() => setView('pages')}
          >
            Seiten
          </button>
          <button
            type="button"
            className={`gehirn__toggle${view === 'graph' ? ' gehirn__toggle--active' : ''}`}
            onClick={() => setView('graph')}
          >
            Graph
          </button>
        </div>
      </div>

      {/* Broken-Link-Hinweis */}
      {notice && (
        <div className="gehirn__notice" role="alert">
          {notice}
          <button
            type="button"
            className="gehirn__notice-close"
            onClick={() => setNotice('')}
            aria-label="Hinweis schließen"
          >
            ×
          </button>
        </div>
      )}

      {/* G3b: Merk-dir-Panel */}
      {memoOpen && (
        <div className="gehirn__memo">
          <div className="gehirn__memo-row">
            <select
              className="gehirn__memo-select"
              value={memoType}
              onChange={(e) => setMemoType(e.target.value as 'lesson' | 'daily')}
            >
              <option value="lesson">Lesson</option>
              <option value="daily">Daily Note (heute)</option>
            </select>
            {memoType === 'lesson' && (
              <>
                <input
                  className="gehirn__memo-input"
                  placeholder="Titel der Lesson"
                  value={memoTitle}
                  onChange={(e) => setMemoTitle(e.target.value)}
                />
                <select
                  className="gehirn__memo-select"
                  value={memoArea}
                  onChange={(e) => setMemoArea(e.target.value)}
                >
                  {['ui', 'engine', 'art', 'training', 'infra', 'general'].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          <textarea
            className="gehirn__memo-text"
            placeholder={memoType === 'lesson' ? 'Erkenntnis / Inhalt…' : 'Notiz für heute…'}
            value={memoText}
            onChange={(e) => setMemoText(e.target.value)}
          />
          <div className="gehirn__memo-actions">
            <button type="button" className="gehirn__act-btn gehirn__act-btn--primary" onClick={() => void saveMemo()}>
              Merken
            </button>
            <button type="button" className="gehirn__act-btn" onClick={() => setMemoOpen(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {/* Promotions-Loop: Kandidaten-Review (App-Vault daily/+friction/ → Lesson) */}
      {candOpen && (
        <div className="gehirn__memo gehirn__candidates" data-verify="gehirn-candidates-panel">
          {candidates.length === 0 && (
            <p className="gehirn__cand-empty">Keine Kandidaten — `daily/`-Stubs + `friction/` sind leer.</p>
          )}
          {!candEdit &&
            candidates.map((c) => (
              <div key={c.path} className="gehirn__cand-row">
                <span className="gehirn__cand-kind">{c.kind}</span>
                <span className="gehirn__cand-title" title={c.path}>
                  {c.title}
                </span>
                {confirmDiscard === c.path ? (
                  <>
                    <span className="gehirn__cand-confirm">Verwerfen?</span>
                    <button type="button" className="gehirn__act-btn" onClick={() => void discardCandidate(c.path)}>
                      Ja, löschen
                    </button>
                    <button type="button" className="gehirn__act-btn" onClick={() => setConfirmDiscard(null)}>
                      Abbrechen
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="gehirn__act-btn"
                      onClick={() => setCandEdit({ path: c.path, title: c.title, area: 'general', body: c.body })}
                    >
                      Bearbeiten & Promoten
                    </button>
                    <button
                      type="button"
                      className="gehirn__act-btn"
                      onClick={() => setConfirmDiscard(c.path)}
                    >
                      Verwerfen
                    </button>
                  </>
                )}
              </div>
            ))}
          {candEdit && (
            <div className="gehirn__cand-edit">
              <div className="gehirn__memo-row">
                <input
                  className="gehirn__memo-input"
                  placeholder="Lesson-Titel"
                  value={candEdit.title}
                  onChange={(e) => setCandEdit({ ...candEdit, title: e.target.value })}
                />
                <select
                  className="gehirn__memo-select"
                  value={candEdit.area}
                  onChange={(e) => setCandEdit({ ...candEdit, area: e.target.value })}
                >
                  {['ui', 'engine', 'art', 'training', 'infra', 'general'].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                className="gehirn__memo-text"
                value={candEdit.body}
                onChange={(e) => setCandEdit({ ...candEdit, body: e.target.value })}
              />
              <div className="gehirn__memo-actions">
                <button
                  type="button"
                  className="gehirn__act-btn gehirn__act-btn--primary"
                  onClick={() => void promoteCandidate()}
                >
                  Promoten
                </button>
                <button type="button" className="gehirn__act-btn" onClick={() => setCandEdit(null)}>
                  Zurück
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Gehirn-Gesundheit: passive Frühwarn-Kennzahlen (read-only, kein LLM) */}
      {healthOpen && (
        <div className="gehirn__memo gehirn__health" data-verify="gehirn-health-panel">
          {!health ? (
            <p className="gehirn__cand-empty">Lade…</p>
          ) : (
            <>
              {renderHealth('Projekt-Gehirn', health.project)}
              {renderHealth('Globales Gehirn', health.global)}
              {/* Injizierte Summe pro Anfrage (Kern + gekappte Schichten) — wächst, wenn das Gehirn
                  kompoundiert; Sensor, kein Cap. */}
              <div className="gehirn__health-row" data-verify="brain-injected">
                <strong>Injiziert pro Anfrage:</strong> {health.injectedChars} Z. (≈{' '}
                {Math.round(health.injectedChars / 4)} Tokens)
                {health.injectedChars > 24000 && (
                  <span className="gehirn__cand-confirm"> · groß → Index verschlanken (/dream) erwägen</span>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Graph-Ansicht (G3): Insights links, Kraftgraph rechts */}
      {view === 'graph' ? (
        <div className="gehirn__body">
          <aside className="gehirn__insights" aria-label="Graph-Insights">
            <div className="gehirn__insights-title">Insights</div>
            {graph ? (
              <>
                <p className="gehirn__insights-stat">
                  {graph.nodes.length} Seiten · {graph.edges.length} Verbindungen
                </p>
                <div className="gehirn__insights-sec">
                  Hubs (stärkst verknüpft)
                  <ul>
                    {graph.insights.hubs.length === 0 && <li className="gehirn__insights-muted">—</li>}
                    {graph.insights.hubs.map((h) => (
                      <li key={h.id}>
                        <button className="gehirn__insights-link" onClick={() => { setView('pages'); void open(h.id) }} title={h.id}>
                          {h.id.replace(/\.md$/, '')} <span className="gehirn__insights-deg">{h.degree}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="gehirn__insights-sec">
                  Wissenslücken (unverlinkt: {graph.insights.isolated.length})
                  <ul>
                    {graph.insights.isolated.length === 0 && <li className="gehirn__insights-muted">keine 🎉</li>}
                    {graph.insights.isolated.slice(0, 12).map((id) => (
                      <li key={id}>
                        <button className="gehirn__insights-link" onClick={() => { setView('pages'); void open(id) }} title={id}>
                          {id.replace(/\.md$/, '')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                {graph.insights.brokenLinks > 0 && (
                  <p className="gehirn__insights-broken">⚠ {graph.insights.brokenLinks} kaputte Wikilinks</p>
                )}
              </>
            ) : (
              <p className="gehirn__insights-muted">Lade Graph…</p>
            )}
          </aside>
          <VaultGraph
            data={graph ?? { nodes: [], edges: [], insights: { isolated: [], hubs: [], brokenLinks: 0 } }}
            current={current}
            onOpen={(id) => {
              setView('pages')
              void open(id)
            }}
          />
        </div>
      ) : (
      /* Zweispaltiger Bereich: Dateiliste links, Inhalt rechts */
      <div className="gehirn__body">
        {/* Dateiliste */}
        <nav className="gehirn__nav" aria-label="Vault-Dateien">
          {[...grouped.entries()].map(([dir, entries]) => (
            <div key={dir} className="gehirn__nav-group">
              {dir && <div className="gehirn__nav-dir">{dir}</div>}
              {entries.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  className={`gehirn__nav-item${f.path === current ? ' gehirn__nav-item--active' : ''}${changed.has(f.path) ? ' gehirn__nav-item--changed' : ''}`}
                  onClick={() => void open(f.path)}
                  title={f.path}
                >
                  {f.name}
                  {changed.has(f.path) && (
                    <span className="gehirn__badge" aria-label="Geändert">●</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        {/* Markdown-Inhalt oder Editor */}
        {editing ? (
          <div className="gehirn__editor">
            <textarea
              className="gehirn__editor-area"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
            />
            <div className="gehirn__editor-actions">
              <button
                type="button"
                className="gehirn__act-btn gehirn__act-btn--primary"
                onClick={() => void saveEdit()}
              >
                Speichern
              </button>
              <button type="button" className="gehirn__act-btn" onClick={() => setEditing(false)}>
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={contentRef}
            className="gehirn__content"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: html }}
            onClick={handleLinkClick}
          />
        )}
      </div>
      )}
    </div>
  )
}
