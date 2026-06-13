// Sidebar-Gerüst (Schritt 2.3): Navigation links + Theme-Wähler unten (User-Wunsch aus 2.1).

export type Tab =
  | 'dashboard'
  | 'gehirn'
  | 'agents'
  | 'skills'
  | 'werkzeuge'
  | 'ordner'
  | 'todos'
  | 'notizen'
  | 'training'

export interface TabInfo {
  id: Tab
  label: string
  icon: string
  /** Platzhalter-Hinweis: was hier später entsteht (undefined = schon real, z. B. Dashboard). */
  soon?: string
}

export const TABS: TabInfo[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '▣' },
  { id: 'gehirn', label: 'Gehirn', icon: '🧠', soon: 'Obsidian-Vault ansehen — Schritt 4.1' },
  { id: 'agents', label: 'Agents', icon: '🤖', soon: 'Agents-Übersicht — Schritt 3.2' },
  { id: 'skills', label: 'Skills', icon: '✦', soon: 'Skills-Übersicht — Schritt 3.2' },
  { id: 'werkzeuge', label: 'Werkzeuge', icon: '🧰' },
  { id: 'ordner', label: 'Ordner', icon: '📁', soon: 'Ordner-Verwaltung — die Ordnerwahl ist schon im Dashboard-Kopf' },
  { id: 'todos', label: 'TODOs', icon: '☑', soon: 'TODO-Liste — Schritt 3.3' },
  { id: 'notizen', label: 'Notizen', icon: '✎', soon: 'Notizen / zukünftige Projekte — Schritt 3.3' },
  { id: 'training', label: 'Training', icon: '★', soon: 'Training / XP-System — Meilenstein 6' }
]

export type ThemeName = 'chunky' | 'milady' | 'pastell' | 'minimal'
export const THEMES: { id: ThemeName; label: string }[] = [
  { id: 'chunky', label: 'Bunt-Chunky' },
  { id: 'milady', label: 'Milady-Hell' },
  { id: 'pastell', label: 'Pastell-Chibi' },
  { id: 'minimal', label: 'Minimal-Pixel' }
]

interface SidebarProps {
  activeTab: Tab
  onSelectTab: (tab: Tab) => void
  theme: ThemeName
  onSelectTheme: (theme: ThemeName) => void
  dark: boolean
  onToggleDark: () => void
}

export function Sidebar({
  activeTab,
  onSelectTab,
  theme,
  onSelectTheme,
  dark,
  onToggleDark
}: SidebarProps): JSX.Element {
  return (
    <aside className="sidebar">
      <div className="sidebar__logo" title="Claude GUI Pixel">
        <span className="l1">CLAUDE</span>
        <span className="l2">GUI</span>
        <span className="l3">PIXEL</span>
      </div>

      <nav className="sidebar__nav">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`sidebar__item${tab.id === activeTab ? ' sidebar__item--active' : ''}`}
            onClick={() => onSelectTab(tab.id)}
            title={tab.label}
          >
            <span className="sidebar__icon">{tab.icon}</span>
            <span className="sidebar__label">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Theme-Wähler unten links (finaler Platz aus der 2.1-Decision). */}
      <div className="sidebar__picker">
        <label className="sidebar__picker-label" htmlFor="theme-select">
          🎨 Design
        </label>
        <select
          id="theme-select"
          className="sidebar__select"
          value={theme}
          onChange={(e) => onSelectTheme(e.target.value as ThemeName)}
        >
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <button type="button" className="sidebar__mode" onClick={onToggleDark} title="Hell/Dunkel umschalten">
          {dark ? '☀️ Hell' : '🌙 Dunkel'}
        </button>
      </div>
    </aside>
  )
}
