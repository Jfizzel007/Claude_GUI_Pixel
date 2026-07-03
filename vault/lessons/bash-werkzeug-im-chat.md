---
area: engine
tags: [bash, werkzeuge, permissions, sicherheit, daily-driver, chat, gate, cross-platform]
---

# Lesson: Bash als schaltbares Werkzeug im Chat (7.11 / P2)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN 7.11 (Decision [[decisions/cockpit-daily-driver]]). User-Wunsch: „mach Bash zu
  einem Werkzeug wie Datei lesen/schreiben — wenn an, kann er alles wie in VSCode". Frage: ist die Sicherheit
  damit gewährleistet?
- **Gilt für (Rolle/Bereich):** engine — Tool-Katalog, Permissions, Chat-Agent.

## Umsetzung (nutzt die vorhandene Mechanik)
- **`Bash` in `BUILTIN_TOOLS`** ([shared/agent.ts](src/shared/agent.ts), `readOnly:false`). Dadurch automatisch:
  in der **Werkzeuge-Ansicht** als Toggle ([ipc.ts](src/main/ipc.ts) `toolsList`/`toolsSetEnabled`), in
  `buildToolOptions.tools` (verfügbar) und — weil **nicht** read-only — NICHT in `allowedTools` →
  **permission-gated** über `canUseTool`. SDK-Doc bestätigt: `tools` = Allowlist der verfügbaren Tools,
  `allowedTools` = ohne-Nachfrage-Teilmenge.
- **Standardmäßig AUS:** `disabledTools` wird mit `['Bash']` geseedet → opt-in pro Session (passt zu „wenn es
  an ist"). Toggle an → `disabledTools.delete('Bash')` → ab nächster Anfrage verfügbar.
- **Befehl im Prompt:** `promptTarget` ([ChatView.tsx](src/renderer/src/ChatView.tsx)) zeigt bei Bash den
  `command` (gekürzt) — man sieht VOR dem Erlauben, was läuft. Character: Bash → `tool`-Animation (nicht
  `write`; `WRITE_TOOLS` nimmt Bash aus, s. [character-state.ts](src/renderer/src/sprite/character-state.ts)).

## Sicherheits-Modell (schärfer als „Toggle = sicher")
Der Toggle ist eine **echte, erzwungene** Sperre (aus = das SDK bietet Bash gar nicht an, jeder Modus). ABER:
- **„An = sicher" hängt am Permission-Modus:** `default` = Nachfrage pro Befehl (in der Schleife); `bypass`
  = ohne Nachfrage (gefährlich, von der Bypass-Warnung abgedeckt). **Ergonomie-Erweiterung (2026-06-27):**
  „<exe> immer erlauben (bis Neustart)" — nur einfache Befehle ohne Shell-Metazeichen, s.
  [[lessons/bash-session-allowlist-metazeichen]].
- **Bash ist ein Master-Schalter:** mit Shell kann der Agent auch schreiben/löschen, selbst wenn Write/Edit
  aus sind. Kein gleichrangiges Werkzeug.
- **Daraus die Leitplanke:** Shell gibt es **NUR im (prompted) Chat**. Autonome/`bypassPermissions`-Kontexte
  bleiben shell-frei — `BUILDER_DISABLED = ['Bash']` für die Self-Steering-Builder (liefen vorher mit `[]`),
  Training-Producer → `READ_ONLY_DISABLED`. Begründung: unbeaufsichtigtes Bash ist NICHT sandboxed
  (rm/Netzwerk sind nicht worktree-begrenzt). Das ist „Autonomie-Leiter nicht höher als das Sicherheitsnetz"
  ([[decisions/self-steering-gui-endstate]]).
- **Achtung bei neuen Tools:** ein neues `BUILTIN_TOOLS`-Tool taucht in JEDEM `runQuery`-Aufruf auf, dessen
  `disabledTools` es nicht enthält → alle Aufrufstellen prüfen (sonst kriegt der Producer/Builder es versehentlich).

## Gate / Live-Befund
- `npm run verify` grün (**271**; Katalog-Tests nachgezogen: `buildToolOptions`-Arrays + character-state).
- **Live (Screenshot-Automation):** Toggle aus→an; im Default-Modus führte der Agent nach Freigabe
  `ls`/`stat`/`chmod`/`icacls` aus — der Prompt zeigte jeden Befehl wörtlich.
- **⭐ Selbst-Fix-Probe (.env-644-Warnung):** Der Agent (mit Bash) hat die Cross-Platform-Falle **selbst**
  gelöst: `chmod 600` ausgeführt → `stat` zeigte weiter 644 → diagnostiziert „NTFS, Bash emuliert nur
  POSIX-Modi, echte Kontrolle ist die NTFS-ACL" → `icacls` geprüft → `PC\user:(R,W)` = schon owner-only,
  kein Users/Everyone/inherited → Fazit „schon sicher, die Warnung ist ein git-bash-POSIX-Artefakt; der echte
  Root-Cause ist der Hook-Check". **Kein Fake-Erfolg** — genau das gewünschte Selbst-Reparatur-Verhalten.
  (Bestätigt die alte Lesson [[lessons/auto-writeback-gehirn]]-Umfeld: `chmod` ist No-Op auf NTFS; icacls ist real.)

## Screenshot-Automation-Gotcha (für künftige UI-Live-Checks)
- Nach einem Klick zeigt ein Button-**Tooltip** (`title`) ein winziges Top-Level-Fenster (~193×25), das
  `Process.MainWindowHandle` zum Tooltip macht → der titel-/handle-basierte Fenster-Finder erwischt das
  falsche Fenster. **Fix:** Cursor nach dem Klick wegparken (`SetCursorPos 5,5`) UND den Finder das
  **größte** Fenster wählen lassen. (Helfer: `$env:TEMP\cgp-gui.ps1`.) Siehe [[lessons/gui-gate-screenshot-automation-windows]].

Verknüpft: [[index]] · [[decisions/cockpit-daily-driver]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[lessons/chat-sessions-multiturn-persistenz]] · [[lessons/gui-gate-screenshot-automation-windows]]
