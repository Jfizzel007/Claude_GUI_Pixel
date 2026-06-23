import { useEffect, useState, type ReactNode } from 'react'
import './App.css'
import { Sidebar, TABS } from './Sidebar'
import type { Tab, ThemeName } from './Sidebar'
import type { CatalogEntry } from '../../shared/agent'
import { ChatView } from './ChatView'
import { CatalogView } from './CatalogView'
import { GehirnView } from './GehirnView'
import { ToolsView } from './ToolsView'
import { TodosView } from './TodosView'
import { NotesView } from './NotesView'
import { TrainingView } from './TrainingView'
import { OrdnerView } from './OrdnerView'
import { SelfSteerView } from './SelfSteerView'
import { JobIndicator } from './JobIndicator'
import { applyFontSet, applySize, loadFontSet, loadSize } from './prefs'
import type { FontSetId, SizeId } from './prefs'

function loadTheme(): ThemeName {
  const saved = localStorage.getItem('cgp-theme')
  return saved === 'milady' || saved === 'pastell' || saved === 'minimal' ? saved : 'chunky'
}

/**
 * App-Shell (Schritt 2.3): Sidebar links + Hauptbereich rechts. Theme/Dark sind global (body-Klasse,
 * tokens.css) und leben hier; der Chat-Tab bleibt immer gemountet (nur versteckt), die übrigen Tabs
 * zeigen Platzhalter.
 */
function App(): JSX.Element {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const [theme, setTheme] = useState<ThemeName>(loadTheme)
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem('cgp-dark') === '1')
  // Schrift-Set + UI-Größe (User-Wunsch) — eigene Achsen, eigene Effekte (s. u.).
  const [fontSet, setFontSet] = useState<FontSetId>(loadFontSet)
  const [size, setSize] = useState<SizeId>(loadSize)
  // 3.x: im Agents-Tab gewählter Agent — das Dashboard schreibt dann an diesen Agenten (bis abgewählt).
  const [selectedAgent, setSelectedAgent] = useState<CatalogEntry | null>(null)
  // Keep-alive: welche Tabs schon besucht wurden. Ein Tab wird beim ERSTEN Besuch gemountet und bleibt dann
  // gemountet (nur via `hidden` versteckt) → lokaler Zustand (Scroll/Panels) + Graph/Polling überleben den
  // Tab-Wechsel, und die Mount-Effekte (Graph laden, Ordner scannen, Self-Steer pollen) feuern nicht erneut.
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set<Tab>(['dashboard']))

  // Theme + Hell/Dunkel auf den <body> spiegeln (tokens.css) und persistieren.
  useEffect(() => {
    document.body.className = `theme-${theme}${dark ? ' dark' : ''}`
    localStorage.setItem('cgp-theme', theme)
    localStorage.setItem('cgp-dark', dark ? '1' : '0')
  }, [theme, dark])

  // EIGENER Effekt je Achse (nicht in den [theme,dark]-Effekt hängen) — sonst würde eine reine
  // Schrift-/Größenänderung nie wirken, weil der Effekt ohne die passende Dependency nicht neu läuft.
  useEffect(() => {
    applyFontSet(fontSet)
  }, [fontSet])
  useEffect(() => {
    applySize(size)
  }, [size])

  // G5.3: Scheduler-Heartbeat — pingt den Tick, solange die App offen ist (egal welcher Tab). Der Main-Handler
  // startet NUR einen fälligen Auto-Lauf (Zeitplan aktiv + Intervall verstrichen + Repo sauber) und ist sonst
  // no-op. Ehrlich: läuft nur bei offener App (echte Nachtläufe = `npm run selfsteer:batch`).
  useEffect(() => {
    const id = setInterval(() => void window.api.selfsteer.scheduleTick().catch(() => {}), 60_000)
    return () => clearInterval(id)
  }, [])

  // Keep-alive: aktiven Tab als „besucht" merken (mountet ihn einmalig, danach bleibt er via `hidden`).
  useEffect(() => {
    setVisited((prev) => (prev.has(activeTab) ? prev : new Set(prev).add(activeTab)))
  }, [activeTab])

  // Power-User-Navigation: Ctrl+1..9/0 springt zum n-ten Tab (0 = der zehnte). Fast gratis dank der TABS-Liste.
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
      if (e.key < '0' || e.key > '9') return
      const idx = e.key === '0' ? 9 : Number(e.key) - 1
      if (idx >= 0 && idx < TABS.length) {
        e.preventDefault()
        setActiveTab(TABS[idx].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Tab-Inhalt zentral (EINE Quelle). `Record<Tab, …>` → TypeScript erzwingt, dass JEDER Tab Inhalt hat —
  // keine handgepflegte Negationskette/kein Placeholder mehr (ein neuer Tab ohne Eintrag = Compile-Fehler).
  const panes: Record<Tab, () => ReactNode> = {
    dashboard: () => (
      <ChatView
        hidden={activeTab !== 'dashboard'}
        selectedAgent={selectedAgent}
        onClearAgent={() => setSelectedAgent(null)}
      />
    ),
    gehirn: () => <GehirnView />,
    werkzeuge: () => <ToolsView />,
    agents: () => (
      <CatalogView
        kind="agents"
        onPick={(entry) => {
          setSelectedAgent(entry)
          setActiveTab('dashboard')
        }}
      />
    ),
    skills: () => <CatalogView kind="skills" />,
    todos: () => <TodosView />,
    notizen: () => <NotesView />,
    training: () => <TrainingView />,
    ordner: () => <OrdnerView onOpened={() => setActiveTab('dashboard')} />,
    selfsteer: () => <SelfSteerView />
  }

  return (
    <div className="app">
      {/* 7.29b/7.31b: Hintergrund-Job-Indikator als schmaler Streifen GANZ OBEN (in Flow → überlappt nie das
          Eingabefeld, auch bei kleinem Fenster). Rendert nichts, wenn kein Job läuft. */}
      <JobIndicator />
      <div className="app__body">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          theme={theme}
          onSelectTheme={setTheme}
          dark={dark}
          onToggleDark={() => setDark((value) => !value)}
          fontSet={fontSet}
          onSelectFontSet={setFontSet}
          size={size}
          onSelectSize={setSize}
        />
        {/* 7.18: data-verify macht den UI-Zustand maschinenlesbar (Playwright statt Screenshot-Scraping). */}
        <main className="main" data-verify="main" data-verify-tab={activeTab}>
          {/* Keep-alive: jeder schon besuchte Tab bleibt gemountet, nur `hidden` versteckt ihn
              (.tabpane = display:contents → der View bleibt direktes Flex-Kind von .main wie zuvor). */}
          {TABS.map(({ id }) =>
            visited.has(id) ? (
              <div key={id} className="tabpane" hidden={activeTab !== id}>
                {panes[id]()}
              </div>
            ) : null
          )}
        </main>
      </div>
    </div>
  )
}

export default App
