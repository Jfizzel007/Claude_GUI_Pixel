---
area: ui
tags: [app-shell, routing, keep-alive, display-contents, react, tastatur-nav, registry]
---

# Tab-Routing: zentrale Registry + Keep-alive (App-Shell)

**Befund (aus einer Cross-Check-Debatte):** `App.tsx` hatte DREI pflegepflichtige Routing-Quellen — Positiv-
Dispatch (`{activeTab==='x' && <XView/>}`), eine 10-gliedrige **Negationskette** (`activeTab!==… && <TabPlaceholder/>`)
und `TABS` in der Sidebar. Jeder neue Tab musste die Kette von Hand mitpflegen (Footgun: vergisst man's →
Doppel-Render/fehlender Placeholder, vom Gate nicht gesehen). Außerdem unmountete jeder Nicht-Dashboard-Tab
beim Wechsel → lokaler Zustand (Scroll/aufgeklappte Panels) weg + Mount-Effekte (Graph laden, Ordner scannen,
Self-Steer pollen) feuerten bei JEDEM Wechsel neu.

## Fix
- **Registry `panes: Record<Tab, () => ReactNode>`** — EINE Quelle für den Inhalt. `Record<Tab, …>` ist
  **TS-exhaustiv**: ein neuer Tab ohne Eintrag = Compile-Fehler. Negationskette + `TabPlaceholder` (Datei
  gelöscht) entfallen — die Leitplanke ist jetzt der Typ, nicht handgepflegte Prosa.
- **Lazy Keep-alive:** `visited: Set<Tab>` (init `{dashboard}`); ein Effekt nimmt den aktiven Tab auf. Gerendert
  wird `TABS.map(id => visited.has(id) ? <div className="tabpane" hidden={activeTab!==id}>{panes[id]()}</div> : null)`.
  Ein Tab mountet beim ERSTEN Besuch (sichtbar → kein 0-Größe-Canvas/xterm-Problem) und bleibt danach gemountet,
  nur via `hidden` versteckt → Zustand + Subscriptions überleben, Mount-Effekte feuern nicht erneut.
- **`display:contents` als Hülle:** `.tabpane { display: contents }` → die Hülle erzeugt KEINE Box, der View
  bleibt **direktes Flex-Kind von `.main`** (Layout exakt wie beim Direkt-Rendern). **Wichtig:** `hidden` muss
  explizit gewinnen — `.tabpane[hidden] { display: none }` (Spezifität 0,1,1 > `.tabpane` 0,1,0 > UA
  `[hidden]{display:none}`), sonst überschriebe `display:contents` das Verstecken.
- **Tastatur-Nav** (fast gratis dank TABS): Ctrl+1..9/0 → `TABS[idx]` (0 = 10. Tab). Window-keydown, `preventDefault`
  nur bei gültigem Index, Filter gegen Alt/Meta/Shift, Cleanup. Kein Konflikt (andere keydown-Handler nur `Escape`).

## Trade-off (geprüft, harmlos)
Keep-alive heißt: alle besuchten Views laufen gleichzeitig (Subscriptions/Effekte). Geprüft: jede View-
Subscription (`agentEvent`/`selfsteerEvent`/`vaultChanged`/`trainingChanged`) registriert genau EINEN
Listener mit Cleanup, eigener Kanal → keine Doppel-/Geister-Subscription. Keine Dauer-Intervalle außer
TrainingViews 250 ms-Poll, das an `running` gekoppelt ist (nur während echtem Training). ChatView behält den
`hidden`-Prop (cwd-Refresh-bei-Sichtbar + eigenes Wurzel-`display`) — doppelte Versteckung mit der Hülle,
harmlos (gleiche Richtung).

## ui-verify (diskriminierend)
- **Keep-alive:** `gehirn` (oben besucht) ist auf `dashboard` weiter im DOM (count > 0) — ohne Keep-alive
  wäre es 0 (rot). Reload setzt `visited` zurück → bestehende Tests navigieren selbst neu, bleiben grün.
- **Tastatur-Nav:** Ctrl+2 → `data-verify-tab='gehirn'`, Ctrl+1 → `dashboard`.

Gate: verify **659**, test:ui **45** (+3). Reviewer **PASS** (keine Korrektheitsprobleme; verwaiste
TabPlaceholder.tsx gelöscht). Fünfter umgesetzter Cross-Check-Hebel.
Verwandt: [[chatview-render-pfad-memo]] · [[auto-scroll-guard]] · [[fehler-retry-erneut-senden]]
