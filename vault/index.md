# Index — Claude GUI Pixel

Einstiegspunkt in den Vault — **Karte, nicht Inhalt**: Slug + kurzer Haken; Detail in der jeweiligen Seite
(Read). Kompakt halten (`/dream`), sonst greift die Kappung in `composeBrainContext`.

## Start
- [[purpose]] — Ziel & Scope
- [[schema]] — Seitentypen
- [[log]] — Arbeitsprotokoll

## Entscheidungen
- [[decisions/tech-stack-electron]] — Electron+TS+Agent-SDK; Wechselkriterien zu Tauri
- [[decisions/integration-max-abo]] — Max-Abo-Login statt API-Key; Fallback CLI-Stream-JSON
- [[decisions/cross-platform-ein-codebase]] — ein Repo Win+CachyOS; `platform.ts` einzige OS-Weiche
- [[decisions/ui-framework-react]] — React im Renderer (Wechselkriterium zu Svelte)
- [[decisions/dependency-audit-deferral]] — npm-audit (Dev-Tooling) vorerst nicht fixen; Upgrade vor Release/M7
- [[decisions/design-richtung-vier-themes]] — 4 Design-Richtungen als umschaltbare Themes; Token-Blaupause
- [[decisions/charakter-assets-nach-training]] — echte Charakter-Figur/Sprechblasen erst nach M6 (trainierter Agent)
- [[decisions/training-xp-konzept]] — Score objektiv + Judge (Doer≠Judge); Level rollend (kann sinken); Inflations-Schutz
- [[decisions/gehirn-architektur]] — zweischichtig (Selbst+Projekt), Markdown+Wikilinks, **Retrieval statt Voll-Dump**, Roadmap G1–G5
- [[decisions/self-steering-gui-endstate]] — End-Vision: sich selbst verbessernde GUI; „Autonomie nie höher als das Netz"
- [[decisions/custom-gate-fremd-projekte]] — pro Fremd-Projekt konfigurierbarer Gate-Befehl (`runGate`, npm hat Vorrang, opt-in)
- [[decisions/g5-auto-loop-scheduler]] — G5: Auto-Loop+Scheduler, **strukturell kein Auto-Merge**, live, GUI-self-scoped
- [[decisions/phase4-cockpit-reife-universelles-gehirn]] — Phase 4: universelles Werkzeug; Moat = kompoundierendes Gedächtnis + sicherer Selbstumbau
- [[decisions/cockpit-daily-driver]] — 7.9: täglich nutzbar wie VSCode+CC; P1 Multi-Turn→P2 Bash→P3 Diff→P4 Packaging
- [[decisions/zwei-agenten-cross-check]] — opt-in Chat A→B→Synthese read-only (Doer≠Judge); 2 Figuren; Mehr-Runden-Debatte; Adaptive Abschluss-Runde; Diversität A≠B (Personas+Modell/Sprecher); Faktencheck-Schiedsrichter + measure-Tool
- [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] — **größter Hebel** (2026-06-21): Rückkanal realer Nutzung → Netz & Gehirn. Nutzung=Sensor, Mensch=Judge (exogen, bricht Goodhart), Netz=Governor. (1) Transducer „⚠ Reibung" → vault/friction/ (dumm, kein LLM, erzwungen) ✓ (2) echte Aufgabe hier statt VSCode (3) Mensch gießt ins Netz (4) Promotions-Loop (Gehirn-Seite, Step 2) (5) Rollback danach

