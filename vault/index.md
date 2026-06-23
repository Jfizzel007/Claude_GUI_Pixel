# Index — Claude GUI Pixel

Einstiegspunkt — **Karte, nicht Inhalt**: Slug + kurzer Haken; Detail in der Seite (Read). Kompakt halten
(`/dream`), sonst greift die Kappung in `composeBrainContext` (🩺 Gehirn-Gesundheit zeigt den Druck).

## Start
- [[purpose]] — Ziel & Scope
- [[schema]] — Seitentypen
- [[log]] — Arbeitsprotokoll

## Entscheidungen
- [[decisions/tech-stack-electron]] — Electron+TS+Agent-SDK; Wechselkriterien zu Tauri
- [[decisions/integration-max-abo]] — Max-Abo-Login statt API-Key; Fallback CLI-Stream-JSON
- [[decisions/cross-platform-ein-codebase]] — ein Repo Win+CachyOS; `platform.ts` einzige OS-Weiche
- [[decisions/ui-framework-react]] — React im Renderer (Wechselkriterium zu Svelte)
- [[decisions/dependency-audit-deferral]] — npm-audit (Dev) vorerst nicht fixen; Upgrade vor Release/M7
- [[decisions/design-richtung-vier-themes]] — 4 Themes umschaltbar; Token-Blaupause
- [[decisions/charakter-assets-nach-training]] — echte Figur/Sprechblasen erst nach M6 (trainierter Agent)
- [[decisions/training-xp-konzept]] — Score + Judge (Doer≠Judge); Level rollend; Inflations-Schutz
- [[decisions/gehirn-architektur]] — zweischichtig (Selbst+Projekt), Retrieval statt Voll-Dump, Roadmap G1–G5
- [[decisions/self-steering-gui-endstate]] — End-Vision selbst-verbessernde GUI; „Autonomie nie höher als das Netz"
- [[decisions/custom-gate-fremd-projekte]] — pro Fremd-Projekt konfigurierbarer Gate-Befehl (npm hat Vorrang, opt-in)
- [[decisions/g5-auto-loop-scheduler]] — G5 Auto-Loop+Scheduler, strukturell kein Auto-Merge, GUI-self-scoped
- [[decisions/phase4-cockpit-reife-universelles-gehirn]] — Phase 4: universelles Werkzeug; Moat = kompoundierendes Gedächtnis
- [[decisions/cockpit-daily-driver]] — 7.9: täglich nutzbar; P1 Multi-Turn→P2 Bash→P3 Diff→P4 Packaging
- [[decisions/zwei-agenten-cross-check]] — opt-in Chat A→B→Synthese read-only; 2 Figuren; Mehr-Runden+Adaptive; Diversität A≠B; Faktencheck+measure
- [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] — größter Hebel: Nutzung=Sensor, Mensch=Judge, Netz=Governor; Transducer→friction, Promotions-Loop, 🩺-Gesundheit

