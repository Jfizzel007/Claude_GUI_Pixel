# Index — Claude GUI Pixel

**Karte, nicht Inhalt**: Slug + kurzer Haken; Detail in der Seite (Read). Kompakt halten (`/dream`), sonst
greift die Kappung in `composeBrainContext` (🩺 Gehirn-Gesundheit zeigt den Druck + die injizierte Summe).

## Start
- [[purpose]] — Ziel & Scope
- [[schema]] — Seitentypen
- [[log]] — Arbeitsprotokoll

## Entscheidungen
- [[decisions/tech-stack-electron]] — Electron+TS+Agent-SDK; Wechselkriterien zu Tauri
- [[decisions/integration-max-abo]] — Max-Abo-Login statt API-Key; Fallback CLI-Stream-JSON
- [[decisions/cross-platform-ein-codebase]] — ein Repo Win+CachyOS; `platform.ts` einzige OS-Weiche
- [[decisions/ui-framework-react]] — React im Renderer (Wechselkriterium zu Svelte)
- [[decisions/dependency-audit-deferral]] — npm-audit vorerst nicht fixen; vor Release/M7
- [[decisions/design-richtung-vier-themes]] — 4 Themes umschaltbar; Token-Blaupause
- [[decisions/charakter-assets-nach-training]] — echte Figur erst nach M6 (trainierter Agent)
- [[decisions/training-xp-konzept]] — Score+Judge (Doer≠Judge); Level rollend; Inflations-Schutz
- [[decisions/gehirn-architektur]] — zweischichtig (Selbst+Projekt), Retrieval statt Voll-Dump, G1–G5
- [[decisions/self-steering-gui-endstate]] — End-Vision; „Autonomie nie höher als das Netz"
- [[decisions/custom-gate-fremd-projekte]] — Gate-Befehl pro Fremd-Projekt (npm hat Vorrang, opt-in)
- [[decisions/g5-auto-loop-scheduler]] — G5 Auto-Loop+Scheduler; struktur. kein Auto-Merge; GUI-self-scoped
- [[decisions/phase4-cockpit-reife-universelles-gehirn]] — Moat = kompoundierendes Gedächtnis
- [[decisions/cockpit-daily-driver]] — täglich nutzbar; P1 Multi-Turn→P2 Bash→P3 Diff→P4 Packaging
- [[decisions/zwei-agenten-cross-check]] — Chat A→B→Synthese read-only; 2 Figuren; Mehr-Runden; Faktencheck
- [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] — Nutzung=Sensor, Mensch=Judge, Netz=Governor
- [[decisions/area-sharding-aufgeschoben]] — Sharding vertagt (Kappung reicht); Trigger=Sensor → erst Query-Router
- [[decisions/chat-skills-scoping]] — Skills im Chat: opt-in-Allowlist (kein 'all'), Skill-Tool prompt-frei, Aktionen gated

