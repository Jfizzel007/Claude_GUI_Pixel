// Sidebar-Gerüst (Schritt 2.3): Navigation links + Theme-Wähler unten (User-Wunsch aus 2.1).
import { useCompanion, toggleCompanion, COMPANIONS } from './sprite/companion'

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
  | 'selfsteer'

export interface TabInfo {
  id: Tab
  label: string
  icon: string
  /** Platzhalter-Hinweis: was hier später entsteht (undefined = schon real, z. B. Dashboard). */
  soon?: string
}

export const TABS: TabInfo[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '▣' },
  { id: 'gehirn', label: 'Gehirn', icon: '🧠' },
  { id: 'agents', label: 'Agents', icon: '🤖' },
  { id: 'skills', label: 'Skills', icon: '✦' },
  { id: 'werkzeuge', label: 'Werkzeuge', icon: '🧰' },
  { id: 'ordner', label: 'Ordner', icon: '📁', soon: 'Ordner-Verwaltung — die Ordnerwahl ist schon im Dashboard-Kopf' },
  { id: 'todos', label: 'TODOs', icon: '☑' },
  { id: 'notizen', label: 'Notizen', icon: '✎' },
  { id: 'training', label: 'Training', icon: '★' },
  { id: 'selfsteer', label: 'Self-Steering', icon: '🔧' }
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
  const companion = useCompanion()
  const companionLabel = COMPANIONS.find((c) => c.id === companion)?.label ?? companion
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
            data-verify={`tab-${tab.id}`}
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
        <button type="button" className="sidebar__mode" data-verify="dark-toggle" onClick={onToggleDark} title="Hell/Dunkel umschalten">
          {dark ? '☀️ Hell' : '🌙 Dunkel'}
        </button>
        {/* Companion-Figur umschalten (Nonne ↔ Chibi) — neben dem Design-Wähler */}
        <button
          type="button"
          className="sidebar__mode"
          onClick={toggleCompanion}
          title="Companion-Figur umschalten (Nonne ↔ Chibi)"
        >
          🧍 {companionLabel}
        </button>
      </div>
    </aside>
  )
}