## Lessons Learned
<!-- area: ui|engine|art|training|infra|general -->
- [[lessons/startfaehigkeit-erzwingen-precommit-prestart]] — infra · Startfähigkeit als CODE erzwingen (nicht Lesson): `.githooks/pre-commit` = `verify && build` (kaputter Code kommt nie in Commit/Backup) + `prestart/predev` = `build` (Resolve-Fehler scheitert vor dem Fenster). Aktivierung via `prepare`=`core.hooksPath` (auto, cross-machine, kein husky). **`verify` allein fängt CSS-Resolve nicht → `build` muss dabei sein.** Repo geschützt, laufende Sitzung weiter via `git stash`
- [[lessons/agent-import-ohne-paket-crasht-dev-start]] — infra · Agent-Import (`@fontsource/inter`) ohne `npm install` → Vite-Overlay-Crash bei JEDEM Dev-Start (verify hätt's gefangen, Dev nicht). Regeln: neuer Paket-Import → install + Start-Smoke; ungenutzte `setX` = Picker fehlt (fertig verdrahten); CSS `zoom≠1` bricht Playwright-Klick-Koordinaten (ui-verify nie bei zoom≠1 klicken)
- [[lessons/selbst-diagnose-passiv-beobachtbar]] — engine · Selbst-Diagnose darf nicht vom aktiven Cross-Check abhängen → die gefundenen Invarianten als **read-only Dauer-Metrik** beobachtbar machen (`brain:health`/`computeBrainHealth`, dumm): Trunkierungsdruck, lügende Verweise, verwaiste Seiten — Projekt + global, im Gehirn-Tab (🩺). „Beobachten ist billiger als diagnostizieren"; das Netz vor mehr Autonomie
- [[lessons/slugify-kollision-stiller-clobber]] — engine · **2. Cross-Check-Selbstdiagnose**: `slugify`-48-Kappung + ungeguardeter Write → zwei verschiedene Titel, gleicher Slug = stiller, irreversibler Body-Clobber, Index behält alten Hook (lügt über die Datei). Fix `resolveNonClobberRel` (titel-basiert: gleicher Titel=Update, fremder=Suffix) an **ALLEN 3** Schreibpfaden (writeGlobalLesson/promote:apply/lessonsSave). Netze blind: Gate (Fall nie konstruiert), Reviewer (kein Diff), Faktencheck (Existenz/Bytes bleiben wahr). Frühsymptom: Hook ≠ H1
- [[lessons/schreibende-kappung-size-neutral]] — engine · **Promotions-Loop**: Lesen darf hart aufs Cap kappen (nicht-destruktive Kopie), **Schreiben löscht permanent** → schreibende Kappung muss **size-neutral** sein (`promoteBudget=max(cap,len)`, nur ~1 rollt nach), sonst köpft der 1. Promote den über-vollen Index (~25 Zeilen weg). Verdrängtes archivieren (`index-evicted.md`); Aufräumen = `/dream`. Test mit echtem Vorzustand, nicht frisch konstruiert
- [[lessons/css-token-existenz-pruefen-nicht-verwendung]] — ui · `--c-orange` existiert NICHT; Token-Existenz an der DEFINITION prüfen (`grep '--c-x:' tokens.css`), nicht an Verwendungen. `verify`/`test:ui` fangen undefinierte CSS-Tokens NICHT → nur der Reviewer/visuelle Check. „Gate grün" ≠ Tokens korrekt
- [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] — engine · Debatten-Agenten prüfen sich per **Argument**, nicht **Messung** (shell-frei) → empirische Fehler. Fix: read-only `measure`-MCP (file_stats/list_dir) + **Faktencheck-Turn** (Sprecher `check`) vor der Synthese, der tragende Behauptungen am Code/FS misst (HÄLT/FALSCH). „Ein Schiedsrichter, der nicht messen darf, ist nur ein weiterer Argumentierer"; neues MCP überall verdrahten (Katalog UND Schalter)
- [[lessons/cross-check-fand-eigenen-moat-bug]] — engine · **MEILENSTEIN**: Cross-Check fand realen Retrieval-Bug (blinder `slice` warf ~60% Index weg); System self-diagnostiziert; Fix `capIndexToBudget`
- [[lessons/diversitaet-vs-denkleistung-debatte]] — engine · Persona-Diversität > Modell-Mix (schwaches Modell = Flaschenhals); beide aufs stärkste Modell + komplementäre Linsen
- [[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]] — engine · letzte Runde am gefährlichsten; Schiedsrichter→1 gezielte Runde auf offene Punkte; Terminierung an Konvergenz, nicht Zähler
- [[lessons/sprecher-filter-braucht-getaggtes-idle]] — engine · Event-Filter hebelt ungetaggten Reset (`aborted`) aus → Figur hängt; getaggtes Idle nachsenden, Stop-Sequenz prüfen
- [[lessons/vault-doku-nicht-niedrigrisiko-automerge]] — engine · Vault = kompoundierendes Gedächtnis → **nie auto-mergen**; Risiko-Zonen architektur-bewusst, nicht „Code vs. Text"
- [[lessons/electron-run-as-node-vscode]] — infra · electron-vite-Start-Crash durch ELECTRON_RUN_AS_NODE (VSCode-Terminal)
- [[lessons/git-commit-message-powershell]] — infra · PowerShell: Commit-Message per `git commit -F` statt `-m`
- [[lessons/agent-sdk-integration]] — engine · Agent SDK in Electron: ESM-only via dyn. import(), Max-Abo, Streaming
- [[lessons/stop-abort-responsiveness]] — engine · „Stop" sofort wirken lassen (UI vom SDK-Abbruch entkoppeln)
- [[lessons/tool-events-dontask-nonblocking]] — engine · Tools ohne Permission-UI aktivieren (`dontAsk` + read-only allowedTools)
- [[lessons/permission-flow-canusetool]] — engine · `canUseTool` (mit String-Prompt!), Modus pro Query, Write-Read-Regel, plan-Macke
- [[lessons/node-pty-electron-windows-build]] — infra · node-pty unter Electron 31/Win: winpty/node-gyp12, Spectre, C++20, patch-package
- [[lessons/pty-lifecycle-strictmode-race]] — engine · Terminal tot: StrictMode-Doppel-Mount + Kanal-Race → `kill`→invoke (FIFO)
- [[lessons/design-tokens-theme-system]] — ui · Theme über CSS-Tokens (4×Dark/Light; Geometrie-Tokens konstant = Layout-Gate)
- [[lessons/gui-gate-screenshot-automation-windows]] — infra · UI-Gates: Electron-Fenster per PowerShell/Win32 screenshotten + Klick/SendKeys
- [[lessons/tool-gating-via-tools-not-canusetool]] — engine · Tools sperren über `tools`-Allowlist (canUseTool greift nicht in acceptEdits/bypass)
- [[lessons/claude-config-katalog-lesen]] — engine · ~/.claude + Projekt-.claude lesen (agents=*.md, skills=<dir>/SKILL.md); FS-Parser testbar
- [[lessons/debounced-autosave-flush-unmount]] — ui · Autosave nur bei Eingabe + Flush bei Unmount; Laden ≠ Änderung
- [[lessons/vault-viewer-electron-sicherheit]] — engine · FS-Lesen aus Renderer path-traversal-sicher; will-navigate+openExternal; markdown html:false
- [[lessons/cjs-main-esm-dep-startfehler]] — infra · ESM-only-Dep im CJS-Main → ERR_REQUIRE_ESM; verify grün trügt → Main per App-Start testen
- [[lessons/raf-loop-stale-closure-react]] — ui · rAF/Interval in useEffect: Wert in Deps/Ref, sonst friert Animation im Erstwert
- [[lessons/reducer-rein-aber-event-sequenz-bricht]] — engine · reiner Reducer grün, aber Live-Event-Sequenz bricht ihn → Sequenz-Logik testen
- [[lessons/aseprite-add-frame-kopiert-cel]] — art · Aseprite `add_frame` kopiert aktiven Cel → Icons auf EIN Canvas oder Frames leeren
- [[lessons/training-loop-v1-aseprite-meister]] — training · Trainings-Loop v1; Doer≠Judge + Rubrik; Level sank ehrlich L3→L2
- [[lessons/aseprite-agent-ceiling-und-methodik]] — art · Hand-Pixel-Ceiling ~56–69; Selbst-Judge inflationiert (74 vs 56) → Profi via PixelLab/Mensch
- [[lessons/mcp-server-projekt-einrichten]] — infra · lokalen MCP projekt-scoped via `.mcp.json` (uv sync, voller Pfad, Reload); Auto-Mode blockt Token
- [[lessons/pixellab-rest-szene-elemente]] — art · PixelLab REST (`pixflux`) wenn MCP fehlt; `no_background` nur Einzel-Objekte → selbst komponieren
- [[lessons/selfsteer-restart-dev-weisser-screen]] — infra · `app.relaunch()` macht im Dev weißen Screen → `isPackaged`-Weiche (Prod relaunch, Dev reload)
- [[lessons/training-backend-runner-nicht-chat-agent]] — engine · schwere Orchestrierung als Main-Pipeline (Doer≠Judge=2 runQuery, API im Main, Live via progress.json)
- [[lessons/leitplanke-als-code-nicht-prompt]] — engine · „versprochen ≠ erzwungen": Leitplanke als getesteter Code; Audit-Befunde am Code verifizieren
- [[lessons/ci-workflow-scope-push]] — infra · `.github/workflows/*`-Push braucht `workflow`-Token-Scope (PAT), sonst Reject
- [[lessons/in-process-mcp-chat-faehigkeiten]] — engine · Chat-Fähigkeiten via in-process-MCP (Handler im Main, `mcp__*` auto-allow); Anhänge als Pfad-Ref
- [[lessons/index-first-dashboard-kontext]] — engine · 7.7 Index-First: `composeBrainContext` hängt `vault/index.md` an Dashboard-Anfrage; live bestätigt
- [[lessons/chat-markdown-rendering]] — ui · Chat rendert Markdown (markdown-it, html:false); Gotcha: Dev-HMR braucht Ctrl+R
- [[lessons/auto-writeback-gehirn]] — engine · 7.8 Auto-Write-back: Self-Steering/Training → Stub nach `vault/daily/`; Main-Änderung braucht Neustart
- [[lessons/chat-sessions-multiturn-persistenz]] — engine · 7.10 Multi-Turn+Persistenz via SDK `session_id`→resume; `sessions.ts`; Refs gegen Stale-Closure
- [[lessons/bash-werkzeug-im-chat]] — engine · 7.11 Bash-Toggle (default aus, gated, zeigt Befehl); Shell NUR im prompted Chat, nie autonom
- [[lessons/diff-ansicht-chat-edits]] — engine · 7.12 Änderungen-Panel (git status) + Diff + per-Datei zurücknehmen; `gitwork.ts`
- [[lessons/resizeobserver-ref-conditional-mount]] — ui · ResizeObserver hängt nie an wenn Ref-Element erst nach Async kommt → Container immer rendern
- [[lessons/persistenz-whitelist-neues-feld]] — engine · 7.30a neues persistiertes Feld MIT in Whitelist-Parser, sonst lautlos weg; Round-Trip-Test Pflicht
- [[lessons/slot-aufteilen-konsumenten-pruefen]] — engine · 7.29 geteilten Slot aufteilen → ALLE Konsumenten umverdrahten; synchroner `begin` vor await
- [[lessons/test-darf-nicht-von-ambient-env-abhaengen]] — infra · Test las `process.env` → rot mit Key; env in beforeEach sichern/löschen; Self-Steering fixte autonom
- [[lessons/figuren-konsistent-pixellab]] — art · neue Figur via `create_character_state` von bestehender branchen (erbt Stil); 5 Seeds→7 Animationen
- [[lessons/eval-suite-haerten-autonomie-netz]] — infra · 7.32a Eval härten = Netz für Autonomie; Nav „Inhalt rendert" statt „Tab-Flip"; Bruch-Probe Exit 1
- [[lessons/headless-recap-nachtlaeufe-deterministisch]] — engine · 7.27c Nachtläufe lesbar; defensive Normalisierung so tief wie der Konsument liest
- [[lessons/selfsteer-batch-treiber-dauertest]] — infra · Batch-Treiber (no-apply) gegen Ziel-Liste; 0 Crashes, 3× ehrlich „nichts zu tun"; Budget=Decke
- [[lessons/builder-verifiziert-via-gate-tool-kein-shell]] — engine · FP.3 Builder-Ausführung = EIN gegatetes `run_gate` (Closure-fix) statt Bash; „enger als Bash"
- [[lessons/builder-exec-stufe1-run-probe]] — engine · Builder-Exec Stufe 1: `run_probe` (read-only, pro Repo) prüft NEUES Verhalten; auch im Mehrschritt-Loop
- [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] — engine · Fremd-Projekte: kann Diagnose/Edits, nicht Shell/Gate; Loop-Falle reiner Diagnose-Schritt→stoppt
- [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] — engine · Gate grün ≠ Neues korrekt (ruft die neue Funktion nicht auf); Reviewer + Eigen-Probe nötig
- [[lessons/selfsteer-reviewer-grund-nicht-persistiert]] — engine · Reviewer-FAIL-Grund persistiert (`reviewNote`); von der GUI selbst umgesetzt
- [[lessons/auto-loop-ist-gui-self-scoped]] — engine · G5 Auto-Loop ist GUI-self-scoped (Fremd→DONE korrekt); manuelle Modi gegen jedes Projekt
- [[lessons/event-injektion-visual-demo]] — infra · event-getriebene UI beweisen via Playwright `_electron` + webContents.send (kein Login/LLM)
- [[lessons/headless-apply-zweite-engstelle]] — engine · 7.25b jeder Apply-Eingang dieselben Leitplanken; an die EINE Engstelle (`applyChange`)
- [[lessons/vorschlags-modus-advisory-decider]] — engine · 7.25 Decider als read-only Berater (füllt nur Feld, Mensch entscheidet); „nichts erfinden"
- [[lessons/eval-suite-als-gate-schritt]] — infra · 7.24 UI-Eval als opt-in `gate:eval`; Ehrlichkeits-Kette exit1→Gate rot→main unberührt
- [[lessons/self-steering-fremd-projekte]] — engine · 7.23 Self-Steering auf jedes Projekt (`targetRepo`, Basis-Branch param, Gate aus package.json)
- [[lessons/windows-ci-8punkt3-tmpdir-vs-git]] — infra · CI rot: git-Langname vs 8.3-Kurzname; beide über git vergleichen; CI nach Push prüfen
- [[lessons/selfsteer-isclean-untracked]] — engine · `isClean` zählte untracked → Auto-Stub blockte Lauf; `--untracked-files=no`
- [[lessons/auto-lesson-vorschlag-ui]] — ui · 7.22c Chat-Button → LLM-Extraktion → editierbare Lesson-Kandidaten ins Gehirn; pfad-sicher
- [[lessons/lernen-aus-fails-stub]] — engine · 7.22b gescheiterte Läufe → Fehler-Stub (`buildFailNote`); Erfolg UND Misserfolg protokollieren
- [[lessons/merke-global-mcp-schreibtool]] — engine · 7.22 `merke_global` schreibt globale Lessons; Reviewer fing Datenverlust (Slug „index"); Reserved-Name prüfen
- [[lessons/memory-gestuetzter-reviewer]] — engine · 7.21 Reviewer bekommt Lessons-Karten + prüft Diff gegen vergangene Fehler (FAIL mit Slug)
- [[lessons/globales-gehirn-schichten]] — engine · 7.20 globales Gehirn als 3. Lage (immer injiziert); `composeBrainContext` auf `BrainLayer[]`
- [[lessons/pro-projekt-gehirn-cwd]] — engine · 7.19 Projekt-Index folgt cwd (`resolveProjectBrain`); Selbst-Kern immer; Fremd ohne Vault kriegt nicht GUI-Gehirn
- [[lessons/agent-native-ui-verify-playwright]] — infra · 7.18 `data-verify` + `ui-verify.mjs` startet echte App (Playwright `_electron`), headless, ehrlich (Exit 1)
- [[lessons/audit-trail-perstep-aufklappbar]] — engine · 7.17 Audit-Trail (`perStep`/SHAs/`diffSnapshot`); diff VOR discard lesen; `clampSnapshot`
- [[lessons/echtes-rollback-merge-abort-revert]] — engine · 7.16 Self-Apply git-sicher: main makellos (Worktree-zuerst + `merge --abort`); Rollback `revert -m 1`
- [[lessons/selfsteer-zustandsautomat]] — engine · 7.15 reiner Reducer `steerTransition` (idle/running/awaiting/applying); schließt Worktree-Leak
- [[lessons/selfsteer-loop-logik-extrahiert]] — engine · 7.14 Loops → 5 reine Funktionen; Seiteneffekte sammeln, dann EINE reine Entscheidung
- [[lessons/packaging-electron-builder]] — infra · 7.13 electron-builder Win portable+NSIS; Kernfix `asar: false` (SDK spawnt claude.exe)

## Entities
- [[entities/app-claude-gui-pixel]] — general · die App selbst (Tabs/Systeme/Konventionen) — Keim des Selbst-Gehirns
- [[entities/aseprite-meister]] — art · Agent für Aseprite-MCP-Pixel-Art
- [[entities/pixellab-meister]] — art · Agent für PixelLab (MCP + REST-Fallback)

## Concepts
- [[concepts/agent-event-mapping]] — ein Eventstrom speist Chat, Charaktere, Status
- [[concepts/xp-training-loop]] — Training/XP: Eval-Schleife, ehrliche Grenzen, Inflations-Schutz

## Daily Notes
<!-- Tagesnotizen unter daily/ (von /handover); Input fürs /dream. Jüngste oben. -->
- [[daily/2026-06-21]] — Builder-Exec Stufe 1 + Cross-Check (Stufe 1/2/Debatte/Adaptive/Diversität) + Index-Kappung-Fix
- [[daily/2026-06-15]] — Audits → `Verbesserungen.md`; Selbst-Verbesserung Phase 1; PLAN M7/M8
- [[daily/2026-06-14]] — M5 fertig; PixelLab-Hintergrund; 3.x-Feintuning; Gehirn-Recherche G1/G2

## Sources
- [[sources/anthropic-cwc-talks]] — engine · Memory Store=vault, Dreaming=/dream, Progressive Disclosure
- [[sources/llm-wiki]] — engine · Hauptvorbild Gehirn (Karpathy-Wiki, raw→wiki→schema, Retrieval+Graph)
- [[sources/ecc-agent-os]] — engine · geschichtetes Wissen (Rules/Instincts/Skills/Agents), Continuous Learning
- [[sources/obsidian-zweites-gehirn-video]] — engine · PARA-Vault, Daily Notes, „merk-dir"-Gewohnheit, Graph
- [[sources/pixellab-api-reference]] — Gehirn des `pixellab-meister`: komplette PixelLab-Referenz (REST+MCP, Rezepte)
- [[sources/pi-emote]] — Vorbild Pixel-Charakter auf Agent-Events
- [[sources/hermes-agent]] — Vorbild Agent-Desktop (Skills, Delegation, Sandboxing)
- [[sources/stil-referenzen]] — Typo-, Farb- und Charakter-Referenzen des Users
