# Architektur — Codebase-Karte (für Selbst-Änderungen)

> Damit ich (oder ein Agent) mich sicher selbst erweitern kann. Stil/Regeln: siehe Repo-`CLAUDE.md`.
> Stand 2026-06-23 (Self-Steering G5.1–G5.5 + Review-Queue, Cross-Check, vier in-process-MCP, Vision-Slices,
> Mission-Ledger, Auto-Friction, Self-Edit-Affordance sind gebaut).

## Drei Prozesse (Electron, strikte Trennung)
- **`src/main/`** — Node-Hauptprozess. **Nur hier** lebt das Agent-SDK + FS/Shell.
  - `index.ts` Fensteraufbau (`contextIsolation: true`); entfernt `ANTHROPIC_API_KEY` (Max-Abo erzwingen).
  - `ipc.ts` **alle IPC-Handler** (zentral, groß): Chat-`send` (Bild-Anhänge + in-process-MCP), Cross-Check,
    Tools, Vault, Training-Runner, Self-Steering-Loops, Review-Queue, Vision-Preview. **Zwei Slots** (7.29a):
    `chatJob` (Chat + Cross-Check) und `bgJob` (Self-Steering/Training im Hintergrund) → **Chat ist während
    Hintergrund-Arbeit NICHT blockiert**. Slot-Belegung atomar: `if (chatJob) busy` → `chatJob = session`
    **ohne `await` dazwischen**; der MCP-Bau läuft unter Slot-Schutz (try/finally), sonst Slot-Leak.
  - `agent.ts` `runQuery()` → SDK `query()` (cwd, `systemPrompt`-append [app-brain-Kern + Agent],
    `model`/`thinking`/`effort`, `mcpServers`, `buildToolOptions`, `abortController`). `buildToolOptions` ist die
    echte Tool-Sperre (deaktivierte fliegen aus `tools`+`allowedTools`; **Bash ist opt-in, default aus**).
  - `catalog.ts` Agents/Skills + `loadAgentDefinition` (liest Body + `model`/`effort`).
  - **Self-Steering:** `selfsteer.ts` (Worktree/`applyChange`/`applyBranch`/`runGate`/`deriveGateSteps`
    [verify→build→gate:eval]/`classifyRestartImpact`/Leitplanken `touchesProtectedPaths`/`touchesSecrets`),
    `selfsteer-agentic.ts` (autonomer Decider-Loop, MAX_STEPS=8), `selfsteer-cli.ts` (headless),
    `selfsteer-runs-fs.ts` (Review-Queue-Persistenz), `mission.ts` (**Mission-Ledger**: repo-skopiert,
    Cross-Session-`done` speist `priorDone`; `restartNeeded`-Telemetrie NIE in `done`), `steer-tools.ts`
    (in-process-MCP `run_gate`/`run_probe`, read-only/gated).
  - **In-process-MCP-Tools** (alle `createSdkMcpServer`/`tool`, **dynamischer SDK-Import = ESM!**, Key/IO im Main):
    `pixellab-tools.ts` (generate/rotate/animate), `codemap-tools.ts` (+`codemap.ts`: find_symbol/file_imports,
    **async `execFile` + maxBuffer + Abbruch-Signal** — nie spawnSync im Main!), `measure-tools.ts`
    (file_stats/list_dir, read-only), `gehirn-tools.ts` (merke_global → globale Lesson). Je `*_TOOL_IDS`/`_CATALOG`.
  - **Gehirn/Vault:** `brain.ts` (`composeBrainContext` = core.md + Index-Layer, NICHT die ganze Karte),
    `brain-fs.ts`, `vault.ts` (+`buildVaultGraph`, pfadsicher `resolveVaultPath`), `vault-watcher.ts` (chokidar),
    `notes.ts`, `promote.ts` (Lesson-Promotion), `friction.ts` (**Auto-Friction error-only**, dumm/LLM-frei).
  - **Git:** `gitwork.ts` (Working-Tree-Diff/Discard fürs Änderungen-Panel, **async `execFile`**, eigenes von
    selfsteer.ts getrennt). **Training:** `training.ts`. **PixelLab-REST:** `pixellab.ts` (Key NIE loggen).
  - **Misc:** `sessions.ts`, `terminal.ts` (node-pty), `logger.ts`, `project-profile.ts`, `onboarding.ts`.
    **`platform.ts` = einzige OS-Weiche.**
- **`src/preload/index.ts`** — `contextBridge` → `window.api` (getypte `ExposedApi`). Sonst KEIN Node im Renderer.
- **`src/renderer/src/`** — React, **kein Node**. `App.tsx` (Shell/Tabs/Theme), `ChatView` (+Cross-Check-Toggle,
  `CrossCheckStage` = zwei Sprecher-Figuren, Änderungen-Panel mit Supersede-Guard), `GehirnView`+`VaultGraph`,
  `CatalogView`, `OrdnerView`, `ToolsView`, `TodosView`/`NotesView`, `TrainingView`, **`SelfSteerView`**
  (+Review-Queue + Vision-Preview), `SpriteDebug`/`SpritePlayer` + `sprite/`. Styles: `tokens.css` + `App.css`.
- **`src/shared/`** — **Single Source of Truth**: `agent.ts` (Typen, `IPC`-Kanalnamen, `BUILTIN_TOOLS`,
  `RestartImpact`), `crosscheck.ts` (Personas A/B + Prompt-Bau), `selfsteer-runs.ts`.