## Lessons Learned
<!-- area-getaggt; Haken = Stichwort, Detail in der Seite (Read). -->
- [[lessons/startfaehigkeit-erzwingen-precommit-prestart]] — infra · pre-commit verify&&build + prestart=build
- [[lessons/agent-import-ohne-paket-crasht-dev-start]] — infra · Import ohne npm install → Vite-Crash; zoom≠1 bricht PW
- [[lessons/selbst-diagnose-passiv-beobachtbar]] — engine · Invarianten als read-only Dauer-Metrik `brain:health`
- [[lessons/slugify-kollision-stiller-clobber]] — engine · slugify+Write ohne Guard = stiller Clobber; resolveNonClobberRel
- [[lessons/schreibende-kappung-size-neutral]] — engine · Promote size-neutral; Verdrängtes archivieren
- [[lessons/css-token-existenz-pruefen-nicht-verwendung]] — ui · Token-Existenz an der DEFINITION prüfen
- [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] — engine · `measure`-MCP misst Behauptungen am Code
- [[lessons/cross-check-fand-eigenen-moat-bug]] — engine · MEILENSTEIN: Cross-Check fand Retrieval-Bug (blinder slice)
- [[lessons/diversitaet-vs-denkleistung-debatte]] — engine · Persona-Diversität > Modell-Mix
- [[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]] — engine · 1 Schiedsrichter-Runde; Term. an Konvergenz
- [[lessons/crosscheck-praemisse-zuerst-falsifizieren]] — engine · Prämisse früh am Code falsifizieren + Frame-Diversität
- [[lessons/crosscheck-uebergabe-an-einzelagent]] — engine · Verlauf ≠ Modell-Gedächtnis; `buildCrossCheckHandoff`
- [[lessons/sprecher-filter-braucht-getaggtes-idle]] — engine · Event-Filter braucht getaggtes Idle; Stop-Sequenz prüfen
- [[lessons/vault-doku-nicht-niedrigrisiko-automerge]] — engine · Vault = kompoundierendes Gedächtnis → nie auto-mergen
- [[lessons/electron-run-as-node-vscode]] — infra · Start-Crash durch ELECTRON_RUN_AS_NODE (VSCode-Terminal)
- [[lessons/git-commit-message-powershell]] — infra · PowerShell: `git commit -F` statt `-m`
- [[lessons/agent-sdk-integration]] — engine · Agent SDK: ESM-only dyn. import(), Max-Abo, Streaming
- [[lessons/stop-abort-responsiveness]] — engine · „Stop" sofort wirken (UI vom SDK-Abbruch entkoppeln)
- [[lessons/tool-events-dontask-nonblocking]] — engine · Tools ohne Permission-UI (`dontAsk` + read-only)
- [[lessons/permission-flow-canusetool]] — engine · `canUseTool` (String-Prompt!), Modus pro Query
- [[lessons/node-pty-electron-windows-build]] — infra · node-pty/Electron31/Win: Spectre, C++20, patch-package
- [[lessons/pty-lifecycle-strictmode-race]] — engine · Terminal-Race: StrictMode-Doppel-Mount → `kill`→invoke (FIFO)
- [[lessons/design-tokens-theme-system]] — ui · Theme über CSS-Tokens (Geometrie-Tokens konstant = Layout-Gate)
- [[lessons/gui-gate-screenshot-automation-windows]] — infra · UI-Gates per PowerShell/Win32 screenshotten
- [[lessons/tool-gating-via-tools-not-canusetool]] — engine · Tools sperren über `tools`-Allowlist (nicht in bypass)
- [[lessons/claude-config-katalog-lesen]] — engine · ~/.claude + Projekt-.claude lesen; FS-Parser testbar
- [[lessons/debounced-autosave-flush-unmount]] — ui · Autosave bei Eingabe + Flush bei Unmount; Laden ≠ Änderung
- [[lessons/vault-viewer-electron-sicherheit]] — engine · FS-Lesen path-traversal-sicher; markdown html:false
- [[lessons/cjs-main-esm-dep-startfehler]] — infra · ESM-Dep im CJS-Main → ERR_REQUIRE_ESM; App-Start testen
- [[lessons/raf-loop-stale-closure-react]] — ui · rAF/Interval-useEffect: Wert in Deps/Ref, sonst friert Animation
- [[lessons/inline-diff-am-schreibmoment]] — ui · Edit/Write als Inline-Diff + Live-Panel via Mirror-Refs; `diffmodel.ts`
- [[lessons/selfsteer-progressive-disclosure]] — ui · Config in „⚙ Erweitert" gefaltet; ui-verify Disclosure-Muster
- [[lessons/reducer-rein-aber-event-sequenz-bricht]] — engine · reiner Reducer grün ≠ Live-Sequenz korrekt → Sequenz testen
- [[lessons/aseprite-add-frame-kopiert-cel]] — art · Aseprite `add_frame` kopiert Cel → Frames vorher leeren
- [[lessons/training-loop-v1-aseprite-meister]] — training · Trainings-Loop v1; Doer≠Judge; Level sank ehrlich
- [[lessons/aseprite-agent-ceiling-und-methodik]] — art · Hand-Pixel-Ceiling; Selbst-Judge inflationiert → PixelLab
- [[lessons/mcp-server-projekt-einrichten]] — infra · lokalen MCP via `.mcp.json` (uv sync, voller Pfad)
- [[lessons/pixellab-rest-szene-elemente]] — art · PixelLab REST (`pixflux`) wenn MCP fehlt; Elemente einzeln
- [[lessons/selfsteer-restart-dev-weisser-screen]] — infra · `app.relaunch()` weißt im Dev → `isPackaged`-Weiche
- [[lessons/training-backend-runner-nicht-chat-agent]] — engine · schwere Orchestrierung als Main-Pipeline (Doer≠Judge)
- [[lessons/leitplanke-als-code-nicht-prompt]] — engine · „versprochen ≠ erzwungen": Leitplanke als getesteter Code
- [[lessons/ci-workflow-scope-push]] — infra · `.github/workflows/*`-Push braucht `workflow`-Token-Scope
- [[lessons/in-process-mcp-chat-faehigkeiten]] — engine · Chat-Fähigkeiten via in-process-MCP; Anhänge als Pfad
- [[lessons/index-first-dashboard-kontext]] — engine · 7.7 Index-First: `composeBrainContext` hängt Index an die Anfrage
- [[lessons/chat-markdown-rendering]] — ui · Chat rendert Markdown (html:false); Dev-HMR braucht Ctrl+R
- [[lessons/auto-writeback-gehirn]] — engine · 7.8 Auto-Write-back → Stub nach `vault/daily/`
- [[lessons/chat-sessions-multiturn-persistenz]] — engine · 7.10 Multi-Turn via SDK `session_id`→resume; Mirror-Refs
- [[lessons/bash-werkzeug-im-chat]] — engine · 7.11 Bash-Toggle (default aus, gated)
- [[lessons/bash-session-allowlist-metazeichen]] — engine · „immer erlauben": nur 1. Token + keine Shell-Metazeichen
- [[lessons/stale-resume-selbstheilung]] — engine · verwaiste resume-id → einmal frisch senden statt erroren; Commands ≠ Skills
- [[lessons/canusetool-nicht-alleinige-permission-instanz]] — engine · Engine-Settings-allow umgeht canUseTool → settingSources:[] + deny via Flag-Layer
- [[lessons/diff-ansicht-chat-edits]] — engine · 7.12 Änderungen-Panel + Diff + per-Datei zurücknehmen; `gitwork.ts`
- [[lessons/resizeobserver-ref-conditional-mount]] — ui · ResizeObserver: Ref erst nach Async = hängt nie → immer rendern
- [[lessons/persistenz-whitelist-neues-feld]] — engine · 7.30a neues persistiertes Feld MIT in Whitelist + Round-Trip-Test
- [[lessons/slot-aufteilen-konsumenten-pruefen]] — engine · Slot aufteilen → ALLE Konsumenten umverdrahten; synchroner begin
- [[lessons/test-darf-nicht-von-ambient-env-abhaengen]] — infra · Test las `process.env` → env in beforeEach sichern
- [[lessons/figuren-konsistent-pixellab]] — art · neue Figur via `create_character_state` branchen
- [[lessons/eval-suite-haerten-autonomie-netz]] — infra · Eval härten = Netz für Autonomie; Bruch-Probe Exit 1
- [[lessons/headless-recap-nachtlaeufe-deterministisch]] — engine · Normalisierung so tief wie der Konsument liest
- [[lessons/selfsteer-batch-treiber-dauertest]] — infra · Batch-Treiber (no-apply) gegen Ziel-Liste; Budget=Decke
- [[lessons/builder-verifiziert-via-gate-tool-kein-shell]] — engine · FP.3 Builder = gegatetes `run_gate` statt Bash
- [[lessons/builder-exec-stufe1-run-probe]] — engine · Builder-Exec 1: `run_probe` (read-only) prüft NEUES Verhalten
- [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] — engine · Fremd-Projekte: Diagnose ja, Shell/Gate nein
- [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] — engine · Gate grün ≠ Neues korrekt; Reviewer+Probe
- [[lessons/selfsteer-reviewer-grund-nicht-persistiert]] — engine · Reviewer-FAIL-Grund persistiert (`reviewNote`)
- [[lessons/auto-loop-ist-gui-self-scoped]] — engine · G5 Auto-Loop GUI-self-scoped (Fremd→DONE); manuelle Modi global
- [[lessons/mission-ledger-anti-amnesie]] — engine · Mission-Ledger je Repo speist priorDone (Hinweis, nicht Wahrheit)
- [[lessons/mission-review-queue-branch-apply]] — engine · Review-Queue + worktree-loser `applyBranch`; CLI↔Loop-Symmetrie
- [[lessons/event-injektion-visual-demo]] — infra · event-getriebene UI beweisen via `_electron` + webContents.send
- [[lessons/headless-apply-zweite-engstelle]] — engine · Leitplanken an der EINEN Engstelle (`applyChange`)
- [[lessons/vorschlags-modus-advisory-decider]] — engine · Decider als read-only Berater (Mensch entscheidet)
- [[lessons/eval-suite-als-gate-schritt]] — infra · UI-Eval als opt-in `gate:eval`; exit1→Gate rot
- [[lessons/self-steering-fremd-projekte]] — engine · Self-Steering auf jedes Projekt (`targetRepo`, Gate aus package.json)
- [[lessons/windows-ci-8punkt3-tmpdir-vs-git]] — infra · CI rot: git-Langname vs 8.3-Kurzname; beide über git vergleichen
- [[lessons/selfsteer-isclean-untracked]] — engine · `isClean` zählte untracked → `--untracked-files=no`
- [[lessons/auto-lesson-vorschlag-ui]] — ui · Chat-Button → editierbare Lesson-Kandidaten ins Gehirn
- [[lessons/lernen-aus-fails-stub]] — engine · gescheiterte Läufe → Fehler-Stub; Erfolg UND Misserfolg
- [[lessons/auto-friction-error-only-push]] — engine · Friction: Push aus dem error-Event (nur error, dumm, dedup)
- [[lessons/self-edit-affordance-restart-vs-reload]] — engine · Apply: „Neustart nötig" vs. „Ctrl+R"; restartNeeded nie in done
- [[lessons/runtime-jank-async-execfile]] — engine · spawnSync → async execFile+Signal; Supersede-Guard
- [[lessons/permission-gate-schreibend-extern-prompten]] — engine · schreibend/extern hinter Prompt; classifyInProcessTool
- [[lessons/factory-naht-hermetischer-test]] — engine · createXMcp-Naht hermetisch testen (IDs vs *_TOOL_IDS)
- [[lessons/chatview-render-pfad-memo]] — ui · React.memo+useMemo(md.render); Referenz-/Prop-Stabilität
- [[lessons/chat-syntax-highlighting]] — ui · Code-Blöcke mit hljs + Copy/Label; --hl-* Light/Dark-Tokens; XSS escapen
- [[lessons/auto-scroll-guard]] — ui · `shouldStickToBottom` + atBottomRef im onScroll (nicht im Effekt); 3 Resets
- [[lessons/fehler-retry-erneut-senden]] — ui · „⟳ Erneut senden" bei error; handleSend(overridePrompt?)
- [[lessons/tab-registry-keep-alive]] — ui · Tab-Registry + lazy Keep-alive + display:contents + Ctrl+1..0
- [[lessons/decider-map-only-autonomous-audience]] — engine · Decider: Karte map-only, keine Read-Einladung (audience)
- [[lessons/brain-health-injizierte-summe]] — engine · misst die pro Anfrage injizierte SUMME (Sensor, kein Cap)
- [[lessons/merke-global-mcp-schreibtool]] — engine · merke_global + recall (Lese-Hälfte); Reserved-Name „index"
- [[lessons/memory-gestuetzter-reviewer]] — engine · Reviewer bekommt Lessons-Karten; Decider jetzt KARTE map-only (s.o.)
- [[lessons/globales-gehirn-schichten]] — engine · globales Gehirn als 3. Lage; `composeBrainContext` auf `BrainLayer[]`
- [[lessons/pro-projekt-gehirn-cwd]] — engine · Projekt-Index folgt cwd (`resolveProjectBrain`)
- [[lessons/agent-native-ui-verify-playwright]] — infra · data-verify + ui-verify.mjs an echter App; ehrlich (Exit 1)
- [[lessons/visuelle-selbstverifikation-screenshot]] — infra · ui-shot.mjs: Tab-Screenshots (Fundament fürs „Sehen")
- [[lessons/audit-trail-perstep-aufklappbar]] — engine · Audit-Trail (`perStep`/SHAs); diff VOR discard lesen
- [[lessons/echtes-rollback-merge-abort-revert]] — engine · git-sicher: `merge --abort`; Rollback `revert -m 1`
- [[lessons/selfsteer-zustandsautomat]] — engine · reiner Reducer `steerTransition`; schließt Worktree-Leak
- [[lessons/selfsteer-loop-logik-extrahiert]] — engine · Loops → reine Funktionen; sammeln, dann EINE Entscheidung
- [[lessons/packaging-electron-builder]] — infra · electron-builder Win; Kernfix `asar: false` (SDK spawnt claude.exe)

## Entities
- [[entities/app-claude-gui-pixel]] — general · die App selbst (Tabs/Systeme/Konventionen)
- [[entities/aseprite-meister]] — art · Agent für Aseprite-MCP-Pixel-Art
- [[entities/pixellab-meister]] — art · Agent für PixelLab (MCP + REST-Fallback)

## Concepts
- [[concepts/agent-event-mapping]] — ein Eventstrom speist Chat, Charaktere, Status
- [[concepts/xp-training-loop]] — Training/XP: Eval-Schleife, ehrliche Grenzen, Inflations-Schutz
- [[concepts/debatten-prompt-datenprojekte]] — Vorlage: 3-Phasen-Recherche-Debatte für Datenprojekte (Leakage/OOS)

## Daily Notes
<!-- nur kuratierte Handover-Notizen; Auto-Stubs in daily/ sind Promotions-Kandidaten (📥) -->
- [[daily/2026-06-24]] — 7 Cross-Check-Hebel + /dream-Pflege; Sharding aufgeschoben; Dashboard-Vollausbau als Meilenstein
- [[daily/2026-06-21]] — Cross-Check gehärtet, Index-Fix, Rückkanal (Transducer/Promotion/Gesundheit)
- [[daily/2026-06-20]] — G5-Endausbau komplett (Scheduler live) + Custom-Gate + Stufe 2 FP.1–FP.8
- [[daily/2026-06-17]] — Phase 4 Block C+D („großer Tag"); Nachtrag 7.30/7.31a
- [[daily/2026-06-15]] — Audits → `Verbesserungen.md`; Selbst-Verbesserung Phase 1; PLAN M7/M8
- [[daily/2026-06-14]] — M5 fertig; PixelLab-Hintergrund; 3.x-Feintuning; Gehirn-Recherche G1/G2

## Sources
- [[sources/anthropic-cwc-talks]] — engine · Memory Store=vault, Dreaming=/dream, Progressive Disclosure
- [[sources/llm-wiki]] — engine · Hauptvorbild Gehirn (Karpathy-Wiki, raw→wiki→schema, Retrieval+Graph)
- [[sources/ecc-agent-os]] — engine · geschichtetes Wissen (Rules/Instincts/Skills/Agents)
- [[sources/obsidian-zweites-gehirn-video]] — engine · PARA-Vault, Daily Notes, „merk-dir", Graph
- [[sources/pixellab-api-reference]] — Gehirn des `pixellab-meister`: PixelLab-Referenz (REST+MCP)
- [[sources/pi-emote]] — Vorbild Pixel-Charakter auf Agent-Events
- [[sources/hermes-agent]] — Vorbild Agent-Desktop (Skills, Delegation, Sandboxing)
- [[sources/stil-referenzen]] — Typo-, Farb- und Charakter-Referenzen des Users
