import { TABS } from './Sidebar'
import type { Tab } from './Sidebar'

/** Platzhalter-Inhalt für die noch nicht gebauten Sidebar-Tabs (Schritt 2.3). */
export function TabPlaceholder({ tab }: { tab: Tab }): JSX.Element {
  const info = TABS.find((entry) => entry.id === tab)
  return (
    <div className="placeholder">
      <div className="placeholder__icon">{info?.icon ?? '▢'}</div>
      <div className="placeholder__title">{info?.label ?? tab}</div>
      <p className="placeholder__soon">{info?.soon ?? 'In Arbeit.'}</p>
    </div>
  )
}
