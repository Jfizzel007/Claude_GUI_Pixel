---
area: engine
tags: [chat, sessions, multi-turn, resume, persistenz, sdk, ipc, daily-driver, gate]
---

# Lesson: Chat — Multi-Turn + Session-Persistenz (7.10 / P1)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN 7.10 (Decision [[decisions/cockpit-daily-driver]]). Befund: der Chat hatte
  **kein Gedächtnis** — `handleSend` schickte nur `input.trim()`, der Main reichte `fullPrompt = prompt`
  durch, nirgends `resume`/`session_id`. Jede Nachricht war ein frisches `runQuery(neueNachricht)` →
  Folgefragen sahen die vorige Antwort nicht. Dazu fehlte jede Persistenz (Verlauf nur im React-State).
- **Gilt für (Rolle/Bereich):** engine — Chat/Agent-Lauf + Persistenz.

## Schlüssel-Einsicht
**Multi-Turn UND „alte Chats wieder öffnen" sind dieselbe Mechanik:** das SDK liefert in **jeder**
Stream-Nachricht eine `session_id`; mit `query({ options: { resume: sessionId } })` setzt es die
Unterhaltung fort (Verlauf liegt CLI-seitig in `~/.claude/projects/<cwd-hash>/<id>.jsonl`). Also:
`session_id` fangen → beim nächsten Senden resumen = Multi-Turn; die id (+ eigenen Verlauf) auf Platte =
Fortsetzen nach App-Neustart.

## Umsetzung (Muster: pure + dünne IO + Test)
- **agent.ts:** `RunQueryOptions.resume?`; im `for await`-Loop die erste `session_id` greifen und als
  neues `AgentEvent {kind:'session'}` melden (nicht in `mapSdkMessage` — das bleibt rein/getestet; der
  Capture ist zustandsbehaftet „erstes Mal" und gehört in den Loop). `...(resume ? {resume} : {})` an `query`.
- **shared/agent.ts:** `AgentEvent` += `session`; `SendOptions.resumeSessionId?`; Typen `ChatSessionMeta`/
  `ChatSession` (items = **opakes `unknown[]`** — der Main importiert KEINE Renderer-Typen, round-trippt nur);
  `SessionsApi`; 4 IPC-Kanäle.
- **src/main/sessions.ts:** `sanitizeSessionId` (Whitelist `[A-Za-z0-9_-]{1,128}` → **kein Traversal**, da die
  id zum Dateinamen wird), `parseSession` (defensiv, Defaults, Titel-Kappung), `listSessions` (neueste zuerst,
  Defektes überspringen), `loadSession`/`saveSession`/`deleteSession`. 11 Tests. Speicher: `userData/sessions/<id>.json`.
- **ipc.ts:** 4 Handler + `resume: o.resumeSessionId` an `runQuery`. **preload:** `window.api.sessions`.
- **ChatView.tsx:** `sdkSessionRef` (Multi-Turn); Verlauf-Drawer (Liste/„neuer Chat"/öffnen/löschen);
  speichert am **Turn-Ende** (Effekt auf `running`, liest **Refs** → kein Stale-Closure); Öffnen lädt
  `items` zurück + setzt `sdkSessionRef` → `resume` führt fort. `itemsRef`-Spiegel-Effekt VOR dem
  Speicher-Effekt deklariert ⇒ beim Turn-Ende ist die Ref schon finalisiert.

## Gate / Gotchas
- `npm run verify` grün (**271**, +12). **Live-Gate bestanden** (Screenshot-Automation):
  - **Multi-Turn:** „merke 4711" → „welche Zahl" → **4711**; „+3" → **4714** — ohne Tool-Aufruf = reiner
    Gesprächskontext (entkräftet den Memory-Confound: 4714 ist nirgends gespeichert).
  - **Persistenz:** Session landet als `userData/sessions/<id>.json` mit `sdkSessionId`; nach **App-Neustart**
    in der Verlauf-Liste, Klick lädt den Verlauf neu; „+5" → **1239** (1234+5) = SDK-Session über den
    Neustart resumed.
- **⚠️ Stale-Closure-Falle:** der einmal registrierte `onEvent`/Speicher-Effekt darf NICHT auf State-Closures
  bauen — `activeId`/`title`/`createdAt`/`items`/`sdkSessionId` als **Refs** spiegeln, sonst speichert man
  veraltete Stände. `eslint react-hooks/exhaustive-deps` für den `[running]`-Effekt bewusst deaktiviert
  (Refs ⇒ kein Dep nötig; sonst Speichern bei jedem Render).
- **⚠️ Löschen der aktiven Session** darf NICHT über `newChat()` mit save laufen (würde den gelöschten Stand
  zurückschreiben) → eigener Reset ohne save.
- **electron-vite Dev rebuildet Main NICHT per HMR** → nach Engine-Änderung **App-Neustart** (s. [[lessons/auto-writeback-gehirn]]).
  Renderer-Änderungen brauchen mind. `Ctrl+R` (s. [[lessons/chat-markdown-rendering]]). userData hier:
  `…\AppData\Roaming\claude-gui-pixel\`.
- **Memory-Confound beim Testen:** der Chat-Agent schreibt Fakten teils in seine Auto-Memory
  (`~/.claude/projects/…/memory/`); für saubere Kontext-Beweise **arithmetische** Folgefragen nutzen
  (Ergebnis ist nirgends gespeichert) und auf fehlende Tool-Aufrufe achten.

Verknüpft: [[index]] · [[decisions/cockpit-daily-driver]] · [[lessons/chat-markdown-rendering]] · [[lessons/gui-gate-screenshot-automation-windows]] · [[lessons/auto-writeback-gehirn]]
