# Architektur — Codebase-Karte (für Selbst-Änderungen)

> Damit ich (oder ein Agent) mich sicher selbst erweitern kann. Stil/Regeln: siehe Repo-`CLAUDE.md`.

## Drei Prozesse (Electron, strikte Trennung)
- **`src/main/`** — Node-Hauptprozess. **Nur hier** lebt das Agent-SDK + FS/Shell.
  - `index.ts` Fensteraufbau (`contextIsolation: true`). `ipc.ts` **alle IPC-Handler** (zentral).
  - `agent.ts` `runQuery()` → SDK `query()` (cwd, `systemPrompt`-append [app-brain-Kern + Agent],
    `model`/`thinking`/`effort`, `buildToolOptions`). `catalog.ts` Agents/Skills + `loadAgentDefinition`.
  - `vault.ts` Vault `list/read/**write**/buildVaultGraph` (pfadsicher via `resolveVaultPath`).
    `vault-watcher.ts` chokidar. `training.ts` · `notes.ts` · **`platform.ts` = einzige OS-Weiche**.
- **`src/preload/index.ts`** — `contextBridge` → `window.api` (die getypte `ExposedApi`). Sonst KEIN Node im Renderer.
- **`src/renderer/src/`** — React, **kein Node-Zugriff**. `App.tsx` (Shell/Tabs/Theme), `Sidebar.tsx`,
  `ChatView.tsx`, `GehirnView.tsx`+`VaultGraph.tsx`, `CatalogView.tsx`, `OrdnerView.tsx`, `ToolsView/TodosView/
  NotesView/TrainingView`, `SpriteDebug/SpritePlayer` + `sprite/` (`character-state`, `useCharacterState`,
  `useSpeechBubble`). Styles: `tokens.css` (Design-Tokens, Dark/Light) + `App.css`.
- **`src/shared/agent.ts`** — **Single Source of Truth**: alle Typen, `IPC`-Kanalnamen, `BUILTIN_TOOLS`.

## Das IPC-Muster (Feature = diese 4 Stellen)
1. `src/shared/agent.ts`: Typ + `IPC.<name>`-Konstante (+ Methode in der passenden Api-Schnittstelle).
2. `src/main/ipc.ts`: `ipcMain.handle(IPC.<name>, …)` (Logik in ein testbares Modul auslagern).
3. `src/preload/index.ts`: in `window.api` bridgen.
4. `src/renderer/...`: `window.api…` aufrufen.

## Wiederkehrende Rezepte
- **Neuer Tab:** `Sidebar.tsx` `Tab`-Typ + Eintrag · `App.tsx` `{activeTab==='x' && <XView/>}` (+ aus dem
  Platzhalter-Catch-all nehmen) · neue `XView.tsx`.
- **Neuer Agent:** `.claude/agents/<name>.md` (Frontmatter `name/description/model/effort`) — Repo = Backup;
  ggf. zusätzlich `~/.claude/agents/` (damit die App ihn unter „Benutzer-Ebene" zeigt).
- **Pixel-Asset:** Agenten `pixellab-meister` / `aseprite-meister` nutzen.

## Bauen & Prüfen (Gate)
`npm run verify` (typecheck + eslint + vitest) MUSS grün sein · `npm run build` (electron-vite) ·
Start: `npm start`. Reine Logik in `src/main/*.ts` als pure Funktionen → vitest ohne Electron.
Renderer-UI: App wirklich starten + ansehen (Screenshot). **Commit nach jedem grünen Gate + Push.**

## Fallen (aus Lessons)
- JSON/Dateien mit dem Write-Tool schreiben, nicht per `cat`-Heredoc (BOM → Vite-Crash).
- Renderer nie Node importieren. Pfade über `path`. Farben/Abstände nur über Tokens.
- MCP-Server laden erst beim Claude-Code-Neustart. Verify-grün ≠ funktioniert (App starten).
Verknüpft: [[app-brain/core]] · [[app-brain/capabilities]] · Repo `CLAUDE.md` · `vault/` (Lessons/Decisions).