## Self-Steering (G5, die Selbst-Änderungs-Engine)
- **Isolation:** jeder Lauf in eigenem Git-Worktree (`prepareWorktree`); `main` bleibt unberührt bis Apply.
- **Modi:** Einzellauf · Mehrschritt mit Planner · **autonom** mit Decider + 1 Selbstkorrektur (Cap 8). Jeder
  Schritt: **Builder → Gate (`deriveGateSteps`: verify→build→gate:eval) → adversarialer Reviewer** (Doer≠Judge).
- **Rollen-Rechte:** Builder = Write/Edit ohne Bash (`BUILDER_DISABLED`) · read-only-Rollen (Planner/Reviewer/
  Decider/Judge) über `READ_ONLY_DISABLED` (Write/Edit/Bash). Cross-Check-Diskutanten read-only.
- **Apply (KEIN struktureller Auto-Merge):** Autonomie endet bei keep-branch/discard (`applied:false` hart);
  **Review-Queue** = manueller, per-Eintrag-Apply (`selfsteerApplyRun`→`applyBranch`), nie „Alle anwenden".
  Apply zeigt **Restart-Affordance** (`classifyRestartImpact`: Hauptprozess/Build → „⚠ Neustart nötig").
- **Apply-Leitplanken (erzwungen):** **Secrets** (`.env*`/`.mcp.json`) NIE angewandt (`touchesSecrets`, auch
  nicht mit force) · **Schutzpfade** (`PROTECTED_PATHS`) blocken Auto-Apply, manueller Apply braucht `force`.
- **Vision (Slices 1–4):** `scripts/ui-shot.mjs` (Screenshot), `ui-preview.mjs` (Branch → bauen → schießen),
  `ui-vision-review.mjs` (advisory Opus-Urteil); hart gegated (`tools:[]`+`settingSources:[]`).
- **Verlauf/Queue** in userData (`self-steer-history.json`, `selfsteer-runs`, `mission-ledger.json`), nicht im Repo.

## Cross-Check (Zwei-Agenten-Debatte)
`agentCrossCheck` (im `chatJob`-Slot): A (Pragmatiker) → B (Systemdenker) je Runde, Faktencheck (measure-Tool) +
adaptive Abschluss-Runde. Personas/Prompts in `src/shared/crosscheck.ts` (Prämisse-zuerst-Tuning). Diskutanten
read-only. Übergabe an Einzel-Agent via `buildCrossCheckHandoff` (Renderer: `src/renderer/src/transcript.ts`).
Zwei Pixel-Figuren live (`CrossCheckStage`).

## Training-Backend (läuft echt aus der GUI)
`trainingStart`: `request.json` → **Producer** (Specialist-`runQuery`) → **PixelLab-REST** (PNG) → **separater
Judge** (`runQuery` ohne Agent = neutral, `SCORE:`) → `stats.json`/`brain.md`/`progress.json` (chokidar → live).
Doer≠Judge echt. Größe hart erzwungen.

## Das IPC-Muster (Feature = diese 4 Stellen)
1. `src/shared/agent.ts`: Typ + `IPC.<name>` (+ Methode in der passenden Api-Schnittstelle).
2. `src/main/ipc.ts`: `ipcMain.handle(...)` (Logik in ein testbares Modul auslagern).
3. `src/preload/index.ts`: in `window.api` bridgen. 4. `src/renderer/...`: `window.api…` aufrufen.

## Wiederkehrende Rezepte
- **Neuer Tab:** `Sidebar.tsx` `Tab`-Typ + Eintrag · `App.tsx` `{activeTab==='x' && <XView/>}` · neue `XView.tsx`.
- **Neuer Agent:** `.claude/agents/<name>.md` (`name/description/model/effort`) — Repo = Backup.
- **Neues schaltbares in-process-Tool:** eigene `*-tools.ts` (`createSdkMcpServer`, dyn. Import) → `*_TOOL_IDS`/
  `_CATALOG` → in `buildChatMcp` instanziieren → `makeChatCanUseTool`-Gating → `toolsSetEnabled` kennt die ID.
- **Pixel-Asset:** Agenten `pixellab-meister` / `aseprite-meister`.

## Bauen & Prüfen (Gate)
`npm run verify` (typecheck + eslint + vitest) grün · `npm run build` (electron-vite) · `npm run test:ui`
(Playwright-Invarianten) · Start: `npm start`. Pre-commit-Hook fährt verify+build. Reine Logik als pure
Funktionen → vitest ohne Electron. **Jede Leitplanke braucht einen Test.** **Commit + Push nach jedem grünen Gate.**

## Fallen (aus Lessons)
- **Nie `spawnSync` im Main-Thread** für git/Tools → friert das Cockpit ein + verschluckt STOP. `execFile`
  async, `maxBuffer` behalten, Abbruch-Signal nur wo es eins gibt ([[../vault/lessons/runtime-jank-async-execfile]]).
- SDK + zod sind **ESM-only** → im CJS-Main **dynamisch** `await import()` (sonst ERR_REQUIRE_ESM; build trügt).
- Slot-Sequenz nicht mit einem `await` durchschneiden, das der Aufräum-`finally` nicht abdeckt (Slot-Leak).
- JSON/Dateien mit dem Write-Tool schreiben (BOM → Vite-Crash). Renderer nie Node. Pfade über `path`. Farben/Tokens.
- Verify-grün ≠ funktioniert → App starten. Dev-Restart: Renderer-Reload bei reinen Renderer-Änderungen,
  echter Neustart bei Hauptprozess/Build (`classifyRestartImpact`).
Verknüpft: [[app-brain/core]] · [[app-brain/capabilities]] · Repo `CLAUDE.md` · `vault/` (Lessons/Decisions).
