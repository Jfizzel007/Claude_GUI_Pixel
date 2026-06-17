# Index — Claude GUI Pixel

Einstiegspunkt in den Vault. Hier die wichtigsten Seiten verlinken und aktuell halten.

## Start
- [[purpose]] — Ziel & Scope
- [[schema]] — Seitentypen
- [[log]] — Arbeitsprotokoll

## Entscheidungen
- [[decisions/tech-stack-electron]] — Electron + TypeScript + Agent SDK; Wechselkriterien zu Tauri
- [[decisions/integration-max-abo]] — Max-Abo-Login statt API-Key; Fallback CLI-Stream-JSON
- [[decisions/cross-platform-ein-codebase]] — ein Repo für Windows + CachyOS; platform.ts als einzige OS-Weiche
- [[decisions/ui-framework-react]] — React im Renderer (Begründung & Wechselkriterium zu Svelte)
- [[decisions/dependency-audit-deferral]] — npm-audit-Findings (Dev-Tooling) vorerst nicht fixen; Electron/Vite-Upgrade vor Release/M7
- [[decisions/design-richtung-vier-themes]] — alle 4 Design-Richtungen als umschaltbare Themes (Wähler unten links); Token-Blaupause für 2.2
- [[decisions/charakter-assets-nach-training]] — Charakter-1-Figur (5.3) + Sprechblasen (5.4) zurückgestellt; Platzhalter bleibt, echte Figur nach M6 via trainiertem Aseprite-Agent (6.3)
- [[decisions/training-xp-konzept]] — XP/Training festgezogen: Score = objektiv + Judge (Doer≠Judge); Level = rollendes Fenster (kann sinken); Gehirn in ~/.claude/training/; Inflations-Schutz
- [[decisions/gehirn-architektur]] — **Gehirn-Plan**: zweischichtig (zentrales Selbst-Gehirn + Projekt-Gehirn), Markdown+Wikilinks, **Retrieval statt Voll-Dump**, selbst-pflegend; Vorbild llm_wiki + ECC + Video; Roadmap G1–G5 (Self-Steering = Finale)
- [[decisions/self-steering-gui-endstate]] — **End-Vision**: sich selbst verbessernde GUI; Zielzustand (Gehirn wirkt, Self-Steering vertrauenswürdig, Leitplanken erzwungen, Rollback, CI); „Autonomie-Leiter nicht höher als das Sicherheitsnetz"
- [[decisions/phase4-cockpit-reife-universelles-gehirn]] — **Phase 4 Produktrichtung** (abgenickt): universelles Werkzeug — versteht/verbessert JEDES Projekt sicher + wird projektübergreifend klüger; Moat = kompoundierendes Gedächtnis + sicherer Selbstumbau + affektive Identität; Kern-Kette 7.19→7.20→7.23→7.24/7.21 (Detail: PLAN.md Phase 4)
- [[decisions/cockpit-daily-driver]] — **7.9 Produktrichtung** (User-abgenickt): Nordstern „GUI täglich nutzen wie VSCode+Claude Code"; Kernbefund Chat = One-Shot ohne Gedächtnis; Priorität **P1 Multi-Turn+Persistenz → P2 Bash(mit Gating) → P3 Diff → P4 Packaging**, Phase 3 danach; konkretisiert in PLAN 7.10–7.13

