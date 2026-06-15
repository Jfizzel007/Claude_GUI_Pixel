---
area: engine
---

# Lesson: Leitplanke als Code + Test, nicht als Prompt — und Audit-Befunde vor dem Fix verifizieren

**Kontext:** Die Audits fanden ein durchgängiges Muster „**versprochen ≠ erzwungen**": Leitplanken
existierten als Prompt-Text/Doku/Frontmatter, aber nicht als erzwungener Code. Beim Umsetzen des
größten Hebels (Enforcement härten) zwei Erkenntnisse.

## 1) Eine Leitplanke ist erst eine, wenn Code sie erzwingt — und ein Test ihre Umgehung scheitern lässt
- **MCP-Tools umgingen das Tool-Gating:** `buildToolOptions` filtert nur Built-ins; in-process-MCP-Tools
  kommen über `mcpServers` und wurden in `canUseTool` bedingungslos auto-erlaubt → „deaktiviert = gesperrt"
  galt nicht für die einzigen **kostenpflichtigen** Tools. Fix: `canUseTool` prüft `disabledTools` VOR dem
  Auto-Allow; Tools in der Werkzeuge-Ansicht sichtbar/schaltbar.
- **Schutzpfade nur im Auto-Apply-Zweig:** manuelles Apply + beide Loops wendeten jeden Diff an. Fix:
  Secrets (`.env*`/`.mcp.json`) via `touchesSecrets` **nie** anwendbar (auch nicht erzwingbar);
  Schutzdateien beim manuellen Apply **bestätigungspflichtig** (`force`). Self-Steering darf ipc/selfsteer
  weiter ändern (das ist der Sinn) — aber nur mit bewusstem Klick, Secrets nie.
- **Regel:** Jede Leitplanke bekommt einen reinen, getesteten Helfer (`touchesSecrets` neben
  `touchesProtectedPaths`, beide mit Tabellen-Tests). Pures Modul → vitest ohne Electron.

## 2) Widersprüchliche Audit-Befunde: am Code verifizieren, nicht blind „fixen"
- Der Self-Steering-Auditor behauptete „der Reviewer hat **Bash** (bypassPermissions)". Der Tools-Auditor
  sagte das Gegenteil. **Geprüft:** `runQuery` setzt IMMER `buildToolOptions` → `tools` = nur die 7
  `BUILTIN_TOOLS` (Read/Glob/Grep/WebFetch/WebSearch/Write/Edit), **kein Bash** (agent.test.ts:138 belegt).
  Das SDK-`tools`-Feld beschränkt den Built-in-Satz → Bash wird dem Modell nie angeboten. Der „Bash-Loch"-
  Befund war **falsch**. Statt ein Nicht-Problem zu reparieren: read-only-Rollen sauber konsolidiert
  (`READ_ONLY_DISABLED`, Bash explizit als Zukunftssicherung).
- **Takeaway:** Multi-Agenten-Audits können sich widersprechen. Vor dem Eingriff die strittige Behauptung
  gegen den echten Code (+ Tests) prüfen — sonst entsteht Cargo-Cult-Code.

## 3) `current=session` als LETZTE Aktion vor `try`
- Lag fehlbare Vorbereitung (z. B. `writeProgress`/Parsing in `trainingStart`) ZWISCHEN `current=session`
  und `try`, konnte ein Wurf den einzigen Session-Slot dauerhaft auf „busy" verklemmen (App bis Neustart
  tot). Fix: erst alle Vorbereitung, dann `current=session` direkt vor `try` (das `finally` gibt frei).

Verknüpft: [[index]] · [[lessons/tool-gating-via-tools-not-canusetool]] · [[decisions/self-steering-gui-endstate]] · Repo `Verbesserungen.md`
