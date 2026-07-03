import { useEffect, useState } from 'react'
import type { PixelLabStatus, ToolInfo } from '../../shared/agent'

/**
 * Werkzeuge-Tab (Schritt 3.1): An/Aus-Schalter für die eingebauten Tools. Deaktivierte Tools werden
 * im Hauptprozess aus `tools`/`allowedTools` entfernt -> das SDK gibt sie dem Modell gar nicht, also
 * in JEDEM Permission-Modus wirklich gesperrt. Änderungen gelten ab der nächsten Anfrage (die Liste
 * wird bei `runQuery`-Start gelesen). Auch die in-process-MCP-Tools (PixelLab) sind echt schaltbar:
 * `canUseTool` prüft `disabledTools` vor dem Auto-Allow — keine wirkungslosen Schein-Schalter.
 */
export function ToolsView(): JSX.Element {
  const [tools, setTools] = useState<ToolInfo[]>([])
  // 7.30b: PixelLab-Status (Key/Guthaben). null = noch lädt.
  const [pl, setPl] = useState<PixelLabStatus | null>(null)

  useEffect(() => {
    void window.api.tools.list().then(setTools)
    void window.api.pixellab.status().then(setPl)
  }, [])

  function toggle(tool: ToolInfo): void {
    const next = !tool.enabled
    // Optimistisch umschalten (Hauptprozess validiert die id ohnehin); kein Flackern.
    setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, enabled: next } : t)))
    void window.api.tools.setEnabled(tool.id, next)
  }

  const builtin = tools.filter((tool) => tool.kind === 'builtin')
  const mcp = tools.filter((tool) => tool.kind === 'mcp')
  const skills = tools.filter((tool) => tool.kind === 'skill')
  // 7.30b: ohne Key sind die PixelLab-Tools sinnlos (Calls scheitern) → gesperrt anzeigen, kein Schein-Schalter.
  const plLocked = pl !== null && !pl.hasKey

  function renderTool(tool: ToolInfo, locked = false): JSX.Element {
    return (
      <li key={tool.id} className={`tools__row${tool.enabled && !locked ? '' : ' tools__row--off'}`}>
        <div className="tools__info">
          <span className="tools__name">{tool.label}</span>
          <span className="tools__desc">{tool.description}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={locked ? false : tool.enabled}
          aria-label={`${tool.label} umschalten`}
          disabled={locked}
          className={`tools__switch${tool.enabled && !locked ? ' tools__switch--on' : ''}`}
          onClick={() => {
            if (!locked) toggle(tool)
          }}
          title={
            locked
              ? 'Kein PixelLab-API-Key — Funktion gesperrt'
              : tool.enabled
                ? 'Aktiv — klicken zum Deaktivieren'
                : 'Deaktiviert — klicken zum Aktivieren'
          }
        >
          <span className="tools__switch-knob" aria-hidden="true" />
          <span className="tools__switch-text">{locked ? 'Kein Key' : tool.enabled ? 'An' : 'Aus'}</span>
        </button>
      </li>
    )
  }

  // 7.30b: PixelLab-Statuszeile (Guthaben / kein Key / Abruf-Fehler).
  function pixelLabStatusLine(): string {
    if (pl === null) return 'Guthaben wird geladen…'
    if (!pl.hasKey) return '🔒 Kein PixelLab-API-Key (.mcp.json oder PIXELLAB_API_KEY) — Funktionen deaktiviert.'
    if (pl.error) return `⚠ Guthaben nicht abrufbar: ${pl.error}`
    return `Guthaben: ≈ $${(pl.balanceUsd ?? 0).toFixed(2)}`
  }

  return (
    <div className="tools" data-verify="tools">
      <header className="tools__head">
        <h2 className="tools__title">🧰 Werkzeuge</h2>
        <p className="tools__hint">
          Deaktivierte Tools sind in der Session <strong>wirklich gesperrt</strong> — Claude bekommt
          sie gar nicht erst, in jedem Rechte-Modus. Änderungen gelten ab der nächsten Anfrage.
        </p>
      </header>

      <section className="tools__section">
        <h3 className="tools__section-title">Eingebaute Tools</h3>
        <ul className="tools__list">{builtin.map((tool) => renderTool(tool))}</ul>
      </section>

      <section className="tools__section">
        <h3 className="tools__section-title">MCP-Werkzeuge (PixelLab)</h3>
        <p className={`tools__pl-status${plLocked || pl?.error ? ' tools__pl-status--warn' : ''}`}>{pixelLabStatusLine()}</p>
        {mcp.length === 0 ? (
          <p className="tools__empty">Keine MCP-Werkzeuge verfügbar.</p>
        ) : (
          <ul className="tools__list">{mcp.map((tool) => renderTool(tool, plLocked))}</ul>
        )}
      </section>

      <section className="tools__section" data-verify="tools-skills">
        <h3 className="tools__section-title">Skills für den Chat (Slash-Commands)</h3>
        <p className="tools__hint">
          Standard: <strong>aus</strong>. Freigeschaltete Skills kann der Chat-Agent ausführen
          (Skill-Tool) — was ein Skill dann <em>tut</em> (Schreiben, Befehle), fragt weiterhin über die
          normalen Rechte nach. Gilt ab der nächsten Anfrage.
        </p>
        {skills.length === 0 ? (
          <p className="tools__empty">Keine Skills gefunden (~/.claude/skills bzw. .claude/skills im Projekt).</p>
        ) : (
          <ul className="tools__list">{skills.map((tool) => renderTool(tool))}</ul>
        )}
      </section>

    </div>
  )
}