## Lessons Learned
<!-- area-getaggt; Haken = Stichwort, Detail in der Seite. Build-Log-Lessons 7.13–7.32 am Ende. -->
- [[lessons/startfaehigkeit-erzwingen-precommit-prestart]] — infra · pre-commit `verify&&build` + prestart=build; verify allein fängt CSS-Resolve nicht
- [[lessons/agent-import-ohne-paket-crasht-dev-start]] — infra · Import ohne `npm install` → Vite-Crash jeden Start; zoom≠1 bricht Playwright-Klicks
- [[lessons/selbst-diagnose-passiv-beobachtbar]] — engine · Invarianten als read-only Dauer-Metrik `brain:health` (nicht cross-check-abhängig)
- [[lessons/slugify-kollision-stiller-clobber]] — engine · slugify-48 + ungeguardeter Write = stiller Clobber; Fix `resolveNonClobberRel` (alle 3 Pfade)
- [[lessons/schreibende-kappung-size-neutral]] — engine · Schreiben löscht → Promote size-neutral (`promoteBudget=max(cap,len)`); Verdrängtes archivieren
- [[lessons/css-token-existenz-pruefen-nicht-verwendung]] — ui · Token-Existenz an der DEFINITION prüfen; Gates fangen undefinierte Tokens nicht
- [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] — engine · `measure`-MCP + Faktencheck-Turn misst Behauptungen am Code statt argumentieren
- [[lessons/cross-check-fand-eigenen-moat-bug]] — engine · MEILENSTEIN: Cross-Check fand realen Retrieval-Bug (blinder slice); Fix `capIndexToBudget`
- [[lessons/diversitaet-vs-denkleistung-debatte]] — engine · Persona-Diversität > Modell-Mix; beide aufs stärkste Modell + komplementäre Linsen
- [[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]] — engine · 1 gezielte Schiedsrichter-Runde; Terminierung an Konvergenz statt Zähler
- [[lessons/crosscheck-praemisse-zuerst-falsifizieren]] — engine · Cross-Check-Tuning: Prämisse früh am Code falsifizieren (A-Eröffnung + B-Angriff) + Frame-Diversität (Produkt vs. Technik)
- [[lessons/crosscheck-uebergabe-an-einzelagent]] — engine · sichtbarer Verlauf ≠ Modell-Gedächtnis; Cross-Check übergibt seinen Schluss aktiv an den Einzel-Agenten (`buildCrossCheckHandoff`)
- [[lessons/sprecher-filter-braucht-getaggtes-idle]] — engine · Event-Filter hebelt ungetaggten Reset aus → getaggtes Idle, Stop-Sequenz prüfen
- [[lessons/vault-doku-nicht-niedrigrisiko-automerge]] — engine · Vault = kompoundierendes Gedächtnis → nie auto-mergen
- [[lessons/electron-run-as-node-vscode]] — infra · Start-Crash durch ELECTRON_RUN_AS_NODE (VSCode-Terminal)
- [[lessons/git-commit-message-powershell]] — infra · PowerShell: Commit-Message per `git commit -F` statt `-m`
- [[lessons/agent-sdk-integration]] — engine · Agent SDK in Electron: ESM-only via dyn. import(), Max-Abo, Streaming
- [[lessons/stop-abort-responsiveness]] — engine · „Stop" sofort wirken (UI vom SDK-Abbruch entkoppeln)
- [[lessons/tool-events-dontask-nonblocking]] — engine · Tools ohne Permission-UI (`dontAsk` + read-only allowedTools)
- [[lessons/permission-flow-canusetool]] — engine · `canUseTool` (String-Prompt!), Modus pro Query, plan-Macke
- [[lessons/node-pty-electron-windows-build]] — infra · node-pty/Electron 31/Win: Spectre, C++20, patch-package
- [[lessons/pty-lifecycle-strictmode-race]] — engine · Terminal tot: StrictMode-Doppel-Mount + Kanal-Race → `kill`→invoke (FIFO)
- [[lessons/design-tokens-theme-system]] — ui · Theme über CSS-Tokens (Geometrie-Tokens konstant = Layout-Gate)
- [[lessons/gui-gate-screenshot-automation-windows]] — infra · UI-Gates per PowerShell/Win32 screenshotten + Klick/SendKeys
- [[lessons/tool-gating-via-tools-not-canusetool]] — engine · Tools sperren über `tools`-Allowlist (canUseTool greift nicht in bypass)
- [[lessons/claude-config-katalog-lesen]] — engine · ~/.claude + Projekt-.claude lesen; FS-Parser testbar
- [[lessons/debounced-autosave-flush-unmount]] — ui · Autosave nur bei Eingabe + Flush bei Unmount; Laden ≠ Änderung
- [[lessons/vault-viewer-electron-sicherheit]] — engine · FS-Lesen aus Renderer path-traversal-sicher; markdown html:false
- [[lessons/cjs-main-esm-dep-startfehler]] — infra · ESM-Dep im CJS-Main → ERR_REQUIRE_ESM; verify grün trügt → App-Start testen
- [[lessons/raf-loop-stale-closure-react]] — ui · rAF/Interval-useEffect: Wert in Deps/Ref, sonst friert Animation
- [[lessons/inline-diff-am-schreibmoment]] — ui · Edit/Write als Inline-Diff (pro Aufruf synth.) + Live-Panel-Refresh via Mirror-Refs; pure `diffmodel.ts`
- [[lessons/selfsteer-progressive-disclosure]] — ui · Self-Steering-Config in „⚙ Erweitert" gefaltet; gateSuggestion nur Placeholder; ui-verify Disclosure-Muster
- [[lessons/reducer-rein-aber-event-sequenz-bricht]] — engine · reiner Reducer grün, aber Live-Event-Sequenz bricht ihn → Sequenz testen
- [[lessons/aseprite-add-frame-kopiert-cel]] — art · Aseprite `add_frame` kopiert aktiven Cel → Frames vorher leeren
- [[lessons/training-loop-v1-aseprite-meister]] — training · Trainings-Loop v1; Doer≠Judge; Level sank ehrlich L3→L2
- [[lessons/aseprite-agent-ceiling-und-methodik]] — art · Hand-Pixel-Ceiling ~56–69; Selbst-Judge inflationiert → Profi via PixelLab
- [[lessons/mcp-server-projekt-einrichten]] — infra · lokalen MCP via `.mcp.json` (uv sync, voller Pfad); Auto-Mode blockt Token
- [[lessons/pixellab-rest-szene-elemente]] — art · PixelLab REST (`pixflux`) wenn MCP fehlt; Elemente einzeln komponieren
- [[lessons/selfsteer-restart-dev-weisser-screen]] — infra · `app.relaunch()` weißt im Dev → `isPackaged`-Weiche (Dev reload)
- [[lessons/training-backend-runner-nicht-chat-agent]] — engine · schwere Orchestrierung als Main-Pipeline (Doer≠Judge=2 runQuery)
- [[lessons/leitplanke-als-code-nicht-prompt]] — engine · „versprochen ≠ erzwungen": Leitplanke als getesteter Code
- [[lessons/ci-workflow-scope-push]] — infra · `.github/workflows/*`-Push braucht `workflow`-Token-Scope (PAT)
- [[lessons/in-process-mcp-chat-faehigkeiten]] — engine · Chat-Fähigkeiten via in-process-MCP; Anhänge als Pfad-Ref
- [[lessons/index-first-dashboard-kontext]] — engine · 7.7 Index-First: `composeBrainContext` hängt `index.md` an die Anfrage
- [[lessons/chat-markdown-rendering]] — ui · Chat rendert Markdown (html:false); Dev-HMR braucht Ctrl+R
- [[lessons/auto-writeback-gehirn]] — engine · 7.8 Auto-Write-back → Stub nach `vault/daily/`; Main-Änderung braucht Neustart
- [[lessons/chat-sessions-multiturn-persistenz]] — engine · 7.10 Multi-Turn via SDK `session_id`→resume; Refs gegen Stale-Closure
- [[lessons/bash-werkzeug-im-chat]] — engine · 7.11 Bash-Toggle (default aus, gated); Shell nur im prompted Chat
- [[lessons/diff-ansicht-chat-edits]] — engine · 7.12 Änderungen-Panel + Diff + per-Datei zurücknehmen; `gitwork.ts`
- [[lessons/resizeobserver-ref-conditional-mount]] — ui · ResizeObserver hängt nie an wenn Ref erst nach Async kommt → immer rendern
- [[lessons/persistenz-whitelist-neues-feld]] — engine · 7.30a neues persistiertes Feld MIT in Whitelist-Parser; Round-Trip-Test
- [[lessons/slot-aufteilen-konsumenten-pruefen]] — engine · 7.29 Slot aufteilen → ALLE Konsumenten umverdrahten; synchroner `begin`
- [[lessons/test-darf-nicht-von-ambient-env-abhaengen]] — infra · Test las `process.env` → env in beforeEach sichern/löschen
- [[lessons/figuren-konsistent-pixellab]] — art · neue Figur via `create_character_state` von bestehender branchen
- [[lessons/eval-suite-haerten-autonomie-netz]] — infra · 7.32a Eval härten = Netz für Autonomie; Bruch-Probe Exit 1
- [[lessons/headless-recap-nachtlaeufe-deterministisch]] — engine · 7.27c Normalisierung so tief wie der Konsument liest
- [[lessons/selfsteer-batch-treiber-dauertest]] — infra · Batch-Treiber (no-apply) gegen Ziel-Liste; Budget=Decke
- [[lessons/builder-verifiziert-via-gate-tool-kein-shell]] — engine · FP.3 Builder = gegatetes `run_gate` statt Bash; „enger als Bash"
- [[lessons/builder-exec-stufe1-run-probe]] — engine · Builder-Exec 1: `run_probe` (read-only) prüft NEUES Verhalten
- [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] — engine · Fremd-Projekte: Diagnose ja, Shell/Gate nein; Loop-Falle Diagnose-Schritt
- [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] — engine · Gate grün ≠ Neues korrekt; Reviewer + Eigen-Probe
- [[lessons/selfsteer-reviewer-grund-nicht-persistiert]] — engine · Reviewer-FAIL-Grund persistiert (`reviewNote`); GUI selbst gebaut
- [[lessons/auto-loop-ist-gui-self-scoped]] — engine · G5 Auto-Loop GUI-self-scoped (Fremd→DONE); manuelle Modi gegen jedes Projekt
- [[lessons/mission-ledger-anti-amnesie]] — engine · Sprint B/C: repo-skopiertes Mission-Ledger (userData) speist `priorDone` gegen Cross-Session-Amnesie; Decider sieht probierte Ziele; Hinweis-nicht-Wahrheit
- [[lessons/mission-review-queue-branch-apply]] — engine · Sprint E: Review-Queue (awaiting-review + branchExists) + worktree-loser `applyBranch`; CLI↔Loop-Worktree-Symmetrie
- [[lessons/event-injektion-visual-demo]] — infra · event-getriebene UI beweisen via Playwright `_electron` + webContents.send
- [[lessons/headless-apply-zweite-engstelle]] — engine · 7.25b Leitplanken an der EINEN Engstelle (`applyChange`)
- [[lessons/vorschlags-modus-advisory-decider]] — engine · 7.25 Decider als read-only Berater (Mensch entscheidet)
- [[lessons/eval-suite-als-gate-schritt]] — infra · 7.24 UI-Eval als opt-in `gate:eval`; Ehrlichkeits-Kette exit1→Gate rot
- [[lessons/self-steering-fremd-projekte]] — engine · 7.23 Self-Steering auf jedes Projekt (`targetRepo`, Gate aus package.json)
- [[lessons/windows-ci-8punkt3-tmpdir-vs-git]] — infra · CI rot: git-Langname vs 8.3-Kurzname; beide über git vergleichen
- [[lessons/selfsteer-isclean-untracked]] — engine · `isClean` zählte untracked → `--untracked-files=no`
- [[lessons/auto-lesson-vorschlag-ui]] — ui · 7.22c Chat-Button → editierbare Lesson-Kandidaten ins Gehirn
- [[lessons/lernen-aus-fails-stub]] — engine · 7.22b gescheiterte Läufe → Fehler-Stub; Erfolg UND Misserfolg
- [[lessons/auto-friction-error-only-push]] — engine · Friction-Kanal blieb leer (manueller Pull) → Push aus dem error-Event (nur error, dumm, dedup); Mensch kuratiert
- [[lessons/self-edit-affordance-restart-vs-reload]] — engine · Apply einer Selbst-Änderung zeigt „⚠ Neustart nötig" (Hauptprozess/Build) vs. „Ctrl+R reicht"; Untertreibung vermeiden; `restartNeeded` nie in Decider-`done` (Anti-Vergiftung)
- [[lessons/runtime-jank-async-execfile]] — engine · codemap/gitwork raus aus spawnSync (Main-Thread-Freeze + verschluckter STOP) → async execFile mit maxBuffer + Query-Signal→Kill (nur find_symbol), Supersede-Guard im Renderer; execFile-Fehlersemantik; Slot-Schutz beim Reorder
- [[lessons/permission-gate-schreibend-extern-prompten]] — engine · in-process-MCP: read-only (codemap/measure) auto, schreibend/extern (gehirn/pixellab) hinter den Write/Edit-Prompt; pure `classifyInProcessTool`; Gate-Tiefe ist modusabhängig (acceptEdits/bypass = Backlog)
- [[lessons/factory-naht-hermetischer-test]] — engine · createXMcp-Bau-Naht (dyn. SDK-import+zod) hermetisch testen: instance._registeredTools → volle ID rekonstruieren vs *_TOOL_IDS; fail-loud (nicht vakuum); kein Built-Main-Smoke nötig (asar:false)
- [[lessons/chatview-render-pfad-memo]] — ui · ChatView re-parste pro Tastendruck die ganze Historie (md.render/toolInputDiff im Body) → React.memo(ToolBlock/MessageBubble) + useMemo(md.render); Bedingungen: Item-Referenzstabilität (transcript.ts) + Prop-Stabilität (handleMsgLinkClick→Modul-Scope); kein „plain bis finalize"
- [[lessons/chat-syntax-highlighting]] — ui · Code-Blöcke mit hljs (lib/common) + Copy/Sprach-Label; zwei MarkdownIt-Instanzen (md streaming / mdHl fertig); Farben als --hl-* Light/Dark-Tokens (rollen-basiert); XSS: lang+Fallback escapen, html:false
- [[lessons/auto-scroll-guard]] — ui · Chat reißt beim Hochscrollen nicht mehr zurück: pure shouldStickToBottom + atBottomRef im onScroll messen (NICHT im Effekt — Mehrzeilen-Burst kippt sonst); Reset in openSession/resetToNew/handleSend; data-verify-atbottom Test-Seitenkanal
- [[lessons/fehler-retry-erneut-senden]] — ui · fehlgeschlagener Turn → „⟳ Erneut senden"-Leiste statt totem [Fehler:]; handleSend(overridePrompt?), lastPromptRef synchron, nur error (nicht aborted); deterministisch testbar via Event-Injektion (webContents.send) — „nicht auslösbar" war falsch
- [[lessons/tab-registry-keep-alive]] — ui · App-Shell: Record<Tab>-Registry (TS-exhaustiv → Negationskette/Placeholder weg) + lazy Keep-alive (visited-Set + hidden, Zustand/Subscriptions überleben Tab-Wechsel) + display:contents-Hülle (Layout bewahrt, [hidden] muss gewinnen) + Tastatur-Nav Ctrl+1..0
- [[lessons/decider-map-only-autonomous-audience]] — engine · Self-Steering-Decider bekommt die Gehirn-KARTE statt nur core.md, aber map-only (`composeBrainContext audience='autonomous'` → keine Read-Einladung/Wegweiser); deciderBrain-Opt, Builder bleibt core; Leitplanke als Code+Test; Erreichbarkeit bewusst nicht gestrippt (Tail per Eval messen)
- [[lessons/brain-health-injizierte-summe]] — engine · Brain-Health misst jetzt die pro Anfrage injizierte SUMME (Kern+gekappte Schichten), nicht nur truncatedChars pro Index; Sensor kein Cap; + Prämisse-Checks des Laufs (Key gitignored=kein Leak, Reviewer hat Grep, Qualitäts-Verfall bewusst nicht proxysiert)
- [[lessons/merke-global-mcp-schreibtool]] — engine · 7.22 `merke_global`; Reserved-Name „index" prüfen (Datenverlust)
- [[lessons/memory-gestuetzter-reviewer]] — engine · 7.21 Reviewer bekommt Lessons-Karten + prüft Diff gegen Fehler
- [[lessons/globales-gehirn-schichten]] — engine · 7.20 globales Gehirn als 3. Lage; `composeBrainContext` auf `BrainLayer[]`
- [[lessons/pro-projekt-gehirn-cwd]] — engine · 7.19 Projekt-Index folgt cwd (`resolveProjectBrain`)
- [[lessons/agent-native-ui-verify-playwright]] — infra · 7.18 `data-verify` + `ui-verify.mjs` startet echte App; ehrlich (Exit 1)
- [[lessons/visuelle-selbstverifikation-screenshot]] — infra · `ui-shot.mjs`/`npm run shot`: PNG-Screenshots der Tabs (Pixel-Urteil statt nur Struktur); Fundament fürs „Sehen"
- [[lessons/audit-trail-perstep-aufklappbar]] — engine · 7.17 Audit-Trail (`perStep`/SHAs); diff VOR discard lesen
- [[lessons/echtes-rollback-merge-abort-revert]] — engine · 7.16 git-sicher: `merge --abort`; Rollback `revert -m 1`
- [[lessons/selfsteer-zustandsautomat]] — engine · 7.15 reiner Reducer `steerTransition`; schließt Worktree-Leak
- [[lessons/selfsteer-loop-logik-extrahiert]] — engine · 7.14 Loops → reine Funktionen; Seiteneffekte sammeln, dann EINE Entscheidung
- [[lessons/packaging-electron-builder]] — infra · 7.13 electron-builder Win; Kernfix `asar: false` (SDK spawnt claude.exe)

