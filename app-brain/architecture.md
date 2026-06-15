# Architektur — Codebase-Karte (für Selbst-Änderungen)

> Damit ich (oder ein Agent) mich sicher selbst erweitern kann. Stil/Regeln: siehe Repo-`CLAUDE.md`.
> Stand 2026-06-15 (Self-Steering G5.1–G5.5, Training-Backend, in-process-MCP + Chat-Anhänge sind gebaut).

## Drei Prozesse (Electron, strikte Trennung)
- **`src/main/`** — Node-Hauptprozess. **Nur hier** lebt das Agent-SDK + FS/Shell.
  - `index.ts` Fensteraufbau (`contextIsolation: true`); entfernt `ANTHROPIC_API_KEY` (Max-Abo erzwingen).
  - `ipc.ts` **alle IPC-Handler** (zentral, groß): Chat-`send` (mit Bild-Anhängen + in-process-MCP),
    Tools, Vault, Training-Runner, Self-Steering-Loops. **Ein `current`-Slot** = eine aktive Query
    (`current=session` wird als LETZTE Aktion vor dem `try` gesetzt → kein Busy-Verklemmen).
  - `agent.ts` `runQuery()` → SDK `query()` (cwd, `systemPrompt`-append [app-brain-Kern + Agent],
    `model`/`thinking`/`effort`, `mcpServers`, `buildToolOptions`). `buildToolOptions` ist die echte
    Tool-Sperre (deaktivierte fliegen aus `tools`+`allowedTools`; **Bash ist NICHT im Katalog**).
  - `catalog.ts` Agents/Skills + `loadAgentDefinition` (liest nur Body + `model`).
  - `selfsteer.ts` Self-Steering-Helfer: `prepareWorktree` (Worktree + node_modules-Junction),
    `commitWorktree`/`applyChange`(merge→push)/`discard`, `runGate` (verify+build), reine Parser
    `parseVerdict`/`parsePlan`/`parseNextStep`, Leitplanken `touchesProtectedPaths`/`touchesSecrets`.
  - `pixellab.ts` PixelLab-REST (`generatePixflux`/`rotate`/`animateWithText`, `readPixelLabKey`, Key NIE loggen).
  - `pixellab-tools.ts` **in-process-MCP** (`createSdkMcpServer`/`tool`, dynamischer SDK-Import = ESM!)
    → gibt dem Chat-Agenten generate/rotate/animate (`PIXELLAB_TOOL_IDS`/`_CATALOG`), Key bleibt im Main.
  - `training.ts` Training-Backend-Helfer (parse/append/progress). `vault.ts` Vault + `buildVaultGraph`
    (pfadsicher `resolveVaultPath`). `vault-watcher.ts` chokidar. `notes.ts`. **`platform.ts` = einzige OS-Weiche.**
- **`src/preload/index.ts`** — `contextBridge` → `window.api` (getypte `ExposedApi`). Sonst KEIN Node im Renderer.
- **`src/renderer/src/`** — React, **kein Node**. `App.tsx` (Shell/Tabs/Theme), `ChatView`, `GehirnView`+`VaultGraph`,
  `CatalogView`, `OrdnerView`, `ToolsView`, `TodosView`/`NotesView`, `TrainingView`, **`SelfSteerView`**,
  `SpriteDebug`/`SpritePlayer` + `sprite/`. Styles: `tokens.css` (Tokens, Dark/Light) + `App.css`.
- **`src/shared/agent.ts`** — **Single Source of Truth**: alle Typen, `IPC`-Kanalnamen, `BUILTIN_TOOLS`.

## Self-Steering (G5, die Selbst-Änderungs-Engine)
- **Isolation:** jeder Lauf in eigenem Git-Worktree (`prepareWorktree`); `main` bleibt unberührt bis Apply.
- **Modi:** Einzellauf (`selfsteerStart`) · Mehrschritt mit Planner (`selfsteerStartLoop`, ≤5) · autonom
  mit Decider + 1 Selbstkorrektur (`selfsteerStartAgentic`, Cap 8). Jeder Schritt: **Builder → Gate
  (`npm run verify`+`build`) → adversarialer Reviewer** (Doer≠Judge, eigener `runQuery`, `VERDICT:`).