## Lessons Learned
<!-- entstehen ab der ersten Arbeitssession; mit area: ui|engine|art|training|infra|general -->
- [[lessons/electron-run-as-node-vscode]] — `area: infra` · electron-vite-Start-Crash durch ELECTRON_RUN_AS_NODE (VSCode-Terminal)
- [[lessons/git-commit-message-powershell]] — `area: infra` · Windows/PowerShell: Commit-Message per `git commit -F` statt `-m`
- [[lessons/agent-sdk-integration]] — `area: engine` · Agent SDK in Electron: ESM-only via dyn. import(), Max-Abo, Streaming
- [[lessons/stop-abort-responsiveness]] — `area: engine` · „Stop" sofort wirken lassen (UI vom SDK-Abbruch entkoppeln)
- [[lessons/tool-events-dontask-nonblocking]] — `area: engine` · Tools ohne Permission-UI aktivieren ohne Hängen (`dontAsk` + read-only allowedTools)
- [[lessons/permission-flow-canusetool]] — `area: engine` · Umschaltbarer Permission-Schalter: `canUseTool` (mit String-Prompt!), Modus pro Query, Write-Read-Regel, plan-Macke
- [[lessons/node-pty-electron-windows-build]] — `area: infra` · node-pty unter Electron 31/Windows bauen: winpty/node-gyp12, Spectre, C++20 → beta + patch-package + postinstall
- [[lessons/pty-lifecycle-strictmode-race]] — `area: engine` · Terminal-Eingabe tot: StrictMode-Doppel-Mount + invoke/send-Kanal-Race → `kill`→invoke (FIFO) + onData-Härtung
- [[lessons/design-tokens-theme-system]] — `area: ui` · Theme-System über CSS-Tokens (4 Themes × Dark/Light; Geometrie-Tokens konstant = Layout-Gate; color-mix; @fontsource)
- [[lessons/gui-gate-screenshot-automation-windows]] — `area: infra` · UI-Gates selbst prüfen: Electron-Fenster per PowerShell/Win32 screenshotten + Klick/SendKeys simulieren (Text über Deko, beide Paletten)
- [[lessons/tool-gating-via-tools-not-canusetool]] — `area: engine` · Tools wirklich sperren über die `tools`-Allowlist (canUseTool greift in acceptEdits/bypass nicht); BUILTIN_TOOLS als Single Source
- [[lessons/claude-config-katalog-lesen]] — `area: engine` · ~/.claude + Projekt-.claude lesen (agents=*.md, skills=<dir>/SKILL.md); Dedup bei cwd=home; FS-Parser electron-frei = testbar
- [[lessons/debounced-autosave-flush-unmount]] — `area: ui` · Autosave: nur bei Nutzereingabe speichern + Flush bei Unmount (sonst Datenverlust bei Tab-Wechsel); Laden ≠ Änderung
- [[lessons/vault-viewer-electron-sicherheit]] — `area: engine` · FS-Lesen aus Renderer path-traversal-sicher (path.resolve + startsWith(root+sep)); will-navigate + openExternal-Netz; markdown-it html:false
- [[lessons/cjs-main-esm-dep-startfehler]] — `area: infra` · ESM-only-Dep im CJS-Main → ERR_REQUIRE_ESM (App crasht); verify/build grün trügt (System-Node v24 vs Electron-Node v20) → Main-Deps per App-Start testen; CJS-Version wählen
- [[lessons/raf-loop-stale-closure-react]] — `area: ui` · rAF/Interval-Loop in useEffect, der props/state liest → Wert in die Deps (oder Ref), sonst friert die Animation im Erstwert ein; verify fängt's nicht
- [[lessons/reducer-rein-aber-event-sequenz-bricht]] — `area: engine` · reiner Reducer grün, aber Live-Event-SEQUENZ (done→status:idle) bricht ihn → Sequenz-Logik als reine Helfer testen; transiente UI per Burst-Capture
- [[lessons/aseprite-add-frame-kopiert-cel]] — `area: art` · Aseprite-MCP `add_frame` kopiert den aktiven Cel (kein Leer-Frame) → Icons auf EIN breites Canvas (x-Versatz) oder Frames vor dem Zeichnen leeren; rohe Elemente nach `apply_outline`
- [[lessons/training-loop-v1-aseprite-meister]] — `area: training` · Trainings-Loop v1 (aseprite-meister): Gehirn in `~/.claude/{agents,training,skills}/`; Doer≠Judge + feste Rubrik; App liest live, Level sank in der Probe L3→L2 (ehrlich, kein Fake-Lernverlauf)
- [[lessons/aseprite-agent-ceiling-und-methodik]] — `area: art` · Referenz-getriebene Methodik (Tracing/whole-script/sel-out/Hue-Shift) + 4 selbstgebaute Tools + diivi `run_lua_script`; **ehrlicher Agent-Ceiling ~56–69** über 5 Ansätze (roher Downsample konkurrenzfähig) → Profi-Figur via PixelLab/Mensch; **Selbst-Judge inflationiert (74 vs unabhängig 56)**
- [[lessons/mcp-server-projekt-einrichten]] — `area: infra` · Lokalen MCP-Server projekt-scoped via `.mcp.json` (gitignored) einrichten: uv sync + Handshake-Test + voller uv.exe-Pfad + Reload/Bestätigen; Auto-Mode blockt Token-Eintrag (korrekt)
- [[lessons/pixellab-rest-szene-elemente]] — `area: art` · PixelLab **REST** (`pixflux`) direkt nutzen wenn MCP fehlt; Enum „detailed **shading**" (422-Body lesen); `no_background` macht nur Einzel-Objekte transparent (Vollszene opak) → Elemente einzeln + selbst komponieren (`tools/scenery/`, Key aus Env)
- [[lessons/selfsteer-restart-dev-weisser-screen]] — `area: infra` · `app.relaunch()` macht im electron-vite-**Dev** weißen Screen (Vite-Server stirbt mit `app.exit(0)`) → `app.isPackaged`-Weiche: Prod relaunch, Dev `webContents.reload()`; betrifft „App neu starten" + G5.3-Countdown
- [[lessons/training-backend-runner-nicht-chat-agent]] — `area: engine` · GUI-`runQuery`-Agenten haben bewusst **kein Bash/Task/PixelLab** → schwere Orchestrierung (Training/Self-Steering) als **Main-Prozess-Pipeline**: Doer≠Judge = 2 getrennte `runQuery`, externe API im Main (`pixellab.ts`), Live via `progress.json`+Event-Kanal
- [[lessons/leitplanke-als-code-nicht-prompt]] — `area: engine` · **„versprochen ≠ erzwungen"** schließen: Leitplanke als getesteter Code (MCP-Gating in `canUseTool`, `touchesSecrets`/Schutzpfade beim Apply, `current=session` vor `try`); widersprüchliche Audit-Befunde am Code verifizieren (Reviewer-„Bash"-Loch war Fehlbefund — `tools` lässt nur 7 Built-ins)
- [[lessons/ci-workflow-scope-push]] — `area: infra` · `.github/workflows/*`-Push braucht **`workflow`-Token-Scope** (PAT) — sonst GitHub-Server-Reject; Workaround: Datei per GitHub-Web-Commit anlegen, dann lokal `git pull --ff-only`
- [[lessons/in-process-mcp-chat-faehigkeiten]] — `area: engine` · Dem Chat-Agent Fähigkeiten geben via **in-process-MCP** (`createSdkMcpServer`/`tool`, zod) statt Bash: Handler im Main (Key bleibt da), `mcp__*` auto-allow im `canUseTool`; Chat-**Anhänge** als Pfad-Referenz (Agent liest per Vision); PixelLab-Input = rohes base64 (kein `data:`-Prefix)
- [[lessons/index-first-dashboard-kontext]] — `area: engine` · **7.7 Index-First**: `composeBrainContext` (pure, src/main/brain.ts) hängt `vault/index.md` + Vault-Wurzel an die Dashboard-Anfrage (nur dort); live bestätigt — Agent zog 4 korrekte Slugs aus dem Index
- [[lessons/chat-markdown-rendering]] — `area: ui` · Chat rendert jetzt **Markdown** (markdown-it, `html:false`, Links extern) statt rohem `<pre>`; nur Assistenten-Nachrichten; **Gotcha:** Dev-HMR übernahm die Änderung nicht → `Ctrl+R`-Reload für UI-Live-Check nötig
- [[lessons/auto-writeback-gehirn]] — `area: engine` · **7.8 Auto-Write-back**: Self-Steering-/Trainings-Läufe schreiben einen kuratierbaren Stub nach `vault/daily/` (pure `buildWritebackStub`/`writebackStubPath`/`slugify` + dünne `writeBrainStub`, best-effort, eigener App-Vault); Training **1 Stub/Batch**; **Gotcha:** Main-Änderung braucht App-**Neustart** (HMR rebuildet Main nicht)
- [[lessons/chat-sessions-multiturn-persistenz]] — `area: engine` · **7.10 P1**: Multi-Turn + Persistenz = dieselbe Mechanik (SDK `session_id` fangen → `resume`); `sessions.ts` (pure+dünne IO, id-Whitelist, 11 Tests) speichert Verlauf+`sdkSessionId` in `userData/sessions/`; Verlauf-Drawer (Liste/öffnen/fortsetzen); **Refs gegen Stale-Closure**; live: 4711→+3=4714, Neustart→+5=1239 resumed
- [[lessons/bash-werkzeug-im-chat]] — `area: engine` · **7.11 P2**: `Bash` als Toggle in Werkzeuge (auto aus `BUILTIN_TOOLS`), **default aus** + permission-gated, Prompt **zeigt den Befehl**; Leitplanke: Shell NUR im prompted Chat, nie in bypass/autonom (`BUILDER_DISABLED`/`READ_ONLY_DISABLED`); live: Agent fixte .env-Warnung selbst (chmod-No-Op erkannt → icacls → „schon sicher", kein Fake); Screenshot-Gotcha: Tooltip-Fenster → größtes Fenster wählen + Cursor parken
- [[lessons/diff-ansicht-chat-edits]] — `area: engine` · **7.12 P3**: „Änderungen"-Panel (git status des Arbeitsordners) + Diff (`DiffView` wiederverwendet) + **per-Datei zurücknehmen** (bestätigt, pfadgeprüft); `gitwork.ts` working-tree-fokussiert (pure `parseStatus` + dünne git-IO, 6 Tests inkl. echtem Temp-git-Round-Trip); **Live-Grenze:** cwd nur per nativem Dialog auf Git-Repo setzbar → with-changes-Panel review- statt live-geprüft; Folge-Idee: cwd per Pfad-Eingabe
- [[lessons/resizeobserver-ref-conditional-mount]] — `area: ui` · ResizeObserver-Effekt (`[]`-Deps) hängt sich nie an, wenn das Ref-Element erst nach Async-Daten erscheint (Graph blieb auf 800×500) → Ref-Container IMMER rendern, Leerzustand als Kind; nur >0-Größen; nebenbei: Wikilink-Fehlzähler ignoriert jetzt Code-Beispiele
- [[lessons/headless-apply-zweite-engstelle]] — `area: engine` · **7.25b**: jeder NEUE Apply-Eingang (Headless-CLI `--apply`) muss DIESELBEN Leitplanken im Code erzwingen wie der GUI-Auto-Apply (Secrets nie · echtes Gate · Reviewer strikt PASS · Schutzpfade · kein force) — Reviewer fand die Lücke; Leitplanken gehören an die EINE Engstelle (`applyChange`), nicht in den Aufrufer; Autonomie nie höher als das Netz
- [[lessons/vorschlags-modus-advisory-decider]] — `area: engine` · **7.25**: Autonomie als opt-in — Decider als read-only Berater (`selfsteerAdvise`: cwd=Ziel, READ_ONLY_DISABLED, kein Worktree/MCP, selfSteer unangetastet) schlägt nächsten Schritt vor + füllt nur das Feld; Mensch entscheidet; „nichts erfinden" via parseNextStep
- [[lessons/eval-suite-als-gate-schritt]] — `area: infra` · **7.24**: UI-Eval (7.18) als opt-in Gate-Schritt `gate:eval` (via `deriveGateSteps`, nach build, kein Doppel-Build; Fremd-Projekte überspringen) → Self-Steering muss die UI-Invarianten grün halten; Ehrlichkeits-Kette exit1→Gate rot→main unberührt (Live-Probe bestätigt); Suite 4→10 Invarianten
- [[lessons/self-steering-fremd-projekte]] — `area: engine` · **7.23**: Self-Steering auf JEDES Projekt — `targetRepo()` (cwd-Toplevel, GUI-Fallback), Basis-Branch parametrisiert (nicht hart `main`), Gate aus `package.json` abgeleitet (kein Gate → kein Auto-Apply), Agenten IMMER aus GUI-Repo, Undo am `entry.repo`; Fremd-`main` makellos + node_modules-Junction unzerstörbar (Reviewer-geprüft)
- [[lessons/windows-ci-8punkt3-tmpdir-vs-git]] — `area: infra` · **CI-Fix**: Windows-CI rot — git `--show-toplevel` (Langname) vs `os.tmpdir()` (8.3-Kurzname `RUNNER~1`); `realpathSync` löst 8.3 nicht auf → Test verglich beide → rot. Fix: beide über git vergleichen. + Disziplin: CI nach Pushes prüfen
- [[lessons/selfsteer-isclean-untracked]] — `area: engine` · **Fix**: `isClean` zählte untracked mit → der 7.8-Auto-Stub blockierte den nächsten Self-Steering-Lauf (Self-Blocking); jetzt `--untracked-files=no` (nur getrackte Änderungen blockieren, untracked sind HEAD-Worktree-sicher); per Live-Test gefunden
- [[lessons/auto-lesson-vorschlag-ui]] — `area: ui` · **7.22c**: Chat-Button → LLM-Extraktion (`transcriptToText`→`lessons.suggest`, READ_ONLY/busy-gated) → editierbare Kandidaten → ins Projekt-/globale Gehirn (`writeVaultFile`/`writeGlobalLesson`); robustes `parseLessonCandidates` (LLM-Output tolerant), `buildLessonDoc` (DRY, byte-identisch); per-Referenz statt -Index nach await entfernen; pfad-sicher doppelt
- [[lessons/lernen-aus-fails-stub]] — `area: engine` · **7.22b**: gescheiterte Self-Steering-Läufe (`completed===0`) hinterlassen jetzt einen Fehler-Stub (`buildFailNote` = Reason + gescheiterte Schritte) via 7.8-Infra → schließt das 7.17-Loch; Prinzip: Erfolg UND Misserfolg protokollieren, ein Stub/Lauf, gateOk vor dem Nullen lesen
- [[lessons/merke-global-mcp-schreibtool]] — `area: engine` · **7.22**: `merke_global` (in-process-MCP) schreibt projektübergreifende Lessons nach `app-brain/lessons/` (Muster wie pixellab: pure Builder + thin IO + dyn. SDK-import; mcpServers/canUseTool/toolsList/toolsSetEnabled); **Reviewer fing Datenverlust-Bug** (Titel „index" überschrieb den Index → reservierter Slug); Reserved-Name-Kollision prüfen, nicht nur Traversal
- [[lessons/memory-gestuetzter-reviewer]] — `area: engine` · **7.21**: Self-Steering-Reviewer bekommt die Lessons-Karten (`readBrainContext` um cwd-Param erweitert → Worktree-Kontext) + prüft Diff gegen vergangene Fehler (reviewer.md „Gehirn-Abgleich", FAIL mit Slug); nur die 3 Reviewer geändert, Index-First (nur Karten, kein Bloat), Verhaltens-Gate live-verifizierbar
- [[lessons/globales-gehirn-schichten]] — `area: engine` · **7.20**: projektübergreifendes Gehirn als 3. Lage — globale Lessons `app-brain/lessons/` werden IMMER injiziert (gleicher App-Repo-Mechanismus wie core.md, egal welcher cwd); `composeBrainContext` auf `BrainLayer[]` (Kappung pro Schicht); Disziplin: global = destillierte Prinzipien (projektbez. nur als Evidenz); Schreib-Seite „merke_global" → 7.22
- [[lessons/pro-projekt-gehirn-cwd]] — `area: engine` · **7.19**: Projekt-Index folgt dem cwd — reine `resolveProjectBrain` (cwd-Vault zuerst, sonst home→GUI-Heimat, sonst keiner); Selbst-Kern bleibt IMMER injiziert; Fremd-Ordner ohne Vault bekommt NICHT das GUI-Gehirn; `composeBrainContext`+PLAN-Pointer (Index-First); Entscheidung rein/testbar, IO dünn, nur Chat-Send betroffen
- [[lessons/agent-native-ui-verify-playwright]] — `area: infra` · **7.18**: `data-verify`-Attribute (Tab/Stream/Self-Steer-Phase/Sessions/Diff + Sidebar-Tabs) + `scripts/ui-verify.mjs` startet die ECHTE App via Playwright `_electron` (kein Mock), liest headless, prüft Invarianten; Fallen: `ELECTRON_RUN_AS_NODE` fürs Kind entfernen, `playwright-core` (kein Browser-DL), `--user-data-dir`-Isolierung, ehrlich (vertippter Selektor → Exit 1); `test:ui` NICHT in verify/CI; ersetzt Screenshot-Scraping
- [[lessons/audit-trail-perstep-aufklappbar]] — `area: engine` · **7.17**: Audit-Trail — Lauf-Daten (`perStep`/`stoppedReason`) im Loop akkumulieren → bei apply/discard persistieren (mit `pushed`/SHAs/`diffSnapshot`); reine `clampSnapshot` gegen history-Aufblähung; UI-Zeilen aufklappbar + Altdaten crashfrei; Falle: diff VOR discard lesen, `stopPropagation` am Undo-Button; offen: completed===0 ohne Eintrag
- [[lessons/echtes-rollback-merge-abort-revert]] — `area: engine` · **7.16**: Self-Apply git-sicher — `main` makellos via Worktree-Update-zuerst + `git merge --abort` in jedem Fehlerpfad (preMergeSha-Anker); echtes Rollback via `git revert -m 1` (kein Force-Push, auditierbar) + reiner `canRevert`-Guard (nur jüngster Apply = Spitze); gegen ECHTES git getestet (Temp-Repo, Konflikt simuliert)
- [[lessons/selfsteer-zustandsautomat]] — `area: engine` · **7.15**: ad-hoc `selfSteer`-Singleton → reiner Reducer `steerTransition` (idle/running/awaiting/applying); schließt Worktree-Leak (2. Start überschrieb wartenden Lauf) + Apply-mitten-im-Lauf; gated/reviewed bewusst in `awaiting` (frei wiederholbare Sub-Schritte); Fallen: `current` vor `begin`, begin→selfSteer synchron, Leitplanken vor `beginApply`, Deadlock-Audit (runQuery/git werfen nicht)
- [[lessons/selfsteer-loop-logik-extrahiert]] — `area: engine` · **7.14**: Self-Steering-Loops → 5 reine Funktionen (`decideFixedStep`/`classifyAttempt`/`finalizeLoop` …); Kerntechnik: Seiteneffekte konditional sammeln, dann EINE reine Entscheidung (Short-Circuit erhalten); Fallen: `continue` entfernen, stale `verdict` (gateOk zuerst geprüft), `failed`-Event undefined=weglassen, `emptyReason` nicht vertauschen; verhaltenstreu (Reviewer PASS, 293 Tests)
- [[lessons/packaging-electron-builder]] — `area: infra` · **7.13 P4**: electron-builder → Windows portable+NSIS (~125 MB); **Kernfix `asar: false`** (das SDK bündelt+spawnt `claude.exe`, aus asar nicht startbar); gebündelte CLI ⇒ unabhängig von globaler Installation (nur Login nötig); live: gepackte App startet + Chat-Flow OK; Gotchas: `ELECTRON_RUN_AS_NODE` entfernen, Prozessname „Claude GUI Pixel"

## Entities
<!-- Kernbausteine; wachsen organisch (chat-panel, event-mapper, sprite-player … später) -->
- [[entities/app-claude-gui-pixel]] — `area: general` · **die App selbst** (Tabs/Systeme/Konventionen) — Keim des zentralen Selbst-Gehirns
- [[entities/aseprite-meister]] — `area: art` · Agent für Aseprite-MCP-Pixel-Art (Hand-Pixel-Ceiling)
- [[entities/pixellab-meister]] — `area: art` · Agent für PixelLab (MCP + REST-Fallback)

## Concepts
- [[concepts/agent-event-mapping]] — ein Eventstrom speist Chat, Charaktere, Status
- [[concepts/xp-training-loop]] — Training/XP: Eval-Schleife, ehrliche Grenzen, Inflations-Schutz

## Daily Notes
<!-- Tagesnotizen unter daily/ (von /handover); Input-Schicht fürs /dream. Jüngste oben. -->
- [[daily/2026-06-15]] — Audits → `Verbesserungen.md` · Selbst-Verbesserung **Phase 1** (Leitplanken hart, app-brain wahr, CI/CSP/Fokus) · PLAN M7/M8 · nächster Schritt: Phase 2 (Index-First + Write-back)
- [[daily/2026-06-14]] — M5 fertig · PixelLab-Hintergrund · 3.x-Feintuning · Gehirn-Recherche + G1/G2

## Sources
- [[sources/anthropic-cwc-talks]] — `area: engine` · **Anthropic CwC-Talks** (Memory Store=vault, Dreaming=/dream, Progressive Disclosure); bestätigt die Gehirn-Architektur, hat schon CLAUDE.md geprägt
- [[sources/llm-wiki]] — `area: engine` · Hauptvorbild Gehirn: Karpathy-Wiki, raw→wiki→schema, Mehrphasen-Retrieval + Graph/Insights, MCP; Stack ≈ unserer
- [[sources/ecc-agent-os]] — `area: engine` · geschichtetes Wissen (Rules/Instincts/Skills/Agents), Continuous Learning, Kontext-Disziplin
- [[sources/obsidian-zweites-gehirn-video]] — `area: engine` · PARA-Vault als zweites Gehirn, Daily Notes, „merk-dir"-Gewohnheit, Graph mit Ordner-Farben
- [[sources/pixellab-api-reference]] — **Gehirn des `pixellab-meister`**: komplette PixelLab-Referenz (REST 8 Endpunkte + alle MCP-Tools, Enums, Rezepte, Gelerntes)
- [[sources/pi-emote]] — Vorbild Pixel-Charakter auf Agent-Events
- [[sources/hermes-agent]] — Vorbild Agent-Desktop (Skills, Delegation, Sandboxing)
- [[sources/stil-referenzen]] — Typo-, Farb- und Charakter-Referenzen des Users
