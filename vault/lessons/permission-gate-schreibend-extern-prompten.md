---
area: engine
tags: [permissions, canusetool, in-process-mcp, merke-global, pixellab, leitplanke-als-code, doktrin]
---

# Permission-Gate: schreibende/externe in-process-Tools prompten, read-only auto

**Befund (aus einer Cross-Check-Debatte, am Code belegt):** Der Permission-Handler `makeChatCanUseTool`
(geteilt von Chat-Send + Cross-Check) erlaubte ALLE vier in-process-MCP-Tools **bedingungslos auto**
(pixellab/gehirn/codemap/measure) — während Write/Edit den Renderer-Prompt bekommen. Asymmetrie mit zwei
heiklen Tools im Auto-Set: `gehirn:merke_global` (schreibt ins **projektübergreifende** Selbst-Gehirn, in jedem
Projekt sichtbar, ohne Re-Verifikation abgerufen) und `pixellab` (**kostet Geld**, irreversibel).

## Fix — die Achse ist „schreibend/extern", nicht „MCP vs. Built-in"
Pure, testbare `classifyInProcessTool(toolName, disabled): 'allow'|'deny'|'prompt'` in
[[../../src/main/tool-permission]]:
- **read-only (codemap/measure) → `allow`** (auto, kein Prompt).
- **schreibend/extern (pixellab, gehirn) → `prompt`** (derselbe Renderer-Prompt wie Write/Edit).
- **deaktiviert (Werkzeuge-Ansicht) → `deny`** (read-only wie gated; in-process-MCP läuft NICHT durch
  `buildToolOptions`, darum hier explizit sperren).
- **Built-in / unbekannt → `prompt`** (normaler Pfad; deaktivierte Built-ins erreichen `canUseTool` ohnehin
  nicht, weil `buildToolOptions` sie vorher entfernt).

In ipc.ts ersetzt das die alte Vier-fach-OR-Auto-Allow-Verzweigung; bei `'prompt'` fällt der Code in den
bestehenden Renderer-Prompt-Pfad durch (kein Doppel-`resolve`, Abbruch-Check davor intakt). Setzt die Doktrin
fort: **Leitplanke als getesteter Code, nicht als Prompt** ([[leitplanke-als-code-nicht-prompt]],
[[merke-global-mcp-schreibtool]]) und „Mensch kuratiert das Gedächtnis / keine heimlichen Kosten"
([[auto-friction-error-only-push]]).

## Wichtig: Tiefe ist modusabhängig (Reviewer-Hinweis H1 → Backlog)
`canUseTool` feuert nur im **`default`**-Permission-Modus. In `acceptEdits`/`bypassPermissions` läuft es **gar
nicht** → dort würde gehirn/pixellab ohne Prompt durchlaufen. Das ist **keine Regression** (die alte
Auto-Allow tat dort exakt dasselbe) und **konsistent mit Write/Edit** (die in `acceptEdits` ebenfalls ohne
Prompt laufen). Die modus-unabhängige Sperre für in-process-MCP ist heute nur „Server nicht mounten"
(`buildChatMcp`, `.some(id => !disabled)`) — die greift aber **pro Server**, nicht pro Tool. **Backlog:** eine
modus-unabhängige Sperre speziell für die kostenpflichtigen pixellab-Tools (analog zur `tools`-Allowlist-
Doktrin [[tool-gating-via-tools-not-canusetool]]) — bewusst NICHT in diesen Surgical-Change gezogen.

## Nicht berührt (verifiziert)
Self-Steering/Training nutzen einen ANDEREN canUseTool (`allowAll`) → Art-/Trainings-Pipeline unverändert.
Cross-Check-Diskutanten sind read-only (Write/Edit/Bash aus), könnten aber gehirn/pixellab aufrufen — der
neue Prompt fängt genau das ab (Sicherheits-**Verbesserung** für Cross-Check).

Gate: verify **649** (+5), test:ui **37**. Reviewer **PASS** (H1 als Backlog, kein Blocker).
Verwandt: [[leitplanke-als-code-nicht-prompt]] · [[merke-global-mcp-schreibtool]] · [[tool-gating-via-tools-not-canusetool]] · [[auto-friction-error-only-push]]