- **Rollen-Rechte:** Builder darf Write/Edit · read-only-Rollen (Planner/Reviewer/Decider/Judge) über
  **`READ_ONLY_DISABLED`** (eine Quelle: Write/Edit/Bash). `resetHard` hält den Branch auf nur verifizierten Schritten.
- **Apply-Leitplanken (erzwungen, nicht nur Prompt):** **Secrets** (`.env*`/`.mcp.json`) werden NIE
  angewandt (`touchesSecrets`) · **Schutzpfade** (`PROTECTED_PATHS`: selfsteer/ipc/agent/platform/package/
  build) blocken Auto-Apply und verlangen beim **manuellen** Apply eine ausdrückliche Bestätigung (`force`).
- **Verlauf** in userData (`self-steer-history.json`), nicht im Repo.

## Training-Backend (läuft echt aus der GUI)
- `ipc.ts`-`trainingStart`: liest `request.json` → **Producer** (`runQuery`, Specialist-Agent) entwirft eine
  pixflux-Spec → **PixelLab-REST** im Main erzeugt das PNG → **separater Judge** (`runQuery` ohne Agent =
  neutral) bewertet (`SCORE:`). Ergebnisse → `stats.json`/`brain.md`/`progress.json` (chokidar → GUI live).
  Doer≠Judge ist echt (zwei getrennte Läufe). Größe wird hart erzwungen (`targetW/targetH`).

## Das IPC-Muster (Feature = diese 4 Stellen)
1. `src/shared/agent.ts`: Typ + `IPC.<name>`-Konstante (+ Methode in der passenden Api-Schnittstelle).
2. `src/main/ipc.ts`: `ipcMain.handle(IPC.<name>, …)` (Logik in ein testbares Modul auslagern).
3. `src/preload/index.ts`: in `window.api` bridgen.
4. `src/renderer/...`: `window.api…` aufrufen.

## Wiederkehrende Rezepte
- **Neuer Tab:** `Sidebar.tsx` `Tab`-Typ + Eintrag · `App.tsx` `{activeTab==='x' && <XView/>}` · neue `XView.tsx`.
- **Neuer Agent:** `.claude/agents/<name>.md` (Frontmatter `name/description/model/effort`) — Repo = Backup.
- **Neues schaltbares Werkzeug:** Built-in → `BUILTIN_TOOLS`; in-process-MCP → `pixellab-tools.ts`
  (`PIXELLAB_TOOL_CATALOG`) + `canUseTool`-Gating + `toolsSetEnabled` kennt die ID.
- **Pixel-Asset:** Agenten `pixellab-meister` / `aseprite-meister` nutzen.

## Bauen & Prüfen (Gate)
`npm run verify` (typecheck + eslint + vitest) MUSS grün sein · `npm run build` (electron-vite) · Start: `npm start`.
Reine Logik in `src/main/*.ts` als pure Funktionen → vitest ohne Electron. **Jede Leitplanke braucht einen
Test** (z. B. `touchesSecrets`/`touchesProtectedPaths`). Renderer-UI: App wirklich starten + ansehen.
**Commit nach jedem grünen Gate + Push.**

## Fallen (aus Lessons)
- JSON/Dateien mit dem Write-Tool schreiben, nicht per `cat`-Heredoc (BOM → Vite-Crash).
- SDK + zod sind **ESM-only** → im CJS-Main **dynamisch** `await import()` (sonst ERR_REQUIRE_ESM; build trügt).
- Renderer nie Node importieren. Pfade über `path`. Farben/Abstände nur über Tokens.
- Verify-grün ≠ funktioniert → App starten. Dev-Self-Steering-Restart: nur Renderer-Reload (kein `app.relaunch()`).
Verknüpft: [[app-brain/core]] · [[app-brain/capabilities]] · Repo `CLAUDE.md` · `vault/` (Lessons/Decisions).