## Entities
- [[entities/app-claude-gui-pixel]] — general · die App selbst (Tabs/Systeme/Konventionen)
- [[entities/aseprite-meister]] — art · Agent für Aseprite-MCP-Pixel-Art
- [[entities/pixellab-meister]] — art · Agent für PixelLab (MCP + REST-Fallback)

## Concepts
- [[concepts/agent-event-mapping]] — ein Eventstrom speist Chat, Charaktere, Status
- [[concepts/xp-training-loop]] — Training/XP: Eval-Schleife, ehrliche Grenzen, Inflations-Schutz

## Daily Notes
<!-- nur kuratierte Handover-Notizen; Auto-Stubs in daily/ sind Promotions-Kandidaten (📥) -->
- [[daily/2026-06-21]] — Cross-Check komplett+gehärtet, Index-Fix, Rückkanal (Transducer/Promotion/Gesundheit), Font-Fix, Commit-Guard
- [[daily/2026-06-15]] — Audits → `Verbesserungen.md`; Selbst-Verbesserung Phase 1; PLAN M7/M8
- [[daily/2026-06-14]] — M5 fertig; PixelLab-Hintergrund; 3.x-Feintuning; Gehirn-Recherche G1/G2

## Sources
- [[sources/anthropic-cwc-talks]] — engine · Memory Store=vault, Dreaming=/dream, Progressive Disclosure
- [[sources/llm-wiki]] — engine · Hauptvorbild Gehirn (Karpathy-Wiki, raw→wiki→schema, Retrieval+Graph)
- [[sources/ecc-agent-os]] — engine · geschichtetes Wissen (Rules/Instincts/Skills/Agents)
- [[sources/obsidian-zweites-gehirn-video]] — engine · PARA-Vault, Daily Notes, „merk-dir"-Gewohnheit, Graph
- [[sources/pixellab-api-reference]] — Gehirn des `pixellab-meister`: komplette PixelLab-Referenz (REST+MCP)
- [[sources/pi-emote]] — Vorbild Pixel-Charakter auf Agent-Events
- [[sources/hermes-agent]] — Vorbild Agent-Desktop (Skills, Delegation, Sandboxing)
- [[sources/stil-referenzen]] — Typo-, Farb- und Charakter-Referenzen des Users
