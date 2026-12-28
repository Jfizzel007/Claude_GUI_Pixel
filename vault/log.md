# Log — Claude GUI Pixel

Chronologisches Arbeitsprotokoll. Kurze Einträge, neueste oben.

## 2026-12-28 (26) — Verspätete Dateiliste nach Ordnerwechsel + CI-Warnungen
- **Fehler (externer Review):** lief beim Ordnerwechsel noch `git:changes` für den alten Ordner, erschien dessen Liste
  kurz im neuen. Eintrag (25) hatte nur den Diff-Inhalt abgesichert, nicht die Liste.
- **Fix (`ChatView.tsx`):** `folderGenRef` zählt Ordnerwechsel; `refreshChanges` verwirft Antworten aus dem vorigen Ordner.
- **CI:** `checkout`/`setup-node` v4 → v7 (Node-20-Laufzeit abgekündigt); bewusst leere Effect-Abhängigkeit begründet.
- **Gate:** verify **702**, test:ui **51** (+1, gegen den alten Build rot).

## 2026-12-28 (25) — Änderungen-Panel: überholte Diffs + Ordnerwechsel, Reibung-Knopf, README-Screenshots
- **Fehler:** Datei A (langsam) → B (schnell) gewählt: die verspätete Antwort von A überschrieb den Diff von B.
  Nach einem Ordnerwechsel blieben Liste, Diff und eine offene Rücknahme-Rückfrage des alten Ordners stehen.
- **Fix (`ChatView.tsx`):** fortlaufende Anfragenummer (`diffReqRef`), nur die jüngste Antwort darf anzeigen; dazu
  Ladezustand und Leeren beim Ordnerwechsel. Reibung-Knopf nutzt jetzt die Design-Tokens statt Browser-Standard.
- **Gate:** verify **702**, test:ui **50** (+1: „verspätete Antwort überschreibt die neuere nicht", gegen den alten Build rot).

## 2026-07-04 (24) — Chat-Robustheit: Self-Healing-Resume + Command-Sichtbarkeit + Slash-Reihenfolge
- **Live-Befund (getipptes `/dream` im Home-Ordner):** verwaiste `session_id` (nie persistiert) vergiftete die
  Session → jede Folgenachricht „No conversation found". Fix `897a1d0`: `shouldRetryFresh` (agent.ts, rein+getestet)
  heilt genau einmal frisch ohne resume; `slash_commands` aus init → `commands`-Event → Composer zeigt echte
  Ordner-Befehle + warnt bei unbekannten (`slashHint`). [[lessons/stale-resume-selbstheilung]]
- **Rückkanal geschlossen:** Auto-Friction-Kandidat → Lesson (`012bed1`).
- **`93b9169`:** eigene Projekt-Befehle zuerst (`orderCommands(fromInit, custom)`) + „+N weitere"-Kappung —
  `/dream` fiel sonst aus der 8er-Trefferliste. Nachtrag in derselben Lesson.
- **Gehirn-Pflege (dieser `/dream`):** Index 99↔99 sauber, keine Waisen/toten Links; Größe 96 % (unter Cap,
  `truncatedChars=0`); Protokoll-Lücke seit 2026-06-24 geschlossen. Keine Merges/Prune (Kappung reicht;
  [[decisions/area-sharding-aufgeschoben]]).

## 2026-06-24 (23) — Gehirn-Pflege (/dream A–C) + 2 Entscheidungen + Handover
- **`/dream` A–C:** Index 18.771 → 15.238 (unter Cap), kaputte Wikilinks 29 → 10 (Rest = Beispiele), 2 transiente Friction-Kandidaten verworfen. Commits `8e83475` · `a28b71b` · `e0cc9e8`.
- **Entscheidungen:** [[decisions/area-sharding-aufgeschoben]] (Trigger=Sensor, dann Query→Area-Router zuerst, KEIN FS-Umzug) · Meilenstein „Dashboard = vollwertige Claude-Code-Oberfläche" in `Verbesserungen.md` (SDK-Feasibility verifiziert). Stufe-1 „/dream-Knopf" verworfen.
- **Tagesnotiz** [[daily/2026-06-24]]. Working Tree sauber, alles gepusht.
- **Nächster Schritt:** App neu starten + nutzen; `injectedChars`-Sensor beobachten. Weiterbau: PixelLab inpaint+Export oder Dashboard-Vollausbau-Meilenstein.

## 2026-06-24 (22) — Cross-Check-Lauf (6.) + Brain-Health-Sensor
- **Meta-Befund:** ~95 % aller Vorschläge schon gebaut — die GUI ist reif. Wert lag im Prämisse-Check, nicht im Bauen: „PixelLab-Key im Backup" FALSCH (`.mcp.json` gitignored → kein Leak); codemap-Reviewer = nur Ergonomik (Reviewer hat Grep); recall@k-Fixtures/​/dream-als-Fix verworfen; **Qualitäts-Verfall des Gehirns bewusst NICHT gebaut** (jeder Auto-Trigger = verrauschter Proxy, der den Kurations-Kanal flutet → use-only, Mensch=Judge).
- **Ein sauberer Build:** `BrainHealthReport.injectedChars` — die pro Anfrage injizierte SUMME (Kern + gekappte Schichten), nicht nur `truncatedChars` pro Index. Sensor, kein Cap; im Gehirn-Tab sichtbar. Real schon relevant: `vault/index.md` 18.455 Z. > Cap 16.000. [[lessons/brain-health-injizierte-summe]]
- **Reviewer PASS** (rein additiv, kein Cap; diskriminierender Sensor-Test). **Gate:** verify **660** (+1), test:ui **46** (+1).
- **Offen:** Body-Link-Integrität in Seiten-Bodies (resolveWikilink ist Renderer-seitig → eigener Main-Resolver nötig, größer). Frontier-First-Query / A/B-Eval-Tail (Lauf-1-Reste). PixelLab inpaint+Export. Skills-Toggle. Visuelle Verifikation (Maskottchen-Determinismus zuerst).

## 2026-06-23 (21) — Umsetzung Cross-Check-Lauf-1 #1: Decider map-only (Autonomie härten)
- **Sechster umgesetzter Hebel (erster aus Lauf 1).** Die riskanteste Self-Steering-Rolle (Decider) war die blindeste (nur core.md). Neu: Kern + Gehirn-KARTE, aber **map-only erzwungen** für die unbeaufsichtigte Rolle.
- **Fork (ii):** `composeBrainContext(..., audience:'chat'|'autonomous')` — autonomous emittiert die Karte OHNE rootHint/PLAN/„öffne per Read"-Prosa (Decider HAT Read/Grep/Glob → keine Einladung, Lesson-Bodies als Pseudo-Regeln zu ziehen; load-bearing-Regeln bleiben in core.md). `deciderBrain`-Opt; Builder bleibt core; an allen 3 Aufrufern (interaktiv/Auto/CLI) gesetzt. [[lessons/decider-map-only-autonomous-audience]]
- **Leitplanke als Code+Test** (brain.test.ts: autonomous ⇒ keine Read-Einladung, Mutationstest 5/5 rot). Ehrliche Grenze: Erreichbarkeit (Glob→Read) bewusst NICHT gestrippt → Tail per A/B-Eval messen (Folge-Backlog).
- **Reviewer PASS** (kein Read-Einladungs-Schlupf; Decider ja/Builder nein; Chat unverändert). Stale Lesson `memory-gestuetzter-reviewer` nachgezogen.
- **Gate:** verify **660** (+1), test:ui **45**.
- **Offen:** A/B-Eval-Schiene (Body-Read-Tail messen) · Frontier-First-Query hinter truncatedChars-Trigger · codemap/measure→Decider · PixelLab inpaint/Export · Skills-Toggle/Fidelity · visuelle Verifikation (Maskottchen-Determinismus zuerst).

## 2026-06-23 (20) — Umsetzung Cross-Check-Lauf-2 #5: Tab-Registry + Keep-alive
- **Fünfter umgesetzter Hebel.** App.tsx: drei Routing-Quellen (Positiv-Dispatch + 10-gliedrige Negationskette + Sidebar-TABS) → eine zentrale `Record<Tab, () => ReactNode>`-Registry (TS-exhaustiv, Negationskette/TabPlaceholder weg). Lazy **Keep-alive** (`visited`-Set + `hidden`): besuchte Tabs bleiben gemountet → Zustand + Mount-Effekte überleben den Wechsel. `display:contents`-Hülle bewahrt das Flex-Layout (`.tabpane[hidden]` muss gewinnen). Tastatur-Nav Ctrl+1..9/0. [[lessons/tab-registry-keep-alive]]
- **Reviewer PASS** (keine Korrektheitsprobleme; display:contents-Layout korrekt, keine Doppel-Subscriptions, Tastatur-Nav robust). Verwaiste `TabPlaceholder.tsx` gelöscht.
- **Gate:** verify **659**, test:ui **45** (+3: Keep-alive, Ctrl+2, Ctrl+1).
- **Damit 5 Cross-Check-Hebel umgesetzt** (Render-Memo · Highlighting · Auto-Scroll · Fehler-Retry · Tab-Registry/Keep-alive). Offen: Lauf-1 Decider-Karte map-only (Self-Steering-Autonomie); PixelLab inpaint/Export; Skills-Toggle/Fidelity.

## 2026-06-23 (19) — Umsetzung Cross-Check-Lauf-2 #6: Fehler-Retry
- **Vierter umgesetzter Hebel.** Fehlgeschlagener Turn hinterließ nur ein totes `[Fehler:]`-Item. Neu: „⟳ Erneut senden"-Leiste über dem Composer. `handleSend(overridePrompt?)`, `lastPromptRef` synchron gesetzt, `error`-Branch setzt `retryPrompt`. Nur `error` (nicht `aborted`). Reset-Trio (handleSend/resetToNew/openSession). [[lessons/fehler-retry-erneut-senden]]
- **Reviewer PASS** (Feature korrekt/regressionsfrei/token-konform). Sein substanzieller Punkt: meine „error headless nicht testbar"-Begründung war FALSCH (widerlegt durch [[lessons/event-injektion-visual-demo]]) → deterministische ui-verify-Invariante via `webContents.send('agent:event', {kind:'error'})` ergänzt + `lastPromptRef`-Reset gehärtet.
- **Gate:** verify **659**, test:ui **42** (+2 Retry-Checks). 
- **Offen / nächster Schritt:** Lauf-2 Tab-Registry+Keep-alive oder Lauf-1 Decider-Karte map-only. Damit sind 4 Cross-Check-Hebel umgesetzt (Render-Memo · Highlighting · Auto-Scroll · Fehler-Retry).

## 2026-06-23 (18) — Umsetzung Cross-Check-Lauf-2 #1: Auto-Scroll-Guard
- **Dritter umgesetzter Hebel.** Autoscroll feuerte unkonditioniert → Hochscrollen riss bei jedem Token zurück. Fix: pure `shouldStickToBottom` + `atBottomRef`, **im onScroll gemessen** (nicht im Effekt — Mehrzeilen-Burst kippt den naiven Effekt-Check). Reset in openSession/resetToNew/**handleSend** (eigene Aktion → ans Ende). [[lessons/auto-scroll-guard]]
- **Reviewer FAIL → Fix:** (1) handleSend-Reset fehlte → eigene Frage/Antwort unsichtbar nach Hochscrollen; (2) ui-verify-Invariante war vakuum → diskriminierende Stufe (c) ergänzt (senden aus hochgescrollt → springt ans Ende, rot ohne Reset). Nachverifiziert PASS.
- **Gate:** verify **659** (+6), test:ui **40** (+1, drei Auto-Scroll-Checks). Reviewer **PASS**.
- **Offen / nächster Schritt:** Lauf-2-Reste (Fehler-Retry, Tab-Registry+Keep-alive) oder Lauf-1 (Decider-Karte map-only). Stream-Token-„kein-Yank" headless nicht testbar (dokumentiert).

## 2026-06-23 (17) — Umsetzung Cross-Check-Lauf-3 Schritt 2: Syntax-Highlighting + Code-Block Copy/Label
- **Zweiter umgesetzter Hebel.** Code-Blöcke waren einfarbig → `highlight.js` (lib/common). Zwei MarkdownIt-Instanzen: `md` (kein Highlight) für die streamende Bubble, `mdHl` (hljs) sobald fertig — `MessageBubble` wählt per `item.state`. Gemeinsamer Fence-Renderer: Sprach-Label + Copy-Button (Event-Delegation). [[lessons/chat-syntax-highlighting]]
- **Token-konform:** 7 rollen-basierte `--hl-*`-Tokens als Light/Dark-Paar (`:root` + `.dark`, Atom One Light/Dark), App.css nur `var(--hl-*)`. **XSS-sicher:** String-HTML aus Modell-Output → `lang` + Fallback escapen, hljs escaped selbst, `html:false`.
- **Gate:** verify **653**, test:ui **37** + Node-Render-Probe. Reviewer **PASS** (XSS-Fläche durchgeprüft; nur kosmetische Nicht-Blocker). `highlight.js` neu in deps.
- **Offen / nächster Schritt:** visuelle Abnahme (App neu starten, Code-Block in Light+Dark ansehen). Dann Lauf-2-Reste (Auto-Scroll-Guard, Tab-Registry, Retry) oder Lauf-1 (Decider-Karte map-only).

## 2026-06-23 (16) — Umsetzung Cross-Check-Lauf-3 Schritt 1: ChatView-Render-Pfad memoisiert
- **Erster umgesetzter Hebel aus dem Cross-Check-Backlog** (nach 3 Sammel-Läufen). Bug: `input` lokaler State → jeder Tastendruck re-parste die ganze Historie (`md.render`/`toolInputDiff` im Body), Kosten ∝ Session-Länge.
- **Fix (rein additiv):** `React.memo(ToolBlock)` (nur item-Prop), modul-scope `MessageBubble = memo(...)` + `useMemo(md.render, [role,text])`, `handleMsgLinkClick` → Modul-Scope (sonst bricht der per-Render-neue onClick die memo-Grenze). Reducer-Referenzstabilität + `item.id`-Keys waren schon da (kein Reducer-Umbau). Streaming bleibt live (kein „plain bis finalize" = wäre Regression). [[lessons/chatview-render-pfad-memo]]
- **Gate:** verify **653**, test:ui **37**. Reviewer **PASS** (keine Befunde; byte-identisches JSX verschoben). `7c…` (s. Git).
- **Offen / nächster Schritt:** Lauf-3 Schritt 2 — Syntax-Highlighting (nur Highlight-Pass state===done-gegated, Farben als Theme-Tokens) + Code-Block-Copy/Label. Dann Lauf-2-Reste (Auto-Scroll-Guard, Tab-Registry, Retry) / Lauf-1 (Decider-Karte).

## 2026-06-23 (15) — Cross-Check-#4: Factory-Naht hermetisch getestet
- **Anlass:** Die createXMcp-Factories (codemap/measure/gehirn/pixellab) bauen Tools über dyn. SDK-import+zod — diese Bau-Naht war ungetestet (nur die reinen Helfer). Bricht der Import/das Schema → Werkzeug-Schicht fällt still beim Start aus.
- **Umsetzung:** hermetischer `src/main/tools-factory.test`: jede Factory bauen, Tool-IDs aus `instance._registeredTools` (Kurznamen) als `mcp__<name>__<kurz>` rekonstruieren, gegen `*_TOOL_IDS` vergleichen (prüft auch name↔Präfix-Drift). Kein Login/Netz/Key. KEIN Built-Main-Smoke (asar:false → keine CJS/asar-Klasse). [[lessons/factory-naht-hermetischer-test]]
- **Gate:** verify **653** (+4), test:ui **37**. Reviewer **PASS** (empirisch nicht-vakuum: 4 Defektklassen werden rot, hermetisch).
- **Alle vier Cross-Check-Hebel umgesetzt** (#1 Runtime-Jank · #3 Selbst-Karte · #2 Permission-Gate · #4 Factory-Test). Offener Backlog: pixellab modus-unabhängig sperren (H1), Decider-Index.

## 2026-06-23 (14) — Cross-Check-#2: Permission-Gate (schreibend/extern prompten)
- **Anlass:** `makeChatCanUseTool` erlaubte alle vier in-process-MCP bedingungslos auto — inkl. `gehirn:merke_global` (globales Gehirn) + `pixellab` (Geld), während Write/Edit prompten. Falsche Asymmetrie.
- **Umsetzung:** pure `classifyInProcessTool(toolName, disabled)` in `src/main/tool-permission` (`allow`/`deny`/`prompt`): read-only (codemap/measure) → allow, schreibend/extern (gehirn/pixellab) → prompt (wie Write/Edit), deaktiviert → deny. In ipc.ts die OR-Auto-Allow-Verzweigung ersetzt (Fall-through zum Renderer-Prompt). [[lessons/permission-gate-schreibend-extern-prompten]]
- **Reviewer-Hinweis (Backlog, kein Blocker):** Gate-Tiefe ist modusabhängig — in acceptEdits/bypass feuert canUseTool nicht (wie bei Write/Edit, keine Regression). Modus-unabhängige Sperre für die kostenpflichtigen pixellab-Tools = Folge-Backlog.
- **Nicht berührt:** Self-Steering/Training nutzen `allowAll` (anderer canUseTool) → Art-/Trainings-Pipeline unverändert. Cross-Check-Sicherheit sogar verbessert.
- **Gate:** verify **649** (+5), test:ui **37**. Reviewer **PASS**.

## 2026-06-23 (13b) — Cross-Check-#3: Selbst-Karte entstalt
- **Anlass:** Cross-Check fand `app-brain/architecture.md` + `capabilities.md` veraltet (Stand 15.06.): kannten weder die vier in-process-MCP (codemap/measure/gehirn + pixellab) noch ~12 neuere src/main-Module, Slot-Split, Cross-Check, Vision, Mission-Ledger, Auto-Friction, Self-Edit-Affordance. Die Karte ist Orientierungs-Input des interaktiven Self-Steers → falsche Karte = schlechtere Selbst-Änderungen.
- **Umsetzung:** beide Dateien auf Stand 2026-06-23 neu geschrieben (Module korrekt, Slots, alle Tools, Cross-Check, Review-Queue+Restart-Affordance, Vision, neue Fallen inkl. „nie spawnSync im Main"). Reine Doku, mensch-relevant (Gedächtnis, nie Auto-Merge).
- **Gate (Doku = Faktcheck):** Reviewer prüfte 9 tragende Behauptungen gegen den Code → **PASS** (eine Präzisierung: buildCrossCheckHandoff ist Renderer-seitig → nachgezogen).

## 2026-06-23 (13) — Cross-Check-#1: Runtime-Jank entblockt (async execFile)
- **Anlass:** Cross-Check-Debatte (A/B-Test des Tunings, sauber konvergiert) fand: `codemap.find_symbol` + gitwork riefen synchrones `spawnSync` im Electron-Main-Thread → Cockpit friert ein, STOP wird verschluckt. Top-Hebel „GUI läuft besser".
- **Umsetzung (3-teilig):** (1) `execFile`+`promisify` statt `spawnSync` in `src/main/codemap-tools` + `src/main/gitwork`, `maxBuffer` erhalten (sonst Großrepo-OOM). (2) Abbruch-`signal` nur für `find_symbol` (läuft in der Query) → `createCodemapMcp({root,signal})`, STOP killt das git-grep-Kind; gitwork ohne Signal (kein STOP zu ehren). (3) Supersede-Guard in `src/renderer/src/ChatView` (`refreshChanges` Coalescing) gegen die Refresh-Stampede. [[lessons/runtime-jank-async-execfile]]
- **Reviewer FAIL → Fix:** Reorder (Session vor buildChatMcp) ließ `chatJob=session` vor einem `await` außerhalb try/finally → Slot-Leak („busy" für immer). `buildChatMcp` in den try gezogen (agentSend) bzw. lokales try/catch (Cross-Check). Nachverifiziert PASS. [[lessons/slot-aufteilen-konsumenten-pruefen]]
- **Gate:** verify **644**, test:ui **37**. Reviewer **PASS** (nach Fix).
- **Offen / nächster Schritt:** Cross-Check-#3 (Selbst-Karte entstalen) → #2 (Permission-Gate) → #4 (Factory-vitest). selfsteer.ts eigenes git() bewusst außer Scope.

## 2026-06-23 (12) — Self-Edit-Affordance: „Neustart nötig" vs. „Ctrl+R reicht"
- **Anlass:** Debatten-#2. Beim Anwenden einer EIGENEN Selbst-Änderung (Review-Queue) wusste der Mensch nicht, ob sie sofort (HMR/Ctrl+R) oder erst nach App-Neustart wirkt → man testet sonst gegen den alten laufenden Hauptprozess.
- **Umsetzung:** reiner `classifyRestartImpact(diff)` in `selfsteer.ts` (`restart|reload|none`, härtester Treffer gewinnt, parst denselben Diff wie `touchesProtectedPaths`). `ApplyResultMsg.restart?` (`RestartImpact` in shared/agent) → Renderer zeigt den Hinweis im `queueMsg`. Telemetrie `recordRestartNeeded` im Mission-Ledger.
- **Scharf:** **Untertreibung ist die schlimmere Fehlklassifikation** → Restart-Liste = alles im Hauptprozess-Bundle (`src/main`, `src/preload`, **`src/shared`**) + Build/Deps (`package*.json`, `.npmrc`, **`patches/`**, `electron.vite.config.*`, `tsconfig*.json`, `.githooks`). **Anti-Vergiftung:** `restartNeeded` ist ein EIGENES Ledger-Feld, NIE in `done`/`priorDoneFor` (sonst läse der Decider „Neustart" als erledigt). [[lessons/self-edit-affordance-restart-vs-reload]]
- **Gate:** verify **644** (+9), test:ui **37**. Reviewer **PASS** (einziger echter Befund: `patches/` war `none` → direkt zu `restart` nachgezogen; Config-Namen am Ende verankert).
- **Offen / nächster Schritt:** App neu starten + echte Nutzungs-Session (füllt Friction-Kanal). Dann #4 (PixelLab inpaint+Export) oder #5 (Skills-Toggle/Fidelity). A/B-Test des Cross-Check-Tunings steht noch aus.

## 2026-06-22 (11) — Auto-Friction (error-only Push) + Backlog entstaubt
- **Anlass:** Cross-Check fand den Friction-Kanal LEER (manueller Pull → Ordner nie angelegt). Fix: **Push aus dem `error`-Event** — bei fehlgeschlagenem Chat-/Cross-Check-Lauf automatisch einen rohen Kandidaten schreiben (`buildAutoErrorFriction` pure + `captureErrorFriction` best-effort, eingehängt in beide Error-Pfade).
- **Eng + sicher:** NUR `error` (nicht Deny/Abort/Restart — die würden den Kurator-Kanal vergiften), dumm by design (kein LLM, dumb-guard-Test grün), Anti-Spam-Dedup (identische Meldung <60 s; Anlass: 401-Retry-Storm), Mensch bleibt Judge. Präzedenz [[lessons/lernen-aus-fails-stub]]. [[lessons/auto-friction-error-only-push]]
- **Backlog entstaubt:** `Verbesserungen.md` — „✅ Cross-Check-verifiziert erledigt"-Block (CSP, usage-Plumbing, Slot-Split 7.29a, MCP-Gating, Bash-opt-in, Vision-Slices) + offene Quick-Wins aktualisiert (PixelLab inpaint/Export, Self-Edit-Affordance). Damit re-litigieren künftige Debatten Gelöstes nicht mehr.
- **Gate:** verify **635** (+1), test:ui **37**. Reviewer **PASS** (einziger Befund: fehlender Lesson-Link → angelegt).
- **Offen / nächster Schritt:** EINE echte Nutzungs-Session (Runtime vs. Dev-Loop klären) → dann Daten priorisieren #2 (Self-Edit-Affordance) / #4 (PixelLab inpaint+Export). A/B-Test des Cross-Check-Tunings steht auch noch aus.

## 2026-06-22 (10) — Cross-Check-Tuning: Prämisse zuerst falsifizieren + Frame-Diversität
- **Anlass:** Live-Debatte baute mehrere Runden auf falscher geteilter Prämisse auf (erst End-Faktencheck fing's). Drei prompt-seitige Hebel in `shared/crosscheck.ts`:
- (1) **Prämisse-Check früh** — A's Eröffnung prüft ZUERST am Code, ob das Problem existiert/nicht schon gelöst ist (A-System + erster Turn-Prompt). (2) **B greift die Prämisse an** — am Code, vor der Lösungsbewertung. (3) **Frame-Diversität** — A hält den Blick weit (Produkt/UX vs. Technik), B hinterfragt den Rahmen/Hebel (nicht nur Temperament).
- Drei Falsifikations-Schichten (A→B→End-Faktencheck) statt einer; Diversität A≠B per Test gesichert; Sicherheit bleibt code-erzwungen. [[lessons/crosscheck-praemisse-zuerst-falsifizieren]]
- **Gate:** verify **634** (+1), test:ui **37**. Reviewer **PASS**.
- **Offen / nächster Schritt:** A/B-Test — dieselbe Frage in frischem Chat erneut stellen, Ergebnis gegen alten Lauf vergleichen (prüft, ob die Prämisse jetzt früher fällt).

## 2026-06-22 (9) — Cross-Check → Einzel-Agent-Übergabe (Bug vom Nutzer gefunden)
- **Bug:** Cross-Check-Debatte steht nur im sichtbaren Verlauf, nicht in der SDK-Session → schaltet man Cross-Check aus, kann der Einzel-Agent die Debatte nicht lesen (brach den „Debatte → Schluss → lesen → umsetzen"-Workflow).
- **Fix:** pure `buildCrossCheckHandoff(items)` (transcript.ts) baut aus dem trailing sprecher-getaggten Block einen Kontext-Text; `crossCheckHandoffRef` parkt ihn nach dem Cross-Check; der nächste Einzel-Agent-Aufruf stellt ihn EINMALIG voran. `resetToNew` leert, `openSession` rekonstruiert (auch nach Reload). Text-als-Kontext, kein SDK-Session-Umbau.
- **Kernprinzip:** sichtbarer Verlauf ≠ Modell-Gedächtnis; read-only-Nebenläufe müssen ihr Ergebnis aktiv übergeben. [[lessons/crosscheck-uebergabe-an-einzelagent]]
- **Gate:** verify **633** (+3), test:ui **37**. Reviewer **PASS** (keine Bugs).
- **Offen / nächster Schritt:** Live testen (Idee debattieren → aus → „setz um"); GUI kann das jetzt selbst durchspielen. Backlog: Godot-Tools-Idee (Cross-Check-Evaluation noch ausstehend).

## 2026-06-22 (8) — Visuelle Selbst-Verifikation, Slice 3: Vision-Reviewer (Opus liest das PNG)
- **`scripts/ui-vision-review.mjs`**: legt einen Screenshot via Agent-SDK `query()` (Streaming-Input, Bild-Content-Block base64) Opus vor → advisory `VISUAL-VERDICT: OK|CONCERN`. Auth über Max-Abo (kein API-Key). „🔍 Vision-Urteil"-Knopf in der Review-Queue; `selfsteerPreview(run, vision)` orchestriert ui-preview→ui-vision-review (dashboard-Shot), best-effort.
- **Verifizierbar gemacht** (standalone) → echter Opus-Call lieferte treffendes Urteil (erkannte sogar zwei redundante Eingabefelder). So geprüft statt blind committet.
- **Reviewer FAIL→PASS:** Tools per Allowlist hart sperren — `tools: []` + `settingSources: []` (SDK-Isolation), NICHT Denylist (`disallowedTools` deckt MCP-Server aus `.mcp.json` nicht). [[lessons/tool-gating-via-tools-not-canusetool]]. Nach Fix erneut live verifiziert.
- **Advisory, on-demand, kein Autonomie-Eingriff, menschliches Veto bleibt.** [[lessons/visuelle-selbstverifikation-screenshot]]
- **Gate:** verify **630**, test:ui **37**. Reviewer **PASS** (nach Fix). **Vision-Roadmap Slice 1–4 vollständig.**
- **Offen / nächster Schritt:** echte Nutzung sammeln; optional Slice „Vision aller Tabs statt nur dashboard" + Vision-Urteil im autonomen Loop (separat, vorsichtig).

## 2026-06-22 (7) — Visuelle Selbst-Verifikation, Slice 2+4: On-Demand-Vorschau in der Review-Queue
- **`ui-shot --app <dir>`** (Slice 4) + **`scripts/ui-preview.mjs --branch`** (Slice 2): Worktree in `.preview-wt/` (gitignored, node_modules via Auflösung-nach-oben → keine OS-Junction) → bauen → schießen → JSON → aufräumen. KEIN merge/commit; Nutzer-Repo/main unberührt. Live verifiziert (Wegwerf-Branch → 3 PNGs, sauberer Stand).
- **IPC `selfsteerPreview`**: spawnt das Skript als electron-as-node-Kind (nicht-blockierend), 180s-Timeout, PNGs→dataURLs. Renderer: „📸 Vorschau"-Knopf je Queue-Eintrag → Bilder inline.
- **Reviewer FAIL→PASS:** parallele Vorschauen kollidierten am festen `.preview-wt`-Pfad → serialisiert (Renderer-Button-Sperre für alle + Modul-Lock `previewRunning` im Handler).
- **Bewusst on-demand statt in-loop** (kein Eingriff in die Autonomie, null Last auf autonomen Läufen, gleiches Bild). [[lessons/visuelle-selbstverifikation-screenshot]]
- **Gate:** verify **630**, test:ui **37**. Reviewer **PASS** (nach Fix).
- **Offen / nächster Schritt:** **Slice 3** (Vision-Reviewer: Opus liest das PNG, advisory) — braucht Bild-Input im Agent-Layer (`runQuery` nimmt heute nur String).

## 2026-06-22 (6) — Visuelle Selbst-Verifikation, Slice 1: Screenshot-Primitiv
- **`scripts/ui-shot.mjs` + `npm run shot`**: startet die gebaute App headless (Playwright `_electron`, Muster wie ui-verify) und schreibt PNGs der Kern-Tabs (dashboard/selfsteer/gehirn) nach `.ui-shots/` (gitignored). Optional `--out`/`--dark`. Exit 0 nur bei ≥1 PNG.
- **Schließt das „Sehen"**: Loop verifizierte bisher nur Code (Gate) + Diff (Reviewer), nie das gerenderte Bild. Jetzt: generieren→bauen→starten→Screenshot→anschauen (vision-fähig), ohne offenes Shell. **Live bewiesen:** PNG erzeugt + `selfsteer.png` gelesen → Sprint-D-Layout visuell bestätigt.
- **Gate:** verify **630**, `npm run shot` → 3 PNGs. Reviewer **PASS** (nur akzeptable Minors). [[lessons/visuelle-selbstverifikation-screenshot]]
- **Offen / nächster Schritt:** Slices 2–4 (Screenshot in Review-Queue · Vision-Reviewer-Runde · Aufnahme aus dem Lauf-Worktree). In `Verbesserungen.md` notieren.

## 2026-06-22 (5) — Sprint E: Mission-Review-Queue + Branch-only-Apply (Roadmap A–E komplett) — `622e32d`→…
- **Review-Queue** (`selfsteerReviewQueue`): awaiting-review-Läufe mit noch existierendem Branch (Branch-Check im Main) als eigene „🔬 Review-Queue"-Sektion + Diff. Angewandte/verworfene fallen via Branch-Löschung raus.
- **Branch-only-Apply** (`applyBranch`): frischer Temp-Worktree auf dem behaltenen Branch → reicht an `applyChange` (erbt Härtung: main makellos bei jedem Fehler). IPC `selfsteerApplyRun` mit IDENTISCHEN Leitplanken (Secrets nie · Schutzpfade nur force · isClean · kein aktiver Lauf). **Pro Eintrag, KEIN „Alle anwenden", kein Auto-Pfad.**
- **Reviewer FAIL→PASS:** CLI ließ den Worktree bei awaiting-review registriert → Branch ausgecheckt → `applyBranch` scheiterte (Sackgasse). Fix: CLI gibt Worktree frei (`keepBranchReleaseWorktree`, wie In-Process-Loop) + `worktree prune` in `applyBranch`. Symmetrie CLI↔GUI-Loop. [[lessons/mission-review-queue-branch-apply]]
- **Gate:** verify **630** (+2), test:ui **37**. Reviewer **PASS** (nach Fix).
- **Offen / nächster Schritt:** Sprint-Roadmap **A–E vollständig umgesetzt**. Live ausprobieren (Inline-Diff, Mission-Ledger, Review-Queue). Backlog unverändert (Grok-Diskutant, Builder-Exec Stufe 2).

## 2026-06-22 (4) — Sprint D: Self-Steering-UX (progressive Disclosure „⚙ Erweitert") — `78c8c13`→…
- **„⚙ Erweitert"**: Gate-/Probe-Befehl + Apply-Modus + Zeitplan in einen einklappbaren Block gefaltet (Default eingeklappt) — adressiert „die 2 Scripts oben". Primär-Pfad aufgeräumt: Ziel-Repo → „🤖 Auto-Verbessern starten" (nach oben) → Modus/Aufgabe.
- **Auto-Aufklappen einmalig** (`didAutoExpand`-Ref + `hasSavedConfig`) + Badge ●, damit gesetzte Config nicht „verschwindet". **`SelfSteerTarget.gateSuggestion`** (Profil-`gateHints[0]`, nur Fremd) NUR als Placeholder — nie auto-persistiert.
- **ui-verify**: klappt „⚙ Erweitert" für die Apply/Probe/Zeitplan-Checks auf + neue Schalter-Invariante, klappt danach wieder ein (offener Block → Layout-Shift → still geschluckter `.click()` auf Verlauf-Zeile; kein Produkt-Bug). [[lessons/selfsteer-progressive-disclosure]]
- **Gate:** verify **628**, test:ui **37** (+1). Reviewer **PASS** (nur Nits).
- **Offen / nächster Schritt:** Sprint **E** (Mission-Review-Queue: awaiting-review-Branches anzeigen + Diff; dann echter Branch-only-Merge-Apply, KEIN „Alle anwenden").

## 2026-06-22 (3) — Sprint C: Decider sieht vergangene Ziele + sauberer Mission-Abschluss — `6b6f227`→…
- **Anti-Re-Pick (Ziel-Ebene):** `chooseAutoGoal` speist die probierten Ziele dieses Repos (aus `readSelfsteerRuns`, via NEUer pure `formatTriedGoals`) als „BEREITS PROBIERT"-Block in `buildDeciderPrompt` → Decider wählt nicht erneut dasselbe (komplementär zu Sprint-B `priorDone`: Ledger=Schritt-Titel, Records=Ziel-Titel+Ausgang).
- **`missionComplete`:** expliziter Stop in `autoLoopContinue` + `AutoSessionResult.missionComplete` → UI kann „Mission abgeschlossen" von „gestoppt/Budget" trennen. Reiner Prompt-Kontext, Sicherheit (`isSafeAutoGoal`-Nachfilter/PROTECTED_PATHS/No-Merge) unberührt.
- **Gate:** verify **628** (+3), test:ui **36**. Reviewer **PASS** (keine Befunde). [[lessons/mission-ledger-anti-amnesie]]
- **Offen / nächster Schritt:** **PAUSE** (User-Wunsch). Danach Sprint **D** (SelfSteer-UX: Gate/Probe/Autonomie in „⚙ Erweitert" falten, gateHint-Placeholder, EIN Primär-Pfad) + Sprint **E** (Mission-Review-Queue: Display zuerst, Apply = neuer Branch-only-Merge-Pfad, KEIN „Alle anwenden").

## 2026-06-22 (2) — Sprint B: Mission-Ledger (Cross-Session-Gedächtnis der Autonomie) — `ee9a746`→…
- **Mission-Ledger** (`src/main/mission.ts`, elektron-frei): repo-skopierte JSON-Karte in userData kumuliert verifizierte Schritt-Titel → speist sie als `priorDone` in den agentischen Loop (`doneTitles=[...(priorDone??[])]`) gegen Cross-Session-Amnesie. Abschluss-Marker + EINMALIGER kuratierbarer Stub, wenn „nichts Offenes/Sicheres mehr".
- **Hinweis-nicht-Wahrheit:** Aufzeichnung beim Worktree-Verify (Gate+Reviewer grün), nicht beim Merge — menschliche Freigabe bleibt Wahrheit. `priorDone` vergibt KEINE Rechte (nur Decider-Prompt; `isSafeAutoGoal`/`PROTECTED_PATHS`/No-Merge/`resetHard`/`completed` unberührt).
- **Pure Transitions + gekapselte fs** (dedupe case-insensitiv, cap 200, completedAt-Reset, best-effort) + 10 Unit-Tests (pure + fs-Roundtrip). Headless-CLI bewusst nicht verdrahtet (deterministisch).
- **Gate:** verify **625**, test:ui **36**. Reviewer **PASS** (keine Blocker; Minor: Roundtrip-Test um Timestamp-Assertion ergänzt). [[lessons/mission-ledger-anti-amnesie]]
- **Offen / nächster Schritt:** Sprint **C** (Decider sieht beim Ziel-Wählen vergangene gescheiterte Ziele [1.4, NEU-Formatter statt summarizeRuns] + `missionComplete`-Stop im Auto-Loop). Danach D (SelfSteer-UX), E (Mission-Review-Queue).

## 2026-06-22 (1) — Sprint A: Inline-Diff am Schreibmoment + Live-Diff-Panel (VSCode-Ersatz, read-only)
- **Inline-Diff im Tool-Block**: Edit/Write zeigen aufgeklappt ihre Änderung als farbigen Diff statt rohem JSON. Reine Logik `toolInputDiff` (Edit: Kontext + -/+; Write: alles `+`) — **pro Aufruf** synthetisiert (zeigt GENAU diesen Schritt, nicht den kumulierten Datei-Stand), `null`→Fallback auf JSON.
- **Live-Refresh des „± Änderungen"-Panels**: aktualisiert automatisch nach datei-änderndem Tool (`MUTATOR_TOOLS`) + am Lauf-Ende (`done`) — nur wenn offen. Stale-Closure gelöst via `showDiffRef`/`diffPathRef` (Mirror-Effekte), `refreshChanges` liest `diffPathRef.current`.
- **Zeilennummern-Gutter** im `DiffView` (`annotateDiff`, Nummern ab erstem `@@`-Hunk). Reviewer-Befund gefixt: `\ No newline at end of file`-Marker darf nicht mitzählen (sonst Nummern-Versatz). Pure Logik in `diffmodel.ts` ausgelagert + 9 Unit-Tests.
- **Gate:** verify **615**, test:ui **36**. Reviewer **PASS** (1 minor → gefixt). [[lessons/inline-diff-am-schreibmoment]]
- **Offen / nächster Schritt:** Sprint **B** (Mission-Ledger: priorDone-Seed + Mission-Abschluss-Status/Stub), dann C–E. Working tree nach Commit clean.

## 2026-06-21 (4) — Verwerfen-Knopf + Clobber-Bugfix (2. Cross-Check-Selbstdiagnose) — `/next`
- **Verwerfen-Knopf** (`c210194`): Kandidaten-Panel → „Verwerfen" (Inline-Bestätigung, pfad-sicher via geteiltem `isValidCandidatePath`) löscht Alt-Stubs ohne Promoten.
- **Challenge-Frage** an den Cross-Check gestellt („größter Selbst-Verschlechterungs-Mechanismus in 6 Monaten?"). Ergebnis: **2. echte Selbstdiagnose** — `writeGlobalLesson`-**Clobber**: `slugify`-48-Kappung + ungeguardeter Write → zwei verschiedene Titel mit gleichem 48er-Präfix = stiller, irreversibler Body-Verlust, Index behält alten Hook (lügt über die Datei). Von mir am Code verifiziert (4 Fakten halten).
- **Fix:** `resolveNonClobberRel` (pure, titel-basiert: gleicher Titel=Update, fremder=Suffix) an **ALLEN 3** Lesson-Schreibpfaden (writeGlobalLesson, promote:apply, lessonsSave). Reviewer FAIL (3. Pfad zuerst übersehen) → nachgezogen → PASS. FS-Kollisionstest + pure Tests. verify **602**. [[lessons/slugify-kollision-stiller-clobber]]
- **Offen / nächster Schritt:** Rückkanal real anwerfen (App nutzen → Reibung/Promotion); Backlog (Grok-Diskutant, Builder-Exec Stufe 2). Working tree clean.

## 2026-06-21 (3) — Promotions-Loop UI (Gehirn-Seite komplett) — `/next`
- **Promotions-Loop UI** (`promote:candidates`/`promote:apply` + Gehirn-Tab-Panel): rohe Kandidaten (App-Vault `daily/`-Auto-Stubs + `friction/`; Handover-Notizen ausgefiltert) → editieren → **Promoten** = `lessons/<slug>.md` + Index-Zeile (`promoteIndexLine`) + Stub löschen. Mensch=Judge.
- **Reviewer FAIL→PASS (kritisch, Datenverlust):** echter Index >Cap → blindes `INDEX_MAX_CHARS` hätte beim 1. Promote ~25 kuratierte Zeilen geköpft. Fix: **size-neutrale** Verdrängung (`promoteBudget=max(cap,len)` → nur ~1 rollt nach) + Archiv `index-evicted.md` (nie still verlieren). Regressions-Test (massEvict>20 vs ≤2). [[lessons/schreibende-kappung-size-neutral]]
- **Gate:** verify **599**, test:ui **34**. [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] (Step 2 jetzt komplett: Kern + UI).
- **Offen / nächster Schritt:** Rückkanal **real anwerfen** (App für echte Arbeit nutzen → Reibung festhalten → Kandidaten promoten/kuratieren). Backlog unverändert (Grok-Diskutant, Builder-Exec Stufe 2, „Letzte Antwort gegenprüfen"). Working tree clean.

## 2026-06-21 (2) — Cross-Check gehärtet + Gehirn-Retrieval-Fix + Nutzungs-Rückkanal (Transducer + Promotion-Kern)
- **Diversität A≠B** (`b824c0a`): komplementäre Personas (A=Pragmatiker/Macher ↔ B=Systemdenker/Skeptiker) + Modell **pro Sprecher** (`modelA`/`modelB`, Default beide Opus, in der UI umstellbar; synth/Schiedsrichter neutral). User-Entscheidung: beide Opus + Personas (Modell-Mix empirisch testbar). [[lessons/diversitaet-vs-denkleistung-debatte]] · verify 573/test:ui 33, Reviewer PASS.
- **MEILENSTEIN — Cross-Check fand realen Moat-Bug** (`2d5298b`): Debatte zur „größter-Hebel"-Frage + meine Code-Gegenprüfung deckten auf, dass `composeBrainContext` den Index mit blindem `slice(0,12000)` kappte, **vault/index.md = 30.535 Z (2,5× über Limit)** → ~60 % der Karte fielen still weg. Fix: `capIndexToBudget` relevanz-/positions-/header-bewusst (Query: Chat=Prompt, Cross-Check=Topic; autonome Pfade Recency). Reviewer FAIL (Struktur-Overflow) → Fix → PASS. [[lessons/cross-check-fand-eigenen-moat-bug]] · verify 580.
- **/dream-Aufhollauf** (`a4ee78c`): Index 30.535 → **14.801 Z (−52 %)**, alle 105 Einträge erhalten (terse Karte). Rest-Überhang dank relevanz-Schnitt unkritisch.
- **Verifikations-Schiedsrichter / Faktencheck + measure-Tool** (`beda455`): Diskutanten sind shell-frei → prüften sich per Argument, nicht per Messung. NEU: read-only `measure`-MCP (file_stats/list_dir) + Faktencheck-Turn (Sprecher `check`) **vor der Synthese**, misst tragende Behauptungen am Code/FS. **Live bewährt:** fing A's „22 Invarianten/429 Tests" als FALSCH (real ~33/~580). Reviewer FAIL (measure fehlte in Schalter-Whitelist) → Fix → PASS. [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] · verify 587/test:ui 33.
- **Rückkanal-Architektur** (aus fakten-geprüfter Debatte): Nutzung=Sensor, Mensch=Judge (exogen, bricht Goodhart), Netz/Gehirn=Governor. [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]].
  - **Transducer** (`43bd636`): „⚠ Reibung festhalten"-Knopf → roher Kandidat nach `vault/friction/`, **dumm by design** (kein LLM, per Test erzwungen). Reviewer FAIL (`--c-orange` undefiniert → `--c-yellow`) → PASS. verify 591/test:ui 34. [[lessons/css-token-existenz-pruefen-nicht-verwendung]].
  - **Promotions-Loop KERN** (`e1a5114`): `promote.ts` Einfügen-und-Verdrängen gegen beschränkte Karte + `isRetrievable` + End-to-End-Test „promoted⇒retrieved". Reviewer PASS. verify 596.
- **Offen / nächster Schritt:** **Promotions-Loop UI** (Kandidaten-Review im Gehirn-Tab: daily/+friction/-Stubs listen → editieren → promoten via `promoteIndexLine`+`writeVaultFile`+Stub löschen) — bewusst abgetrennt, **frische Session**. Danach: Rückkanal real in Betrieb nehmen (App für echte Arbeit nutzen → Reibung festhalten → kuratiert ins Netz). Backlog unverändert (Builder-Exec Stufe 2, „Letzte Antwort gegenprüfen", externer Diskutant). Working tree clean, alles gepusht (`e1a5114`).

## 2026-06-21 (1) — Builder-Exec Stufe 1 + Zwei-Agenten-Cross-Check (Stufe 1/2/Debatte/Adaptive Runde)
- **Builder-Exec Stufe 1 (`run_probe`)**: read-only Probe-Tool analog `run_gate` (FP.3), Closure-fixiert/no-args, per-Repo `userData/selfsteer-probes.json`; in ALLE drei Builder-Pfade verkabelt (Einzelschritt `selfsteerStart`, Multi-Step, agentic). Live: Builder rief run_probe selbst; Copy-as-Text bekam `### Builder`. [[lessons/builder-exec-stufe1-run-probe]]
- **Zwei-Agenten-Cross-Check** komplett: Stufe 1 (Chat A→B→Synthese, farbcodierte Sprecher-Bubbles, `READ_ONLY_DISABLED`, ein `chatJob`) · Stufe 2 (zwei Pixel-Figuren, sprecher-gefilterte Hooks; Reviewer-FAIL→Fix: getaggtes Idle beim Stop [[lessons/sprecher-filter-braucht-getaggtes-idle]]) · Mehr-Runden-Debatte (Runden-Wähler 1–3, je Runde volle Historie) · **Adaptive Abschluss-Runde** (stiller Konvergenz-Schiedsrichter → max. 1 gezielte Runde auf offene Punkte → Synthese; best-effort, fail-closed, eng skopiert). Alle gegated + adversarial reviewt (PASS). [[decisions/zwei-agenten-cross-check]]
- **Live empirisch belegt** (User, frischer Chat = kein Bias, A/B-Vergleich derselben Industrie-Daten-Frage): die Adaptive Runde wandelt „ehrlich offen" (4 dangling Punkte) → echte Konvergenz; Lauf wurde technisch tiefer. → Lesson [[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]]. Außerdem App-Gehirn-Befund aus der Live-Debatte: Vault-als-kompoundierendes-Gedächtnis [[lessons/vault-doku-nicht-niedrigrisiko-automerge]].
- **Gate (Endstand):** verify **572**, test:ui **32**. Working tree clean, alles gepusht (zuletzt `91c9ea1`).
- **Offen / nächster Schritt:** Cross-Check-Backlog (s. Decision „Bewusst offen"): „Letzte Antwort gegenprüfen"-Button · Konvergenz→Auto-Lesson · externer VSCode-Agent als 2. Diskutant · **Diversität A≠B** (Modell oder Persona — vom User noch nicht gewählt, höchster Qualitäts-Hebel). Plus Builder-Exec **Stufe 2** (mensch-freigegebene beliebige Befehle). Einstieg nächste Session: eines dieser Backlog-Items wählen — kein offener `/next`-PLAN-Schritt blockiert.

## 2026-06-20 (10) — FP.8 Verbrauch pro Lauf → STUFE 2 KOMPLETT
- **FP.8 fertig** (`/next`): Token-/Kosten-Verbrauch je Self-Steering-Lauf. Akkumulation am EINEN Funnel `sendSelfSteer` (alle Rollen: Builder/Decider/Reviewer/Korrektur, manuell+agentisch+Auto) → `selfSteer.usage`; geschrieben in History (apply/discard/PR) + Auto-Audit (`RunSummary.usage`). Reine `formatUsage`/`normalizeUsage` (+2 Tests). Anzeige im Verlauf + Nachtläufe (💸 Tokens · ~USD). Reviewer VERDICT PASS (kein Doppelzählen — ein Usage-Event/Turn; frisch pro Lauf; defensiv).
- **🎉 STUFE 2 (Fremd-Projekt-Tauglichkeit) KOMPLETT** — FP.1–FP.8 alle [x]. Roadmap-Kernbogen damit durch.
- README aktualisiert (FP.8 ergänzt, „Stufe 2 komplett", Backlog bereinigt).
- Gate: verify grün (**538**), test:ui grün (**26**).
- **Stand:** geplante Roadmap im Wesentlichen fertig. Offen nur: kleine Follow-ups + Meilenstein 8 (CachyOS, auf Eis) + bewusst geparkte/ungeplante Großfeatures. Nächste sinnvolle Schritte: Screenshots in docs/, dann „feature-complete" erklären oder CachyOS/Follow-ups.

## 2026-06-20 (9) — Ausführliche README (Workflow-recherchiert + Opus-gegengelesen)
- **README.md komplett neu** (vorher 28 Zeilen → ausführlich, Deutsch, „korrekt + ansprechend", mit Bildern): Pitch+Badges, Was/Wofür, Funktionen im Detail (Chat/Self-Steering/Gehirn/Training/Charaktere/FP.1–FP.7), Sicherheitsmodell, ehrliche Vergleichs-Tabelle vs. Copilot/Cursor/Cline/Continue/Claude-Code-CLI, Architektur, Status/Grenzen/Roadmap, Erste Schritte.
- **Methode:** 6-Agenten-Workflow (4 zitierte Recherchen → adversarialer Faktencheck → Synthese), dann **Opus-Gegenlesen**: Faktencheck fand nur 2 Übertreibungen (49-Frame-Maße, „260+ Tests"), beide vom Synth schon vermieden; Opus korrigierte zusätzlich veralteten Faktencheck-Punkt (PR/FP.7 ist FERTIG, nicht fehlend), Audit-Pfad (`.selfsteer-runs/`), Paket-Größe (unverifiziert raus), „B-"-Note → ehrliche Selbsteinschätzung. Verifiziert am Code: 536 Tests, Asset-Dateinamen, npm-Scripts.
- Bewusst ehrliche Grenzen drin (kein Inline-Autocomplete, kein Codebase-Indexing/RAG, kein PR-Review-UI, kein Cloud-Fleet/Team, CachyOS auf Eis, Self-Steering nicht produktionsreif).

## 2026-06-20 (8) — FP.7 PR-Modus (Branch-Push + Draft-PR statt Merge)
- **FP.7 fertig** (`/next`): per-Repo opt-in „PR-Modus" — „Anwenden" pusht den verifizierten Branch (kein Force) + öffnet via `gh` einen Draft-PR (Body = Aufgabe/Verdikt/Schritte/Diff), statt nach main zu mergen. **main bleibt unberührt** (strikt weniger invasiv). selfsteer.ts: `applyAsPr`/`createDraftPr`/`buildPrBody`/`prCreateArgs` + `normalizeApplyMode(s)`/`applyModeForRepo` (rein, +5 Tests). ipc: apply-mode-Config (userData) + Handler + PR-Branch im Apply-Handler NACH allen Leitplanken. agent.ts: ApplyResultMsg 'pr', History outcome 'pr'+prUrl. UI: PR-Modus-Schalter + prUrl/ghErr-Anzeige + Eval-Invariante.
- **Sicherheit (Reviewer VERDICT PASS):** main nie berührt; Guards (Secrets/Schutzpfade/verdict/gated) greifen VOR dem PR-Zweig; kein Shell (Args-Array → keine Injection bei bösem Task-Titel); kein --force; Branch-Name aus prepareWorktree (nie modell-gewählt). Graceful: gh fehlt → trotzdem gepusht (PR manuell); Push-Fehler → awaiting, Branch/Worktree bleiben. History 'pr' ohne mergeSha → korrekt nicht undo-bar.
- Gate: verify grün (**536**, +5 Tests), test:ui grün (**26**).
- **Follow-ups:** prUrl in History-Detail rendern; (aus FP.6) codemap auch dem Reviewer, spawn-Timeout.
- **Nächster Schritt:** FP.8 (Kosten-/Usage-Anzeige, klein) → letzter Stufe-2-Punkt.

## 2026-06-20 (7) — FP.6 Codemap-MCP (projektweites Code-Verständnis)
- **FP.6 fertig** (`/next`): read-only In-process-MCP „codemap" für den Chat — `find_symbol(name)` (wo definiert/benutzt, via `git grep`, .gitignore-bewusst → schnell auf großen Repos) + `file_imports(relPath)` (Abhängigkeits-Skizze). Pure `codemap.ts` (parseGitGrep/isDefinitionLine/buildSymbolReport/extractImportLines, 8 Tests). Verkabelt analog pixellab/gehirn (mcpServers + canUseTool-Auto-Allow + disabledTools + Katalog).
- **Sicherheit (Reviewer VERDICT PASS, empirische Proben):** Symbol-Name streng validiert `^[A-Za-z_][A-Za-z0-9_]*$` → kein Regex-/Shell-/Argument-Injection (spawnSync ohne shell, Pattern immer `\b…\b`); `file_imports` path-traversal-geschützt (resolve+startsWith); read-only, maxBuffer-Cap. Heuristik 0 Fehlklassifikationen in der Probe.
- **Triage-Fix:** `isDefinitionLine` war zu gierig (Aufruf am Zeilenanfang `doStuff()` galt als Definition) → Methoden-Signatur nur mit Body-/Return-Indikator (`{`/`=>`/`: Typ {`) oder Modifier. verify danach grün (531).
- **Follow-ups notiert:** codemap auch dem autonomen Reviewer geben; `git grep` = nur getrackte Dateien; spawn-Timeout.
- Gate: verify grün (**531**, +8 Tests).
- **Nächster Schritt:** FP.7 (Branch-Push + Draft-PR) oder FP.8 (Kosten-Anzeige, klein).

## 2026-06-20 (6) — FP.5 Onboarding-Assistent für Fremd-Projekte
- **FP.5 fertig** (`/next`): NEU `src/main/onboarding.ts` (pure `buildOnboardingStatus`/`gitignoreCoversEnv`/`vaultIndexStub`/`planStub`, 13 Tests). Banner im Ordner-Tab NUR für ein „nacktes" Fremd-Git-Repo (kein vault/ UND kein CLAUDE.md UND kein .claude/) → **bereits eingerichtetes Projekt (z. B. Prompt-Master mit CLAUDE.md/.claude) bleibt unangetastet** (direkt die User-Sorge adressiert). „Projekt einrichten" legt nur Fehlendes an (vault/index+lessons + PLAN-Stub) + setzt Gate-Vorschlag (userData); `.env`-Warnung nur Hinweis.
- **Sicherheit (Reviewer VERDICT PASS):** Handler macht frischen server-seitigen Re-Check (`applicable` + `hasVault` + `existsSync`) VOR jedem Write → **nie überschreiben**; `CLAUDE.md` wird nie geschrieben; Gate nur in userData (nicht ins Projekt); kein Agent-Pfad. Pfade via path-API, Tokens-only CSS.
- Gate: verify grün (**523**, +13 Tests), test:ui grün (**25**). 
- **Nächster Schritt:** FP.6 (read-only codemap-MCP, groß) ODER FP.7/FP.8 (kleiner).

## 2026-06-20 (5) — FP.4 Diagnose-/Report-Schritt im autonomen Loop
- **FP.4 fertig** (`/next`): Decider darf einen Schritt mit `REPORT:` markieren = reine Analyse → Builder schreibt eine Notiz NUR nach `.steer-notes/`, kein Code-Gate, zählt als bestanden. Löst die „Loop-Falle" (reine Diagnose = kein Diff = Abbruch) aus dem Godot-Praxistest. Pure `parseReportStep`/`reportPathViolations` (`REPORT_DIR`) + git `changedFilesSince`; +6 Tests.
- **Whitelist als getesteter Code erzwungen** (Reviewer fuhr empirische git-Angriffsproben: Path-Traversal `.steer-notes/../src`, rename Note→Code, delete, Lookalike `.steer-notesX/` — alle gefangen): Verstoß → nicht bestanden → `resetHard` verwirft den Commit. Reiner Report setzt `gated` nicht → kann nie auto-gemergt werden. Code-Gate für Code-Schritte unverändert.
- Gate: verify grün (**516**, +6 Tests). Adversarialer Reviewer **VERDICT PASS**.
- **Nächster Schritt:** FP.5 (Onboarding-Assistent für neue Fremd-Projekte).

## 2026-06-20 (4) — FP.3 Verifizierender Builder (gegateter run_gate-MCP)
- **FP.3 fertig** (`/next`): NEU `src/main/steer-tools.ts` — eng gefasstes In-process-MCP `mcp__steer__run_gate`, das NUR den projekt-aufgelösten Gate-Befehl (`selfsteer.runGate`) im aktuellen Worktree ausführt → der autonome Builder verifiziert + korrigiert seine Änderung SELBST im Loop, ohne offenes Shell. Pure `formatGateToolResult` (5 Tests).
- **Sicherheit (Reviewer-bestätigt):** Tool-Schema `{}` + `worktreeDir`/`customGate` per Closure fixiert → Argument-Schmuggel strukturell ausgeschlossen; Bash bleibt gesperrt (`BUILDER_DISABLED`); `mcpServers` nur am Builder-`runQuery` (Decider/Reviewer/Chat sehen es nicht); `customGate` menschlich gesetzt; Worktree-isoliert, no-merge unberührt; best-effort (MCP-Fehler → Loop ohne Tool weiter). [[lessons/builder-verifiziert-via-gate-tool-kein-shell]]
- Gate: verify grün (**510**, +5 Tests). Adversarialer Reviewer **VERDICT PASS** (Sicherheits-Kernfragen alle belegt).
- **Nächster Schritt:** FP.4 (Diagnose-/Report-Schritt als gültiger Loop-Schritt).

## 2026-06-20 (3) — FP.2 Sprach-adaptiver Decider
- **FP.2 fertig** (`/next`): reine `buildDeciderPrompt({isGui, profile, status})` in selfsteer.ts — GUI-Modus = bisherige 6-Punkt-Checkliste + npm-Gate + Engine-Verbote (wortidentisch, Regressionsschutz); Fremd-Modus = generische stack-passende Ziele (Tests/Docstrings/TODO/Lint/Doku) + Profil-abgeleiteter Gate-Satz + Stack-Zeile, OHNE GUI-Pfade. `chooseAutoGoal` nutzt sie (`isGui=repo===appRepoRoot()`, `brainfs.readProjectProfile`). decider.md generalisiert (Fremd-Projekt-Konventionen).
- **Sicherheitsnetz unberührt** (Reviewer-bestätigt): `isSafeAutoGoal`/`PROTECTED_PATHS`/`touchesSecrets`/no-merge/Reviewer-PASS unverändert — der Prompt erweitert nur die Ziel-FINDUNG. forbiddenCommon (Secrets/Lockfiles/CI) ist im Prompt sogar strenger als vorher.
- **Follow-up notiert:** `isSafeAutoGoal`/`PROTECTED_PATHS` sind weiter GUI-zentriert → Fremd-Manifeste (Cargo.toml/go.mod/pyproject) nicht im Nachfilter; bis zur Generalisierung schützen no-merge + manueller Apply (menschliche Verantwortung).
- Gate: verify grün (**505**, +3 Tests). Adversarialer Reviewer **VERDICT PASS**.
- **Nächster Schritt:** FP.3 (verifizierender Builder: gegateter run_gate-MCP, kein offenes Shell).

## 2026-06-20 (2) — FP.1 Projekt-Profil-Detektor (Stufe-2-Wurzel)
- **FP.1 fertig** (`/next`): `src/main/project-profile.ts` — reine `detectProjectProfile` (erkennt JS/TS/Python/Rust/Go/Godot/CMake/Maven/Gradle/Make: Sprache/Framework/Manifest/Gate-Vorschlag) + `formatProfileForContext`, **27 Tests** (Detektor an `builder`/Sonnet delegiert).
- Injektion im **geteilten** `brain-fs.readBrainContext` → das Profil steht VOR jedem Gehirn-Kontext, **eine Wahrheit GUI + Headless-CLI** (nicht nur ipc-Wrapper); aus dem übergebenen cwd (Reviewer = Worktree). +2 brain-fs-Tests.
- Reviewer-Hinweise umgesetzt: `vue`-Substring → `'"vue"'` (Falsch-Positiv); ipc-Cache → brain-fs verlagert (#10 CLI-Konsistenz). **`resolveGate`-Auto-Vorschlag nach FP.5** verschoben (auto-erkannter Befehl braucht menschliche Freigabe).
- Gate: verify grün (**502**). Adversarialer Reviewer **VERDICT PASS** (rein additiv, kein Leak/Crash/Race).
- **Nächster Schritt:** FP.2 (sprach-adaptiver Decider) — baut direkt auf dem Profil auf.

## 2026-06-20 — G5 komplett + Fremd-Projekt-Praxistest (Godot) + Custom-Gate (CG.0–CG.5)
- **G5 Self-Steering-Endausbau fertig:** G5.3 Scheduler (`schedule:get/set/tick` + `userData/selfsteer-schedule.json`
  + Heartbeat in App.tsx, ehrlich nur bei offener App, Reentrancy) · G5.4 Auto-/Scheduler-Läufe schreiben
  `.selfsteer-runs`-Audit (`openAutoRunAudit`) · G5.5 Decision + PLAN. Scheduler live ausgelöst.
  [[decisions/g5-auto-loop-scheduler]]
- **Befund:** autonomer Auto-Loop ist GUI-self-scoped (Fremd-Repos→DONE); manuelle Modi laufen gegen jedes Projekt.
  [[lessons/auto-loop-ist-gui-self-scoped]]
- **Fremd-Projekt-Test (IDLE Game/Godot, sichere Kopie ohne Remote):** Chat-Diagnose >> Loop; GUI diagnostizierte +
  fixte einen **echten verify-Gate-Bug** (Compile-Fehler in `src/` blieben grün) — vom User grün→rot→grün verifiziert.
  Reviewer nutzte das **Projekt-eigene** Gehirn (class_name-Cache-Falle). [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]]
- **Custom-Gate (CG.0–CG.5):** pro Fremd-Projekt konfigurierbarer Gate-Befehl, den `runGate` als Fallback (npm hat
  Vorrang) im isolierten Worktree ausführt; Befehl menschlich getippt (Builder bleibt shell-frei), Auto-Anwenden opt-in.
  CG.5 teilt `.godot`-Import-Cache in den Worktree (`WORKTREE_SHARED_DIRS`). **Live grün bestätigt** an der IDLE-Kopie
  → GUI verifiziert Godot-Fremd-Projekt-Änderungen end-to-end. [[decisions/custom-gate-fremd-projekte]]
- Gate je grün: verify **473**, test:ui **24**. Adversariale Reviewer: alle VERDICT PASS.
- **Offen / nächster Schritt:** Backlog (Builder-Shell-Zugang geparkt, 7.27b Crew, 7.32d Token-Badge, Meilenstein 8
  auf Eis); geprüften Godot-Gate-Fix später ins **echte** IDLE-Repo übernehmen (2 Dateien). User geht Backlog morgen an.

## 2026-06-19 — Eval-Netz 15→22 (7.32b/c) + 2. Companion (Catgirl) + langer Self-Steering-Lauf
- **7.32b** Eval 15→21: Agents/Skills/Notizen-Tabs, Job-Indikator-Leerlauf, Dark/Hell-Toggle. **7.32c** Eval 21→22:
  Session-**Persistenz** headless (save→reload→Drawer→remove). Je Bruch-Probe → Exit 1. [[lessons/eval-suite-haerten-autonomie-netz]]
- **Figuren:** Nonne verworfen; **Catgirl als character-2** im exakten character-1-Stil (via `create_character_state`
  von DevilGirl), 7 Animationen, größen-gematcht; Umschalter Teufel↔Catgirl. [[lessons/figuren-konsistent-pixellab]]
- **Langer Self-Steering-Lauf** (~58 min, 11 Ziele): 6 Branches gemergt (+150 Test-Zeilen, JSDoc, aria, Leerzustände,
  dt. Texte). Agent fand+fixte autonom einen **env-abhängigen Test**. [[lessons/test-darf-nicht-von-ambient-env-abhaengen]]
- Gate je grün: verify 448, test:ui 22.

## 2026-06-17 — 7.31b UI-Politur (Tastatur + Leerzustand) → 7.31 + Block D KOMPLETT
- **7.31b:** Tastatur-Bedienbarkeit: 3 klickbare `div`-Zeilen (Sessions-Item, Diff-Datei, SelfSteer-Verlauf) →
  echte Tastatur-Buttons (`role`/`tabIndex`/`onKeyDown` Enter+Space); **Escape** schließt Overlay-Panels (ChatView
  Sessions/Diff/Lessons/Recap, GehirnView Merk-dir/Editor). Leerzustand `.training__empty` gestylt. Ladeindikatoren
  waren schon flächig da.
- **Review fand FAIL:** neue `onKeyDown` lösten bei Enter/Space auf verschachteltem Button (Löschen/Discard/Undo)
  **doppelt** aus (schlimmster Fall: Session löschen + öffnen, Race) — die Tastatur-Variante der Lesson
  [[audit-trail-perstep-aufklappbar]]. Fix: `if (e.currentTarget !== e.target) return` in allen 3 Handlern. Re-Review PASS.
- **Gate:** verify grün (**401**), test:ui grün (10 = data-verify-Eval). **→ 7.31 KOMPLETT; Block D (Daily-Driver-Politur)
  durch.** Nächster Top-Level-`[ ]` = 8.1 (CachyOS, AUF EIS) → NICHT blind `/next`; Backlog: 7.27b/c, 7.23 prüfen.

## 2026-06-17 — 7.31a strukturiertes, rotierendes Diagnose-Logging
- **7.31a:** [logger.ts](../src/main/logger.ts) — JSONL (`{ts,level,msg,…meta}`), Rotation `app.log`→`.1`→`.2`
  (1 MB × 3, bounded; pure `formatLine`/`shouldRotate` getestet, Logging best-effort/crash-fest). Globale Capture:
  Main `uncaughtException`/`unhandledRejection` (index.ts), Renderer `window.onerror`/`unhandledrejection` → neuer
  `log:write`-IPC (defensiv). Chat-Fehler `agent:error` geloggt — **nur `message`** (keine Secrets/Prompts/Keys).
- **Gate live bewiesen:** Harness löste einen unbehandelten Renderer-Fehler aus → stand in `app.log`
  (app.getPath('logs')); „reproduzierter Fehler nachvollziehbar: true". Rotation per Unit-Test (Ordner läuft nicht voll).
- **Gate:** verify grün (**401**, +4 Logger-Tests), test:ui grün (10), adversarialer Review PASS. **Offen:** 7.31b UI-Politur.

## 2026-06-17 — 7.30c Sprite-Vorschau + Export im Chat (7.30 KOMPLETT)
- **7.30c:** Erzeugte PixelLab-Sprites erscheinen jetzt **inline im Chat** ([ToolBlock](../src/renderer/src/ToolBlock.tsx)
  `SpritePreview`: data-URL-Vorschau, pixelscharf) mit **„💾 Exportieren"** (Save-Dialog kopiert die PNG). Pfade via
  reiner `parseSpritePaths` (transcript.ts, getestet). Neue IPCs `pixellab:read-png`/`pixellab:export`.
- **Sicherheit (Review fand+fixte FAIL):** der erste Guard war ein schwacher Substring-Test (`/pixellab-out[\\/]/`) →
  umgehbar (Geschwister `foo-pixellab-out`, Traversal `../..`). Fix: pure `isPixellabSpritePath` (`path.resolve` +
  **exaktes Pfad-Segment** `pixellab-out` + `.png`), in pixellab.test.ts cross-platform getestet (Forward-Slashes,
  vgl. 8.3-CI-Lesson). Lesson [[vault-viewer-electron-sicherheit]] eingehalten.
- **Ehrlich aufgeschoben:** mask-basiertes Inpaint (`/v1/inpaint` existiert, braucht Mask-Editor) + Symlink-realpath.
- **Gate:** verify grün (**397**), test:ui grün (10), 2× adversarialer Review (FAIL→Fix→PASS). **→ 7.30 KOMPLETT (a/b/c).**

## 2026-06-17 — 7.30b PixelLab-Balance + sauberes Key-Handling
- **7.30b:** `getBalance` ([pixellab.ts](../src/main/pixellab.ts)) ruft `GET /v1/balance` (Form `{"type":"usd","usd":<n>}`,
  per curl verifiziert; Endpoint aus [pixellab-meister-Agent] + Lesson). Neuer `pixellab:status`-IPC: kein Key →
  `{hasKey:false}`, Key+ok → `{balanceUsd}`, Key+Fehler → `{error}`. **Key verlässt den Main-Prozess nie** (Status
  trägt nur hasKey/balance/error), kein Log. [ToolsView](../src/renderer/src/ToolsView.tsx) zeigt „Guthaben ≈ $X"
  und graut die PixelLab-MCP-Tools **ohne Key aus** (Switch gesperrt, „Kein Key").
- **Probe erfüllt:** kein Key → ausgegraut + klare Meldung, kein Crash; Netzfehler bei vorhandenem Key → Warn-Zeile,
  Tools bleiben nutzbar. Key-Quelle an die Tool-Calls angeglichen (`appRepoRoot()`) — „Guthaben sichtbar" == „Tools laufbar".
- **Gate:** verify grün (391), test:ui grün (10), adversarialer Review PASS (Key-Hygiene/Probe). **Offen:** 7.30c Export/Inpaint.

## 2026-06-17 — 7.30a Token-/Kosten-Transparenz im Chat
- **7.30a:** Die SDK-`result`-Message trägt `usage` (`input_tokens`/`output_tokens`) + `total_cost_usd` — wurde
  bisher in [agent.ts](../src/main/agent.ts) `mapSdkMessage` ignoriert. Jetzt neues `AgentEvent {kind:'usage'}`
  (defensiv geparst), ChatView kumuliert pro Session (`usage`-State/Ref) + Topbar-Badge „▦ 12,3k Tok · ≈ $0,08"
  (Tooltip: Max-Abo = Verbrauchs-Indikator, keine echte Rechnung). Persistenz in `ChatSession.usage`.
- **Review fand Blocker:** `parseSession` (sessions.ts) hatte eine Feld-Whitelist → strippte `usage` bei Save UND
  Load → Persistenz-Probe gebrochen. Fix: `usage` defensiv durchreichen + Disk-Round-Trip-Test (beweist die Probe).
- **Gate:** verify grün (**391**, +4), test:ui grün (10), adversarialer Review PASS (nach Fix). Reine Helfer getestet
  (`mapSdkMessage` result→usage, `addUsage`, Round-Trip). **Offen:** 7.30b PixelLab-Balance, 7.30c Export/Inpaint.

## 2026-06-17 — 7.29b Sichtbarer Hintergrund-Job-Indikator + Stop-Regressionsfix (7.29 KOMPLETT)
- **7.29b:** tab-übergreifender Indikator [JobIndicator.tsx](../src/renderer/src/JobIndicator.tsx) (Art · Ziel · Laufzeit
  live · Stop), fixiert unten links, sichtbar während man im Chat weiterarbeitet. Main pusht `jobs:status` bei Start/Ende
  der 4 langen Läufe (selfsteerStart/Loop/Agentic + trainingStart) via `startBgJob`/`endBgJob`; generischer `jobs:stop`.
- **Regressionsfix (durch 7.29a verursacht):** SelfSteerView stoppte via `agent.stop()` — das fasst nach 7.29a nur den
  Chat-Slot an → Self-Steering wäre **unstoppbar** gewesen. Umgestellt auf `jobs.stop()` (bgJob). trainingStop pusht jetzt
  ebenfalls `null` (sonst bliebe der Indikator stehen).
- **Gate:** verify grün (**387**), test:ui grün (10), adversarialer Review PASS (kein Indikator-Hänge-Pfad auf allen
  Stop-Wegen, Single-Slot-Garantie, Identitätsvergleich gegen Race, nur Design-Tokens, reduced-motion respektiert).
  **→ 7.29 KOMPLETT: echtes Multitasking — langer Hintergrund-Job + Chat parallel, sichtbar + stoppbar.**

## 2026-06-17 — 7.29a Chat von Hintergrund-Jobs entkoppeln (Slot-Aufteilung, riskanter Kern)
- **7.29a:** den zentralen `current`-Singleton in [ipc.ts](../src/main/ipc.ts) in **zwei Slots** aufgeteilt: `chatJob`
  (interaktiver Chat-Turn) + `bgJob` (EIN Hintergrund-/Hilfslauf: Self-Steering/Training/Recap/Lessons/Advise/Review).
  Chat ist nicht mehr durch einen laufenden Hintergrund-Job blockiert (und umgekehrt); pro Slot weiter max. einer.
- **Sicherheit:** Worktree-Exklusivität bleibt lückenlos — der 7.15-`begin`-Übergang (idle→running) ist synchron VOR
  jedem `await`, und zwischen `if (bgJob) return` und `bgJob = session` liegt kein Yield-Punkt → in Node atomar, kein
  Durchrutsch. Kein Permission-Prompt-Race (Hintergrund-Läufe laufen `bypassPermissions`/allowAll, fassen die
  pendingPermissions-Map nie an). Apply/Discard weiter über `steerPhase` (kein Doppel-Apply).
- **Methode:** ~25 `current`-Stellen sauber zugeordnet (Chat→chatJob, Folder→beide, Rest→bgJob); `current:`-Feld in
  writeProgress + currentCwd/currentMode unberührt.
- **Gate:** verify grün (**387**), test:ui grün (10), adversarialer Review PASS (Nebenläufigkeits-Fokus, alle 11
  Handler einzeln gegengelesen). **Offen:** 7.29b sichtbarer Hintergrund-Job-Indikator (User-Idee).

## 2026-06-17 — 7.28 cwd per Pfad-Eingabe + Projekt-Switcher (an Builder delegiert)
- **7.28:** [OrdnerView.tsx](../src/renderer/src/OrdnerView.tsx) um **Pfad-Eingabefeld** (tippen/einfügen + Enter →
  `folder.set`), **Zuletzt-Benutzt-Sortierung** (`lastOpened`) und **Pin** (`pinned`, `sortProjects`) erweitert; alles
  localStorage-persistiert. Backend (`folder.set`: statSync-Validierung + busy-Guard) war bereits da. *Probe:* ungültiger
  Pfad → „Ordner nicht gefunden", kein Crash.
- **Orchestrierung:** als „klar spezifiziert + mechanisch" an einen **Builder-Subagenten (Sonnet)** delegiert; danach
  selbst gegateet: toten `inputRef` entfernt (Simplicity), Pin-Hover entrötet (war wie „Entfernen").
- **Gate:** verify grün (**387**), test:ui grün (10), adversarialer Review PASS (Probe am Backend-Vertrag verifiziert,
  Sortierung rein, Persistenz robust). **→ 7.28 abgeschlossen; löst die 7.12-Live-Grenze (Ordnerwechsel ohne Dialog).**

## 2026-06-17 — 7.27 Session-Recap (hybrid, Sonnet 4.6); Subagenten-Crew zurückgestellt
- **7.27a Session-Recap:** „📝 Recap"-Button/Panel in ChatView. **Hybrid:** lokale deterministische Fakten
  ([transcript.ts](../src/renderer/src/transcript.ts) `recapStats`/`formatRecapFacts`/`isTrivialSession`, immer korrekt,
  kostenlos) + LLM-Erzählung via **Sonnet 4.6** (`recap:generate`-IPC) NUR bei echtem Inhalt. *Probe:* leer/trivial →
  „Nichts passiert.", kein LLM-Aufruf (dreifach abgesichert: Renderer-Trivial-Check, Handler `<40`-Guard, Prompt).
  Modellwahl Sonnet (User): On-Demand + selten → Mehrverbrauch vernachlässigbar, Qualität > Haiku.
- **7.27b Subagenten-Crew (Charakter 2): ZURÜCKGESTELLT** — kein Backend (Chat-Agent ohne `Task`-Tool → keine
  parallelen Subagenten, keine `subagent_*`-Events, kein `character-2`-Asset). Kommt mit echter Parallelität (7.29).
- **Gate:** verify grün (**387**, +6), test:ui grün (10), adversarialer Review PASS (Probe lückenlos; ein Plural-Fix
  „1 Tool-Aufruf" gemacht; ein vorbestehendes Slot-Race als außerhalb-Scope notiert). **→ 7.27 abgeschlossen.**

## 2026-06-17 — 7.26a Companion-Stimmung + zwei autonome Headless-Läufe (echt) gemergt
- **7.25b/3:** weiches Zeitlimit `--minutes N` fürs Headless-CLI (`budgetExhausted`, Prüfung ZWISCHEN Schritten);
  live bestätigt (`--minutes 1` → 1 Schritt, dann „Zeitbudget erreicht.").
- **Zwei echte 30-min-Self-Steering-Läufe** gegen das GUI-Projekt (kein Auto-Merge), je kritisch reviewt + gemergt:
  (1) reduced-motion, `--text-dim`-Fix, Akzent-Tokens, ToolsView-Cleanup; (2) `App.css` **0 hartkodierte Farben**
  (`--shadow-strong`, `var(--c-*)`). Beweis: die App verbessert sich headless selbst, gate+review-gated, Mensch merged.
- **7.26a/Kern:** [mood-state.ts](../src/renderer/src/sprite/mood-state.ts) rein/getestet (`deriveMood`/`outcomeOf`/
  `pushOutcome`): Erfolgssträhne → happy, ≥2 Fails in Folge → worried, sonst neutral; `aborted` zählt nicht.
- **7.26a/UI:** `useMood`-Hook (live) + CSS-Tint via `data-mood` (nur saturate/brightness) + Stimmungs-Sprechblasen
  (`moodLineFor`, Vorrang bei Wechsel) in der Live-Figur (`SpriteDebug`). Design: Sprechblase + Tint, kein neues Asset.
- **Gate:** verify grün (**370**), test:ui grün (10), adversarialer Review PASS (kein Render-Sturm, Drosselung intakt,
  rAF-Loop ungebrochen).
- **7.26b (Idle-Erinnerungs-Hinweis):** neuer `brain:lessons`-IPC (global+Projekt-Index → geparst, dedup) +
  reiner Matcher [reminder.ts](../src/renderer/src/sprite/reminder.ts) (`keywordsFrom`/`pickReminder`, Schwelle Score≥2) +
  `useIdleReminder`/`useRecentTrouble`: nach >12 s Leerlauf zeigt die Figur EINE zum letzten Fehler passende Erinnerung;
  kein Kontext/kein Treffer → schweigt (Probe). verify grün (**381**), test:ui grün, Review PASS (Lifecycle-Guard ergänzt).
  **→ 7.26 KOMPLETT.** Offen: Stimmung/Hinweis im laufenden Betrieb visuell abnicken.
- Backlog `Verbesserungen.md` abgehakt (Erledigt-Status-Block, ehrlich nach Beleg).

## 2026-06-16 — Fix: Windows-CI rot (repoToplevel-Test, 8.3-Kurznamen)
- **Befund (aus CI-Logs):** windows-latest rot seit 7.23 — der `repoToplevel`-Test verglich `git --show-toplevel`
  (Langname `runneradmin`) gegen `os.tmpdir()` (8.3-Kurzname `RUNNER~1`); `realpathSync` löst 8.3 nicht auf →
  Assertion rot. Reiner Test-Bug, Produktivcode korrekt. Lokal unsichtbar (kurzer Username).
- **Fix:** beide Seiten über git vergleichen (`repoToplevel(sub) === repoToplevel(dir)`). verify grün (**348**).
- **Disziplin-Notiz:** CI nach Pushes prüfen (war auf rote Windows-CI gepusht, weil `gh` nicht eingeloggt).
  [[lessons/windows-ci-8punkt3-tmpdir-vs-git]]

## 2026-06-16 — Phase 4 Block B: 7.25 Vorschlags-Modus (advisory Decider)
- **7.25:** `selfsteerAdvise` führt den Decider **read-only** auf dem Ziel-Repo aus (nur Read/Glob/Grep, kein
  Worktree/Apply/Phase/MCP) → schlägt den nächsten Schritt vor (`parseNextStep` → step/done). UI: „💡 Vorschlag"
  im Einzelschritt füllt nur das Aufgabenfeld (führt NICHTS aus). Senkt die Vertrauensschwelle (Mensch entscheidet).
  Gate grün (**348**) · test:ui 10/10. Reviewer **VERDICT PASS** (Read-only wasserdicht, selfSteer unangetastet,
  kein Regress). [[lessons/vorschlags-modus-advisory-decider]]
- **Block B Kern komplett** (7.23 Fremd-Projekte · 7.24 Eval-Suite · 7.25 Vorschlags-Modus). Offen: 7.25b geplante
  Läufe (Architektur-Entscheid: In-App-Scheduler vs. Headless-Einstieg). Nächstes: Block C (Charakter) / Block D.

## 2026-06-16 — Phase 4 Block B: 7.24 Eval-Suite für die GUI (Selbstschutz)
- **7.24:** die 7.18-UI-Eval als **opt-in Gate-Schritt** — `deriveGateSteps` hängt nach `build` ein
  `gate:eval`-Skript an (falls vorhanden); GUI: `gate:eval` = `node scripts/ui-verify.mjs`. Fremd-Projekte ohne
  überspringen. Eval-Suite 4→**10 Invarianten**. Ein Self-Steering-Lauf, der eine UI-Invariante bricht, wird
  jetzt abgelehnt (ui-verify exit 1 → Gate rot → main unberührt). Gate grün (**348**) · test:ui/gate:eval 10/10.
  Reviewer **VERDICT PASS** (Live-Probe: Fake-Tab → rot; opt-in, nach build, isoliert, kein Regress).
  [[lessons/eval-suite-als-gate-schritt]]

## 2026-06-16 — Phase 4 Block B: 7.23 Self-Steering auf Fremd-Projekte (Killer-Kombi)
- **7.23:** Self-Steering generalisiert vom GUI-Repo auf **jedes gewählte Projekt** (`targetRepo()` = Git-Toplevel
  des cwd, sonst GUI-Fallback; in `selfSteer.repo` eingefroren). **Basis-Branch** nicht mehr hart `main`
  (`currentBranch` → `selfSteer.baseBranch`, durch alle getDiff/applyChange/Worktree-Update gefädelt). **Gate aus
  `package.json` abgeleitet** (`deriveGateSteps`; kein Skript → `gated:false` + Hinweis). **Kein Auto-Apply ohne
  Gate.** Agenten immer aus GUI-Repo. **Undo** am `entry.repo`. UI: Ziel-Repo-Badge. Gate grün (**347**, +Temp-Git:
  applyChange(master)+revert, Gate-Ableitung) · test:ui grün. Reviewer **VERDICT PASS** (Fremd-`main` makellos,
  baseBranch-Threading vollständig, node_modules-Junction sicher, kein Regress). Engine end-to-end getestet;
  voller In-App-Lauf = Live-Grenze (Login). Abnahme-Sandbox: `c:\tmp\selfsteer-sandbox`.
  [[lessons/self-steering-fremd-projekte]]

## 2026-06-16 — Live-Test Block-A-Self-Steering (Vertrauensaufbau vor Block B)
- **Test 1 (Einzelschritt, harmlose Doku-Edit):** voller Loop sauber — Builder → Gate grün → Reviewer **PASS**
  (mit per Read/Grep belegten Befunden) → Verwerfen; `main` unberührt. ✓
- **Test 2 (#ff0000 in App.css — sollte FAIL provozieren):** der **Builder lehnte selbst ab** (kennt die
  CLAUDE.md-Token-Regel) → kein Diff → Reviewer nicht erreicht. **Verteidigung in der Tiefe** (Builder = Linie 1,
  Memory-Reviewer = Linie 2). Stärkere Sicherheitsaussage als ein Reviewer-FAIL.
- **7.21-Reviewer-Lesson-Intake per Assembly-Proof bestätigt:** der Reviewer-Kontext = Selbst-Kern + globale
  Lessons + Worktree-Projekt-Index inkl. `design-tokens-theme-system` (+ Datei zum Read da).
- **Gefundener + gefixter Bug:** `isClean` zählte untracked mit → Auto-Stub blockierte Folge-Lauf (s. u.).
- **Mini-Backlog:** GUI-Lesson-Index > `INDEX_MAX_CHARS` (18,5k > 12k) → wird gekappt; `/dream` knapp halten.

## 2026-06-16 — Fix: Self-Steering blockierte sich selbst (isClean + untracked)
- **Befund (beim Live-Test):** nach jedem Self-Steering-Apply/Discard schreibt die 7.8-Auto-Write-back einen
  Stub nach `vault/daily/` (untracked) → `isClean` (`git status --porcelain`) zählte untracked mit → der
  NÄCHSTE Lauf wurde mit „Live-Ordner hat uncommittete Änderungen" geblockt. Self-Blocking.
- **Fix:** `isClean` ignoriert jetzt untracked (`--untracked-files=no`) — nur getrackte Änderungen blockieren
  (untracked sind nie im Worktree-Branch, Merge/Rollback fassen sie nicht an; Apply-Kollision scheitert ohnehin
  sicher via 7.16). Fixt zugleich Block B (Fremd-Repos mit Build-Artefakten). Gate grün (**338**).
  [[lessons/selfsteer-isclean-untracked]]

## 2026-06-16 — Phase 4: 7.22c Auto-Lesson-Vorschlag (+ Block A komplett)
- **7.22c:** Button „💡 Lessons" im Chat → LLM-Extraktion über den Verlauf (`transcriptToText` →
  `lessons.suggest`) → 0–2 editierbare Kandidaten → `lessons.save` ins Projekt-Gehirn (cwd/vault/lessons) oder
  globale Gehirn (`writeGlobalLesson`). Pure `parseLessonCandidates` (robust) + `buildLessonDoc`
  (DRY-Refactor, byte-identisch zu buildGlobalLesson). Gate grün (**338**, +8) + test:ui grün. Reviewer
  **VERDICT PASS** (pfad-sicher, crash-fest, kein 7.22-Regress); Mini-Nit (Index→Referenz) gefixt.
  [[lessons/auto-lesson-vorschlag-ui]]
- **Block A (Universelles Gehirn) komplett** (7.19–7.22c): liest projektübergreifend, schreibt self-service +
  per Klick, prüft gegen vergangene Fehler, lernt aus eigenem Scheitern. Nächstes: Block B (7.23 Self-Steering
  auf Fremd-Projekte).

## 2026-06-16 — Phase 4: 7.22b Lernen aus Self-Steering-Fails
- **7.22b:** gescheiterte Läufe (`completed===0`, vorher still verworfen) hinterlassen jetzt einen Fehler-Stub
  (`buildFailNote` = Reason + gescheiterte Schritte) via 7.8-Stub-Infra → schließt das 7.17-Audit-Loch, Lern-
  grundlage fürs `/dream`. Genau ein Stub/Lauf, best-effort, nur bei `completed===0`. Gate grün (**330**, +3).
  Reviewer **VERDICT PASS** (kein Doppel-Stub/Spam/Regress). [[lessons/lernen-aus-fails-stub]]

## 2026-06-16 — Phase 4: 7.22 Agent-native globale Schreib-Seite (`merke_global`)
- **7.22 (Block A, schließt 7.20-Schreib-Kreis):** in-process-MCP `mcp__gehirn__merke_global` schreibt eine
  projektübergreifende Lesson nach `app-brain/lessons/` (+ Index, idempotent) — aus JEDEM Projekt, schaltbar in
  Werkzeuge, auto-allow/deny via disabledTools. Pure Builder in [brain.ts](../src/main/brain.ts), IO + MCP in
  [gehirn-tools.ts](../src/main/gehirn-tools.ts), Wiring in [ipc.ts](../src/main/ipc.ts). Gate grün (**327**, +9).
  **Reviewer fand echten FAIL** (Titel „index" überschrieb den kuratierten Index → Datenverlust); gefixt
  (reservierter Slug `index`→`index-lesson` + Test), **Re-Review PASS**. [[lessons/merke-global-mcp-schreibtool]]

## 2026-06-16 — Fix: Gehirn-Tab (Graph-Erstdarstellung + Wikilink-Fehlzähler)
- **Graph-Erstdarstellung:** `VaultGraph` rendert das `wrapRef`-Element jetzt IMMER (Leerzustand als Kind) →
  ResizeObserver hängt sich beim ersten Mount an + misst korrekt (vorher blieb die Größe auf 800×500, weil
  der Mount mit leeren Daten am Leer-Div ohne Ref vorbeilief). + nur >0-Messwerte übernehmen.
  [[lessons/resizeobserver-ref-conditional-mount]]
- **„13 kaputte Wikilinks":** 12 davon waren Doku-Beispiele in Code (`` `[[slug]]` ``); `extractWikilinkTargets`
  überspringt jetzt Inline-Code + Fences. 1 echter Querverweis (`app-brain/…`, außerhalb des Vaults) → als
  backtickter Pfad. Verbleibend: 0. Gate grün (**318**, +1 Test).

## 2026-06-16 — Phase 4: 7.21 Memory-gestützter Reviewer
- **7.21 (Block A):** Die 3 Self-Steering-Reviewer bekommen jetzt die Lessons-Karten (Global + Worktree-Projekt)
  in den Kontext (`readBrainContext` um cwd-Parameter erweitert, `readBrainContext(wt.dir/ss.dir)` statt nur
  `core.md`) und prüfen den Diff GEGEN vergangene Fehler; [reviewer.md](../.claude/agents/reviewer.md)
  angewiesen (Gehirn-Abgleich, FAIL mit Slug). Builder/Planner/Decider unberührt. Gate grün (**317**). Reviewer
  **VERDICT PASS** (genau 3 Stellen, Worktree-cwd, kein Dashboard-Regress, nur Karten). Verhaltens-Gate
  live-verifizierbar. [[lessons/memory-gestuetzter-reviewer]]

## 2026-06-16 — Phase 4: 7.20 Projektübergreifendes (globales) Gehirn
- **7.20 (Block A, Moat):** Globale Lessons-Schicht `app-brain/lessons/` (index.md + 3 echte Seeds:
  doer-not-judge, leitplanke-als-code, index-first-retrieval). `composeBrainContext` auf Schichten
  (`BrainLayer[]`) umgestellt; `readGlobalBrainIndex` liest aus dem App-Repo → **immer da, egal welcher
  Ordner**. Dashboard-Kontext jetzt 3-lagig: Selbst-Kern + Globales Gehirn + Projekt-Gehirn (cwd).
  Index-First, Kappung pro Schicht. Gate grün (**317**). Reviewer **VERDICT PASS** (Kern einmal, global
  wirklich projektübergreifend, Refactor vollständig). Schreib-Seite („merk dir global") → 7.22.
  [[lessons/globales-gehirn-schichten]]

## 2026-06-16 — Phase 4 Start: 7.19 Pro-Projekt-Gehirn beim Ordnerwechsel
- **7.19 (Fundament Block A):** Der Projekt-Index folgt jetzt dem cwd. Reine `resolveProjectBrain(cwd,home,exists)`
  ([brain.ts](../src/main/brain.ts)): cwd-eigenes `vault/index.md` zuerst (+ `PLAN.md`-Pointer), sonst bei
  cwd===home das GUI-Heimat-Gehirn, sonst keiner (nur Selbst-Kern + CLAUDE.md via SDK). `composeBrainContext`
  +`planPath`-Pointer (Index-First: nur Pfad). Dünne IO `readProjectBrain` in [ipc.ts](../src/main/ipc.ts),
  nur Chat-Send betroffen. Gate grün (**316**, +5). Reviewer **VERDICT PASS** (Selbst-Kern immer da, alte
  „immer GUI-Vault"-Logik weg, Probe bestanden). [[lessons/pro-projekt-gehirn-cwd]]

## 2026-06-16 — Phase 3 KOMPLETT: 7.18 Agent-native UI-Verifikation 🎉
- **7.18 (4.2 ⭐):** `data-verify`-Attribute (Tab/Stream/Self-Steer-Phase/Sessions/Diff-Panel + Sidebar-Tabs)
  + `scripts/ui-verify.mjs` — startet die ECHTE gebaute App via Playwright `_electron` (echtes window.api,
  kein Mock), liest `data-verify` headless, prüft 4 Invarianten. `playwright-core` devDep (kein Browser-
  Download), `test:ui`-Skript (NICHT in verify/CI). Ersetzt das fragile Screenshot-Scraping. Gate: ui-verify
  4/4 grün + verify 311 grün. Reviewer **VERDICT PASS** (Ehrlichkeit empirisch: vertippter Selektor → Exit 1).
  [[lessons/agent-native-ui-verify-playwright]]
- **Phase 3 (Autonomie-Fundament) abgeschlossen** (7.14–7.18): testbare Loop-Logik · Zustandsautomat ·
  echtes Rollback · Audit-Trail · agent-native UI-Verifikation. Nächster Block: Phase 4 (Cockpit-Reife) bzw.
  G5-Self-Steering-Endausbau.

## 2026-06-15 — Phase 3: 7.17 Belastbarer Audit-Trail
- **7.17 (#8):** `SelfSteerHistoryEntry` + `pushed/stoppedReason/perStep[]/diffSnapshot` (+ `SelfSteerStepRecord`).
  Beide Loops akkumulieren `perStep` (Titel/passed-failed/verdict/attempts) + `stoppedReason` auf `selfSteer`;
  apply/discard schreiben Audit-Felder (Diff via reiner `clampSnapshot` gekappt, discard liest VOR Worktree-
  Entfernen). UI: Verlauf-Zeilen aufklappbar (Ende-Grund · SHA+gepusht · Schritte · Diff), Altdaten crashfrei.
  Gate grün (**311**, +3). Reviewer **VERDICT PASS** (kein Off-by-one, rein additiv). *Backlog:* completed===0
  ohne Eintrag (vorbestehend). [[lessons/audit-trail-perstep-aufklappbar]]

## 2026-06-15 — Phase 3: 7.16 Echtes Rollback (Git-Sicherheit, riskantester Schritt)
- **7.16 (#3/#4):** `applyChange` gehärtet — Branch vor Merge im Worktree gegen `main` aktualisieren,
  jeder Merge-Fehler → sofort `git merge --abort` (main NIE halb-gemergt); `preMergeSha`/`mergeSha`
  zurückgeben. **Rollback:** `selfsteerUndo` → `revertMerge` (`git revert -m 1` + Push, kein Force),
  reiner Guard `canRevert` (nur jüngster Apply = Spitze von main) + `markReverted`; UI „↩ Rückgängig"-
  Button. Gate grün (**308**, +8 inkl. 2 Temp-Git-Integrationstests: Happy-Round-Trip + Konflikt→main
  makellos). Reviewer **VERDICT PASS** (Garantien per echten Git-Proben bestätigt).
  [[lessons/echtes-rollback-merge-abort-revert]]

## 2026-06-15 — Phase 3: 7.15 Self-Steering-Zustandsautomat
- **7.15 (Big-Bet b, #7):** Reiner Reducer `steerTransition` (Phasen `idle|running|awaiting|applying`) in
  [selfsteer.ts](../src/main/selfsteer.ts) + Modul-State/`steerDispatch` in [ipc.ts](../src/main/ipc.ts),
  verdrahtet in allen 7 Self-Steering-Handlern. **Geschlossener Bug:** zweiter Start während `awaiting`
  überschrieb `selfSteer` → Worktree-Leak; Apply mitten im Lauf. Jetzt überlappende Start-/Apply-Calls
  sauber abgelehnt. Gate grün (**300**, +7 Transitions-Tests). Reviewer **VERDICT PASS** (Invariante,
  kein Deadlock/Reentrancy, Leitplanken intakt). [[lessons/selfsteer-zustandsautomat]]

## 2026-06-15 — Phase 3 Start: 7.14 Self-Steering-Loop-Logik extrahiert + getestet
- **7.14 (Big-Bet a):** Die inline-Loop-/Übergangslogik aus [ipc.ts](../src/main/ipc.ts) (`selfsteerStartLoop`
  + `selfsteerStartAgentic`) in **5 reine, testbare** Funktionen in [selfsteer.ts](../src/main/selfsteer.ts)
  gezogen: `normalizeLoopSteps`, `decideFixedStep`, `classifyAttempt`, `formatDoneList`, `finalizeLoop`.
  Seiteneffekte (runQuery/git/Events) bleiben im Handler; nur die **Entscheidungen** sind jetzt rein.
  Gate grün (**293**, +16 Tests). Adversarialer Reviewer (frischer Blick): **VERDICT PASS** — verhaltens-
  erhaltend (7 Kriterien geprüft). Voraussetzung für 7.15 (Zustandsautomat) + 7.16 (Rollback).
  [[lessons/selfsteer-loop-logik-extrahiert]]

## 2026-06-15 — Daily-Driver-Meilenstein: P1–P4 komplett (7.8–7.13) + Phase-3-Plan 🎉
- **7.8 Auto-Write-back ins Gehirn:** Self-Steering-/Trainings-Läufe schreiben kuratierbare Stubs nach
  `vault/daily/` (pure `buildWritebackStub` + dünne `writeBrainStub`). Live: Discard-Lauf → Stub im Gehirn-Tab.
  [[lessons/auto-writeback-gehirn]]
- **7.9 Decision Cockpit-Daily-Driver:** Nordstern „GUI täglich nutzen wie VSCode". Kernbefund: Chat war
  One-Shot ohne Gedächtnis. Priorität P1→P4 abgenickt. [[decisions/cockpit-daily-driver]]
- **7.10 Multi-Turn + Persistenz:** SDK-`session_id` fangen → `resume`; `sessions.ts` (pfadsicher) speichert
  Verlauf in `userData/sessions/`; Verlauf-Drawer. Live: 4711→+3=4714; Neustart→+5=1239 resumed.
  [[lessons/chat-sessions-multiturn-persistenz]]
- **7.11 Bash als Werkzeug** (default aus, permission-gated, Befehl im Prompt; Shell nur im prompted Chat,
  nicht in bypass/autonom). Live: Agent fixte .env-Warnung selbst (chmod-No-Op erkannt → icacls → „schon
  sicher"). [[lessons/bash-werkzeug-im-chat]]
- **7.12 Diff-Ansicht** „Änderungen"-Panel (git status + `DiffView` + per-Datei-Rücknahme); `gitwork.ts`
  (pure `parseStatus` + git-IO, Integrationstest mit echtem git). Live-Grenze: cwd nur per nativem Dialog
  setzbar. [[lessons/diff-ansicht-chat-edits]]
- **7.13 Packaging** electron-builder → portable + NSIS (~125 MB). Kernfix **`asar: false`** (SDK bündelt+
  spawnt `claude.exe`, aus asar nicht startbar). Live: gepackte App startet + Chat OK. [[lessons/packaging-electron-builder]]
- **Phase 3 geplant** (7.14–7.18): Loop-Logik extrahieren+testen · Zustandsautomat · echtes Rollback
  (`merge --abort`+Pre-Merge-SHA) · Audit-Trail · `data-verify`+Playwright. Quelle `Verbesserungen.md`.
- **Offen / nächster Schritt:** `/next` → **7.14** (Self-Steering-Loop-Logik extrahieren + testen). Polish-
  Backlog: cwd per Pfad-Eingabe (macht 7.12-Panel live-testbar), App-Icon (Pixel-`.ico`). Alle Commits
  gepusht (`…→5b1e645`). Verify durchgehend grün (zuletzt 277).

## 2026-06-15 — Phase-1-Rest: CI + Node-Pin + CSP + Tastatur-Fokus ⚙️
- **CI** (`.github/workflows/ci.yml`): `verify`+`build` auf **windows + ubuntu**, Node 20 (= Electron-31-
  Linie gegen die „Node-24-lügt"-Falle), `npm ci --ignore-scripts` (node-pty-Nativebuild für JS/TS-Gate
  unnötig + plattform-flaky). Validiert das GitHub-Backup + nimmt M7-Cross-Platform vorweg.
- **`engines.node >=20`** + **`.nvmrc` 20** (permissiv — lokaler Node 24 bleibt nutzbar; CI fährt 20).
- **CSP** (`index.ts` `onHeadersReceived`): strikt NUR im paketierten Build (Dev unangetastet, sonst
  bräche Vite-HMR) — letzte Verteidigungslinie hinter contextIsolation. Beim Packaging verifizieren.
- **`:focus-visible`** global in App.css (Tokens `--c-cyan`/`--ow`) → App ist jetzt sichtbar
  tastaturbedienbar (vorher 0 Fokus-Stile). Gate grün (249 Tests + build).

## 2026-06-15 — Größter Hebel: Leitplanken hart + app-brain wahr 🛡️
- **Audits ausgewertet** (Voll-Audit 6 Bereiche + Gehirn-Audit + Wissensarchiv) → konsolidiert in
  `Verbesserungen.md`. Kernmuster: **„versprochen ≠ erzwungen"**. Diesen Hebel umgesetzt:
- **Enforcement (Code, nicht Prompt):** MCP-Gating (`canUseTool` prüft `disabledTools` vor Auto-Allow;
  PixelLab-Tools jetzt sichtbar+schaltbar in der Werkzeuge-Ansicht) · Apply: Secrets nie anwendbar
  (`touchesSecrets` +Test), Schutzdateien beim manuellen Apply **bestätigungspflichtig** (`force`) ·
  `READ_ONLY_DISABLED` als eine Quelle · `current=session` erst vor `try` (kein Busy-Verklemmen).
- **app-brain nachgezogen** (war veraltet → selbstverstärkendes Risiko): architecture.md + capabilities.md
  kennen jetzt selfsteer/Training-Backend/in-process-MCP. Toter Wikilink `[[self-steering-gui-endstate]]`
  (3×) → Vault-Seite. Lektion: [[lessons/leitplanke-als-code-nicht-prompt]].
- **Befund:** Audit-Subagenten widersprachen sich (Reviewer-„Bash"-Loch war Fehlbefund — `tools` lässt
  nur die 7 Built-ins zu) → vor dem Fix am Code verifiziert. Gate grün (249 Tests + build), `f748b86`.

## 2026-06-15 — Chat-Anhänge + PixelLab-Tools im Chat (Figur ausproduzieren) 🎨
- **Wunsch:** im Chat Bild anhängen + pixellab-meister bitten „4 Richtungen + animiert" (getrennt vom Training).
- **Bild-Anhänge** im Composer (📎 → Datei-Dialog → Chips → `attachments`; ipc hängt Pfade an den Prompt,
  Agent sieht sie per Read/Vision). **In-process-MCP `pixellab`** (`createSdkMcpServer`/`tool`, zod):
  generate/rotate/animate — Handler im Main rufen PixelLab-REST, **Key bleibt im Main, kein Agent-Bash**;
  `mcp__pixellab__*` auto-allow. Output → `pixellab-out/` (gitignored). Lektion:
  [[lessons/in-process-mcp-chat-faehigkeiten]].
- **REST live verifiziert:** `rotate` süd→ost liefert dieselbe Figur gedreht (konsistent, per Vision geprüft),
  `animate` 4 Frames; Input = rohes base64 (kein `data:`-Prefix → sonst HTTP 500). +6 Tests (245 grün), `ed7abc6`.
- **Offen:** Happy-Path im Chat (user-getrieben).

## 2026-06-15 — Training-Backend-Runner (Training läuft echt aus der GUI) 🏋️
- Befund: „starte Training" im Chat ging nicht — der eingebaute `runQuery`-Agent hat **bewusst kein Bash/
  Task/PixelLab** → konnte den Loop nicht fahren (stoppte ehrlich statt zu faken). Auftrag wurde korrekt
  gespeichert (kein Speicher-Bug). Lektion: [[lessons/training-backend-runner-nicht-chat-agent]].
- Fix: Training als **Main-Prozess-Pipeline** (wie Self-Steering). `src/main/pixellab.ts` (REST, Key aus
  `.mcp.json`) · `ipc.ts training:start` (Producer-`runQuery` → PixelLab-REST → **separater** Judge-`runQuery`
  = Doer≠Judge → stats/brain/progress) · `training:stop` · TrainingView „Training starten"/Stop + Live-Log.
- +10 Tests (237 grün), build grün, `eeafbbf` gepusht. **PixelLab-REST live verifiziert** (32×32 PNG aus dem
  Main). Auftrag wieder auf `queued` für den User-Test des Buttons.
- Vorher (14.6.): `training`-Skill (`fdba970`) + erster pixellab-meister-Lauf (Score 60) — Skill bleibt als
  Orchestrator-Pfad gültig.

## 2026-06-14 — G5.5: Self-Steering autonom (agentischer Loop + Selbstkorrektur) 🤖🔁
- **decider-Agent** (opus/max, read-only) entscheidet je Iteration den nächsten Schritt ODER `DONE`
  (`parseNextStep`); kein fester Plan. Loop auf EINEM Branch, **Cap 8**: Decider→Builder→Gate→Reviewer
  (`getDiffSince` = Schritt-Netto-Diff). **Selbstkorrektur 1×** (Builder bekommt Fehlerursache); sonst
  Schritt verwerfen (`resetHard`) + Decider weiter. Branch = nur verifizierte Schritte; `completed=0`→auto-discard.
- Abschluss **immer manuell**. UI: „Autonom"-Schalter (Ziel-Modus), dynamischer Tracker, Korrektur-Anzeige, Stop.
- +4 Tests (227 grün), build grün, `ba39918` gepusht. **Agentisch-E2E** (echt, 65s): iter1 Schritt→Gate grün→
  Reviewer pass→iter2 `DONE`; kumulativer Diff korrekt; discard→`main` makellos. **Leiter G5.1–G5.5 komplett.**
- **🎉 Happy-Path autonom live (echte UI):** Ziel → „Autonom" an → Decider→Gate grün→Reviewer PASS→`DONE` →
  manueller Apply → Merge auf `main` (`aa5951c`+`9c5c75b`). **Erste autonome agentische Selbst-Übernahme.**
- **UX-Fix** (`774fe69`): `.selfsteer` `height:100%`→`flex:1` (wie andere Views) → Body scrollt wieder
  (Diff/Verlauf waren abgeschnitten, keine Scrollbar). Siehe [[decisions/gehirn-architektur]].

## 2026-06-14 — G5.4: Self-Steering Mehrschritt-Loop (Ziel→Plan→Schritte) 🔁
- **Planner-Agent** (opus/max, read-only) zerlegt ein ZIEL in ≤5 Schritte (`parsePlan`); nach **Freigabe**
  laufen sie sequentiell auf EINEM Branch: je Schritt Builder→Gate→Reviewer (prüft `getStepDiff`).
  Stopp bei Gate rot / Reviewer≠PASS / keine Änderung / Stop-Button / Cap 5.
- **Atomar:** `resetHard` hält den Branch auf nur verifizierten Schritten; am Ende kumulativer Diff →
  **manueller** Apply (1 Merge+push) oder Verwerfen; `completed=0`→auto-discard. Kein Auto-Apply im Loop v1.
- UI: Modus-Umschalter Einzelschritt/Ziel, Plan-Freigabe, Schritt-Tracker (○/⏳/✓/✖) + Live-Streams, Stop.
- +5 Tests (223 grün), build grün, `dd423fe` gepusht. **2-Schritt-Loop-E2E** (echt, 60s): `getStepDiff`
  inkrementell, `getDiff` kumulativ (beide Schritte), Reviewer pass, discard→`main` makellos.
- **🎉 Happy-Path Mehrschritt live (echte UI):** Ziel → Planner (1 sinnvoller Schritt) → Loop (Gate grün,
  Reviewer PASS) → manueller Apply → atomarer `--no-ff`-Merge auf `main` + gepusht (`734e7da`+`640ade9`);
  Verlauf `applied/pass/steps:1`; Neustart instant. **Erste Mehrschritt-Loop-Selbst-Übernahme.**
- **Offen:** G5.5. Siehe [[decisions/gehirn-architektur]].

## 2026-06-14 — G5.3: Self-Steering Auto-Anwenden (Opt-in, sicher) 🤖
- **Opt-in-Schalter** „Auto-Anwenden bei PASS" (`localStorage`, Kill-Switch via Ref = wirkt mitten im Lauf).
  Feuert **nur** bei Reviewer-`pass` UND ohne **Schutzpfade** (selfsteer/ipc/platform/agent.ts, package.json,
  `.env*`, `.mcp.json`, build-config → erzwingen manuelle Freigabe auch bei PASS).
- **Defense-in-Depth:** Main erzwingt Verdict+Schutzpfade erneut (`apply(auto)`) — UI kann auto nicht
  durchdrücken; manuelles Anwenden unverändert. **Countdown-Neustart** (abbrechbar) + Transparenz-Banner +
  „auto"-Tag im Verlauf. `touchesProtectedPaths` rein/testbar.
- +7 Tests (218 grün), build grün, `d2c0a29` gepusht. **Schutzrail-E2E** (echter Builder editiert
  `platform.ts`, 29s): Auto-Anwenden blockiert, `main` makellos, `.bin` intakt.
- **🎉 Happy-Path live (echte UI):** Schalter an → Builder editierte `capabilities.md` → Gate grün →
  Reviewer PASS → **automatisch auf `main` übernommen + gepusht** (`4c34d6e`+Merge `753d5a3`), Countdown
  abgebrochen, Worktree sauber. **Erste autonome Selbst-Übernahme** — GUI erweitert ihr Gehirn ohne Apply-Klick.
- **Offen:** G5.4 (autonomer Mehrschritt-Loop). Siehe [[decisions/gehirn-architektur]].

## 2026-06-14 — G5.2: Self-Steering Reviewer (Doer≠Judge) + Verlauf 🔍
- **Reviewer-Agent** prüft den Diff nach grünem Gate, BEVOR der User freigibt — frischer Blick ohne
  Autor-Kontext (eigener `runQuery`, `reviewer`-Agent opus/max). **Read-only erzwungen** via
  `disabledTools:['Write','Edit']` (catalog liest `tools:` nicht); zweite Sicherung: Merge nimmt nur den
  bereits committeten Branch, Review-Edits erreichen `main` nie.
- `parseVerdict` (letztes `VERDICT: PASS|FAIL`, advisory) + **Verlauf** in `userData/self-steer-history.json`
  (kein Repo-Dirty), Outcome `applied`/`discarded`/`gatefail` + Urteil. SelfSteerView: Reviewer-Stream,
  Verdict-Badge, Verlauf-Liste; Flow `gate→review→diff`. +10 Tests (211 grün), build grün, `a96a567` gepusht.
- **Live-E2E erfolgreich** (echte LLM-Calls, 64s): Builder→Gate grün→Reviewer **read-only** (nur `Read`,
  Write/Edit assertiert blockiert)→`VERDICT: PASS`→`parseVerdict`=`pass`→Discard→`main` makellos, `.bin` intakt.
- **Offen:** G5.3 (mehr Autonomie). Siehe [[decisions/gehirn-architektur]].

## 2026-06-14 — Gehirn-Recherche + Architektur-Entscheidung 🧠
- Recherchiert (User-Vorbilder): **llm_wiki** (nashsu, Hauptvorbild), **ECC** (affaan-m),
  Video **„Obsidian + Claude Code: zweites Gehirn"** (Ivanov, via `/watch` analysiert).
- **Entscheidung** [[decisions/gehirn-architektur]]: zweischichtig (zentrales Selbst-Gehirn +
  Projekt-Gehirn), Markdown+Wikilinks, **Retrieval statt Voll-Dump**, selbst-pflegend; Roadmap G1–G5,
  Self-Steering = Finale ([[self-steering-gui-endstate]]). Quellen: [[sources/llm-wiki]] ·
  [[sources/ecc-agent-os]] · [[sources/obsidian-zweites-gehirn-video]].
- Befund: unser `vault/` ist **schon llm_wiki-förmig** (purpose/schema/index/log + decisions/lessons/
  sources/concepts + Wikilinks) → ~60% fertig; wir evolvieren statt neu zu bauen.
- **Nachtrag (User-Input `Prompt_Master/knowledge`):** Anthropic-CwC-Talks [[sources/anthropic-cwc-talks]]
  bestätigen die Architektur (E1.4: vault=Memory Store, /dream=Dreaming, …) → Plan **unverändert, nur
  geschärft** (G2 = Memory-Store-Muster Index→grep; /dream an V5 ausrichten; Selbst-Gehirn via CLAUDE.md+Skills).
- Auch in M3/M4-Buchhaltung: davor 3.x-Feintuning erledigt (Modell/Thinking/Effort-Regler +
  Ordner-Verwaltung; pixellab-meister-Agent + Vollbild-Hintergrund).

## 2026-06-14 — M5 fertig: Char-1 voll animiert · 5.4 Sprechblasen · PixelLab-Hintergrund 🔥
- **5.3 [x]** Char-1 voll animiert: 49-Frame-Sheet (4704×96) via PixelLab `animate_character`,
  7 Zustände mit Aktionen (idle/think Hand-an-Wange+blinzeln/read Buch/write Block/tool
  Schweißermaske+Brenner-Flamme nach unten/success Hüpfen/failure Absacken). Commit `41ede00`.
- **5.2 Fix** Chat-Text-Ausgabe → `write` statt `think` (sie schreibt die Antwort); think bleibt
  reine Denkphase (`status:'thinking'`). Commit `80b4d51`.
- **Figur scale 2** (192px), `.mascot` absolut → ragt nach oben in den Chat (User-Wunsch),
  `pointer-events:none`.
- **5.4 [x]** Sprechblasen: `speech-bubble.ts` (rein: `shouldSpeak` Drosselung THROTTLE_MS=1600,
  success/failure umgehen sie; `lineFor` Pool) + `useSpeechBubble` (Timer ein/aus). CSS-Animation +
  Zipfel. Probe „7 Wechsel/600 ms → 1 Blase". Live verifiziert. Commit `1c24284`. → **M5 komplett**.
- **Hintergrund via PixelLab** (REST `pixflux`, MCP war nicht geladen): 7 transparente Einzel-Elemente
  → `compose.py` zu Boden-Streifen 560×120 (Hütte/Feuer/4 Bäume/Busch/Steine/Stumpf + Funken/Blätter).
  `App.css` `no-repeat bottom center`. Quellen reproduzierbar in `tools/scenery/` (Key aus Env).
  Lesson [[lessons/pixellab-rest-szene-elemente]].
- **Verify-Helfer:** Screenshot per `PrintWindow(PW_RENDERFULLCONTENT)` umgeht den Foreground-Lock
  (in [[lessons/gui-gate-screenshot-automation-windows]] ergänzt).

## 2026-06-14 — 6.4 erledigt: Loop v2 (referenz-getrieben) + GUI-Steuerung + diivi + Char-1-Saga 🎨
- **GUI-Trainings-Steuerung** (committed `5f5e15e`): Status-Pille (grün aktiv/grau bereit) + „Lauf x/N" +
  Balken + Konfig-Formular (Referenz-Picker/Läufe/Judge-Dropdown/Inspiration) + „Auftrag erstellen" →
  `request.json` (Mechanismus „Auftrag + weiter"). 173 Tests grün; IPC pickFiles/saveRequest/getRequest.
- **Methodik referenz-getrieben** (Recherche: Video kloworks + Dead-Cells/GG + Repos): TRACING/Downsample
  statt Freihand, whole-script statt Klick-für-Klick, sel-out/Hue-Shift/Cluster/Exaggeration. Gehirn +
  **4 selbstgebaute Tools** (`posterize_clean`/`shade_ramp`/`silhouette_clean`/`sel_out`).
- **diivi/aseprite-mcp** lokal eingerichtet + verifiziert (projekt-`.mcp.json`, gitignored): `run_lua_script`
  + Animations-/QA-Tools. aseprite-mcp-pro geprüft → nicht übernehmen (Server kostenpflichtig, kein echter Skill-Guide).
- **Judge neu geeicht** (Anker Staryu/GG): ehrlich-streng statt geschönt.
- **Char-1 (ehrlich):** referenz-getrieben trainierte idle-Figur 96×96 integriert (Twin-Tails/Hörner/grimmig,
  mauve-Farbkorrektur). **Plateau ~56–69 über 5 Ansätze** (PIL/sel_out/diivi-Lua/Hybrid/Clean-Pass) =
  **Agent-Ceiling** für komplexes Anime-Gesicht @96px; roher Downsample konkurrenzfähig. **Doer-Selbst-Judge
  74 vs unabhängig 56** → Selbst-Bewertung inflationiert (Doer≠Judge bestätigt). Pro-Figur → PixelLab/Mensch.
  Unterwegs Crash-Fix (`438dbb0`, White-Screen durch stale Preload-HMR).
- **Stand:** System (Training/GUI/Judge/diivi/Tools) steht; Char-1 gut-genug (~65) in App. PLAN: 6.4 [x],
  5.3 [~] (idle integriert, 7 Animationen + 5.4 offen). Pause/Finalize (User-Entscheid).
- Lessons: [[lessons/aseprite-agent-ceiling-und-methodik]] · [[lessons/mcp-server-projekt-einrichten]].

## 2026-06-14 — 6.3 erledigt: Trainings-Loop v1 + echter aseprite-meister 🎓
- **Gate 6.3 grün (live per Screenshot):** Training-Tab liest die ECHTEN `~/.claude/training/`-Daten
  (chokidar-Watcher). Probe **live** bewiesen: Schreiben des 6. (absichtlich schlechten) Laufs in
  `stats.json` → App aktualisierte ohne Neuladen von **Level 3 (5 Läufe, Ø 68.2)** auf **Level 2
  (6 Läufe, Ø 55.0)** → Score sinkt, Level fällt.
- **Spezialist trainiert (Opus + Aseprite-MCP):** `aseprite-meister` angelegt
  (`~/.claude/agents/aseprite-meister.md` + `training/aseprite-meister/{brain.md, stats.json}` +
  `skills/`). 6 Läufe (6×16er-Icon-Streifen auf EINEM Canvas) → **strenger Judge-Subagent**
  (Doer≠Judge, feste 5er-Rubrik): Herz 81 · Edelstein 73 · Münze 87 · Pilz 61 · Schlüssel 39 ·
  „Stern"-Probe 15. Judge-Befunde als Heuristiken ins `brain.md` destilliert.
- **Teil 1 (builder/Sonnet):** `src/main/training.ts` (electron-frei: `parseStats` wirft nie,
  `listTrainingSpecialists` crash-resistent; 8 Tests) + IPC `training:list`/`training:changed` +
  chokidar-Watcher (+Cleanup) + Preload + `TrainingView` auf Echtdaten + Empty-State. **Reviewer Opus:
  PASS-mit-Minors** → gefixt: `selectedIndex` beim Live-Reload geclampt; verwaiste `mock.ts` gelöscht.
- **Verify + Build grün:** 154 Tests, alle drei Bundles gebaut.
- **Ehrlich eingeordnet:** v1 = unabhängige Aufgaben in einer Batch-Eval (kein erfundener Lernverlauf);
  echtes Round-über-Runde-Besserwerden kommt mit mehr Läufen, die das Gehirn anwenden.
  → **Meilenstein 6 komplett** (M7 = CachyOS nach Linux-Installation).
- Lessons: [[lessons/aseprite-add-frame-kopiert-cel]] (`art`) · [[lessons/training-loop-v1-aseprite-meister]] (`training`).

## 2026-06-14 — 6.2 erledigt: Training-Tab (Mock-Daten) 📊
- **Gate 6.2 grün (GUI per Screenshot):** Tab „Training" zeigt Spezialisten-Liste (Karten:
  Level-Badge + XP-Balken + Score-Sparkline) + Detail (große Verlaufskurve + Gehirn-Viewer als
  Markdown via markdown-it). Probe: `neuer-agent` ohne Historie → „untrainiert"/Level 0, „noch keine
  Läufe", **kein NaN**. `aseprite-kuenstler`: Lv 3, Ø 72.8, 40 % zu L4 (korrekt gerechnet).
- **Umsetzung (builder/Sonnet; Orchestrator: Spec aus 6.1-Decision + Gate):** `training/level.ts`
  rein + **NaN-frei** — `computeLevel(scores)` (Schwellen 40/55/68/80/90, Fenster 5, <5→L0, Level
  kann sinken, `progress` geclampt). `training/mock.ts` (3 Spezialisten inkl. leerer). `TrainingView.tsx`
  (Liste + Detail + Sparkline-SVG + markdown-it-Gehirn) + App-Routing + Sidebar (`soon` weg) +
  `.training`-Tokens-CSS.
- **Review (reviewer Opus/max): PASS** — Level-Modell numerisch exakt nach Decision, NaN-frei in allen
  Randfällen (inkl. Sparkline-1-Punkt-Guard), Probe bestätigt, `html:false`, Tokens/kein-Node. 2 Minor:
  Kommentar-Drift (gefixt); **Hinweis 6.3:** XP-Balken ist bei genau 1–4 Läufen optisch voll trotz
  Level 0 (tritt mit Mock nicht auf; bei Echtdaten mit 1–4 Läufen berücksichtigen).
- 146/146 Vitest grün (+8 `level.test`), `verify` + `build` grün.
- **Nächster Schritt:** 6.3 (Trainings-Loop v1 am Aseprite-Beispiel: Lauf → Eval [objektiv + strenger
  Judge] → Lesson ins Gehirn → Score/Level-Update; Probe: schlechtes Ergebnis → Score sinkt, kein
  Level-Up; *Opus*).

## 2026-06-14 — 6.1 erledigt: Trainings-/XP-Konzept festgezogen (Decision) 📐
- **Gate 6.1 grün (User abgenickt):** Decision [[decisions/training-xp-konzept]]. Reiner Konzept-Schritt,
  kein Code → Gate = die abgenickte Decision.
- **Kern:** „Levelt" = Artefakte (Gehirn-`brain.md` + Tool + Eval-Suite), NICHT das Modell (ehrliche
  Grenze, kein Fine-Tuning). **Score/Lauf 0–100 = objektive Metrik (~60 %: sprite_diff/Tests/Belege)
  + separater strenger Judge (~40 %, Doer≠Judge, feste Rubrik).** **Level = rollendes Fenster
  (Schnitt der letzten 5) und kann SINKEN** (User-Wahl: ehrliches Modell) — Schwellen L1–L5
  40/55/68/80/90. Speicher projektübergreifend: `~/.claude/agents/<name>.md` +
  `~/.claude/training/<name>/` (`brain.md` + `stats.json`). Inflations-Schutz: Doer≠Judge,
  objektiv-zuerst, held-out-Aufgaben, Level-kann-sinken, auditierbares Lauf-Protokoll,
  Gehirn-Destillation. Manuell ausgelöst (Token-Kosten).
- **Nächster Schritt:** 6.2 (Training-Tab: Spezialisten-Liste, XP-Balken/Level, Score-Verlaufskurve,
  Gehirn-Viewer; Mock-Daten; Probe: Agent ohne Historie → Level 0, kein NaN; *Sonnet*).

## 2026-06-14 — 5.3/5.4 zurückgestellt: Charakter-Platzhalter; echte Figur nach M6 🪧
- **User-Entscheid:** Der erste Aseprite-Versuch (Chibi-Teufel-Mädchen, 32×48, mit Outline) ergab eine
  erkennbare, aber **nicht überzeugende** Figur. Statt jetzt mühsam von Hand weiterzupixeln →
  **zurückgestellt:** die grobe Figur bleibt als **Platzhalter** (`src/renderer/src/assets/character-1.png`
  + `.json`, nur `idle`; in `SpriteDebug` eingebunden, im App-Bar sichtbar). Die echte Figur + 7
  Animationen (5.3) und Sprechblasen (5.4) entstehen **nach M6** — in 6.3 wird ohnehin ein
  Aseprite-Trainings-Loop gebaut; der trainierte Spezialist liefert dann bessere Assets.
- **Kein verlorener Aufwand:** Player + Event-Mapping (5.1/5.2) sind fertig, Format steht
  (Aseprite-Spritesheet-JSON: `frames[]` + `meta.frameTags[]`) → die finale Figur „droppt ein".
- PLAN: 5.3 + 5.4 als `[»]` (zurückgestellt) markiert (neue Legende) + Backlog-Wiedervorlage.
  Decision: [[decisions/charakter-assets-nach-training]].
- 138/138 Vitest grün, `verify` + `build` grün (Platzhalter-Wiring kompiliert).
- **Nächster Schritt:** Meilenstein 6 — 6.1 (Trainings-Konzept festziehen: Metriken je Tool-Typ,
  Level-Schwellen, Gehirn-Dateien auf User-Ebene, Inflations-Schutz; *Opus*, Decision abnehmen).

## 2026-06-14 — 5.2 erledigt: Event→Charakter-Zustandsmaschine (live) 🎭
- **Gate 5.2 grün (live per Burst-Capture belegt):** echte Session → Charakter wechselt passend.
  Sequenz live aufgenommen (Mittelfarbe je Frame): `think×8 → success×3 → idle×rest` — während des
  Streamens `think` (blau), nach `done` ~1,4 s `success`-Flash (grün), dann zurück zu `idle`. „Kein
  Hängen nach Session-Ende" erfüllt.
- **Reducer (rein, getestet):** `reduceCharacterState(current, event)` → 7 Zustände; Tool-Klassen aus
  `BUILTIN_TOOLS` (read/write/tool); `tool_result`-ok behält `current`; **unbekanntes Event → idle**
  (Probe). Hook `useCharacterState`: Events → Reducer (functional setState, kein Stale-Closure);
  `done`/`error` → Flash, Timer (REVERT_MS 1400) → `idle`; Cleanup. `SpriteDebug`: live + Buttons als
  Override (klärt via `tick`).
- **FAIL → Fix (Reviewer-Major):** `runQuery` sendet im `finally` IMMER `status:'idle'` DIREKT nach
  `done`/`error` → das überschrieb `success`/`failure` nach ~1 IPC-Tick (Flash live unsichtbar, 2 von 7
  Zuständen tot). **Fix (Hook):** ein nachgelagertes `status:'idle'` bricht einen laufenden Flash-Revert
  NICHT ab (`revertTakesPriority`) — als reine Helfer extrahiert + getestet, weil die Reducer-Tests den
  SEQUENZ-Fehler (`done`→`status:idle`) strukturell nicht fingen. Live bestätigt (success jetzt sichtbar).
- **Mapping-Entscheidung:** Konzept-Tabelle nennt 9 Zustände (inkl. `hi`/`talk`); umgesetzt sind die
  7 aus PLAN — `hi`/`talk` → `think` gefaltet; `aborted` → `idle` (User-Stop ist kein Fehler). Im
  Concept-Doc vermerkt.
- 138/138 Vitest grün (+13), `verify` + `build` grün. Lesson: [[lessons/reducer-rein-aber-event-sequenz-bricht]].
- **Nächster Schritt:** 5.3 (Charakter-1-Assets im Chibi-Pixel-Stil via Aseprite-MCP, alle 7 Zustände;
  *Opus + Vision*).

## 2026-06-14 — 5.1 erledigt: Sprite-Player + Debug-Menü 🎬
- **Gate 5.1 grün (live belegt):** Canvas-Sprite-Player (rAF, `image-rendering:pixelated`) + Debug-Leiste
  über dem Composer mit 7 Zustands-Buttons. Probe: Klick „success" → Canvas wechselt grau(idle) →
  hellgrün(success), Animation startet vorne + loopt. Alle 7 Zustände durchschaltbar.
- **Format-Entscheidung:** Player konsumiert **Aseprite-Spritesheet-JSON** (`frames[]` +
  `meta.frameTags[]`) → der 5.3-Export (Aseprite-MCP) droppt direkt ein, kein Umbau. Test-Asset
  (`character-test.png/json`, 7×4-Grid) programmatisch erzeugt (Test-Fixture; echte Figur = 5.3).
- **Umsetzung (builder/Sonnet; Orchestrator: Format/Asset, Gate, Stale-Closure-Fix):** `sprite/types.ts`
  (`CharacterState` + `SpriteSheetData`), `sprite/frame-select.ts` (rein: `tagFrames`/`selectFrameIndex`,
  geloopt per durations — 13 Tests), `SpritePlayer.tsx` (Canvas, rAF, Bild-Load-Guard, drawImage),
  `SpriteDebug.tsx` (Player + Buttons) in `ChatView` über dem Composer.
- **FAIL → Fix (Stale-Closure):** Der rAF-Loop las `state` aus der Closure bei Deps `[data,scale]` →
  die Animation hätte NIE umgeschaltet. Fix: `state` in die Loop-Deps + `startRef`-Reset im selben
  Effekt. `verify` war grün — der Bug ist rAF/Canvas-I/O (von Unit-Tests nicht erfasst), per Code-Read
  gefangen. → Muster: rAF/Canvas immer real anklicken.
- **Review (reviewer Opus/max): PASS** — rAF-Cleanup korrekt (kein Doppel-Loop, auch StrictMode),
  kein Leak, frame-select robust, kein Crash bei leeren Frames, Tokens/pixelated, keine Chat-Regression.
  3 Minor latent (nur 5.3-relevant: onload-Cleanup bei sheetUrl-Wechsel, `clearRect` vor `if(f)`,
  Canvas-Größe je State) → Backlog.
- 125/125 Vitest grün (+13), `verify` + `build` grün. Lesson: [[lessons/raf-loop-stale-closure-react]].
- **Nächster Schritt:** 5.2 (Event-Mapping live: SDK-Events → Charakter-Zustände; *Opus*, Zustandsmaschine,
  siehe `vault/concepts/agent-event-mapping.md`).

## 2026-06-14 — 4.2 erledigt: Gehirn-Live-Watcher (+ chokidar-ESM-Crash gefixt) 👀
- **Gate 4.2 grün (live per Screenshot, beide Richtungen):** chokidar-Watcher auf dem Vault → der
  Gehirn-Tab aktualisiert die Dateiliste LIVE + markiert Änderungen. Probe: während der Tab offen war,
  `aaa-live-watcher-probe.md` extern geschrieben → erscheint sofort an richtiger Stelle, gelb markiert;
  gelöscht → verschwindet sofort. Kein Crash.
- **FAIL → Fix (wichtige Erkenntnis):** Erster App-Start crashte mit `ERR_REQUIRE_ESM` — `npm install
  chokidar` zog **v5 (pure ESM)**, der CJS-Hauptprozess `require()`t es → Hauptprozess stirbt, kein
  Fenster. **Fix: chokidar → v3.6.0 (CJS)** (statischer Import bleibt, gleiche `.watch()`-API,
  cross-platform). **Meta:** `verify`/`build` waren GRÜN (vitest läuft unter System-Node v24, wo
  `require(ESM)` erlaubt ist) — der Bruch zeigt sich NUR unter Electrons Node v20 beim echten Start.
  → Bei Main-Dep-Änderungen IMMER die gebaute App starten. (Reviewer fand den Blocker unabhängig.)
- **Umsetzung (builder/Sonnet; Orchestrator: chokidar-Wahl, Gate, ESM-Fix):** `main/vault-watcher.ts`
  (chokidar: ignoreInitial, awaitWriteFinish, dotfiles aus, nur `.md`, error abgefangen, `close()`).
  `ipc.ts`: `restartVaultWatcher` (alten schließen vor neuem → kein Leak), Start bei vault-set, Restart
  bei choose, `window.on('closed')`-Cleanup, `isDestroyed`-Guard. shared `VaultChange` + IPC
  `vault:changed`; preload `vault.onChange`. `GehirnView`: einmalige Subscription (`currentRef` gegen
  stale closure), list-Reload + Markierung bei add/change, offene Datei neu laden bei change, Hinweis
  bei unlink der offenen Datei.
- **Review (reviewer Opus/max): FAIL→behoben.** Nach dem Fix alles PASS: Lifecycle/kein-Leak,
  isDestroyed-Guard, Renderer-Subscription sauber ent-abonniert, unlink kein Crash, chokidar-Konfig,
  Konventionen. Minor (kein Fix für Win/Linux nötig): macOS-`activate`-Reopen bände Watcher ans alte
  Fenster (Backlog falls je macOS).
- 112/112 Vitest grün, App-Start real verifiziert. Lesson: [[lessons/cjs-main-esm-dep-startfehler]].
  **Meilenstein 4 (Gehirn) komplett.**
- **Nächster Schritt:** Meilenstein 5 — 5.1 (Sprite-Player: Charakter-Zustände idle/think/read/write/
  tool/success/failure aus Sprite-Sheets).

## 2026-06-13 — 4.1 erledigt: Gehirn-Tab — Vault-Viewer + klickbare Wikilinks 🧠
- **Gate 4.1 grün (GUI live belegt):** Gehirn-Tab öffnet einen Vault (Pfad persistiert in
  `userData/vault-path.txt`), listet `.md` nach Ordnern, rendert Markdown (markdown-it, `html:false`)
  und macht `[[Wikilinks]]` klickbar. Probe: `vault/` geöffnet → `index.md` formatiert → Klick
  `[[purpose]]` → `purpose.md` geladen (Pfad/Zurück aktualisiert). Kaputter Link → `setNotice`
  (unit-getestet; die echten Vault-Brokens `[[...]]`/`[[Wikilinks]]` stehen in Code-Spans).
- **Umsetzung (builder/Sonnet; Orchestrator: Architektur, Recon, Gate, Sicherheits-Fixes):** dep
  `markdown-it`. `main/vault.ts` electron-frei: `resolveVaultPath` (Path-Traversal-Schutz: `isAbsolute`-
  Block + `path.resolve` + `startsWith(root + path.sep)` + `.md`), `listMarkdownFiles` (rekursiv,
  versteckte Ordner aus, POSIX), `readVaultFile`. `shared` VaultApi + IPC `vault:*`; `ipc.ts`
  (Vault-State + `vault-path.txt`-Persistenz, 5 Handler, dialog, `shell.openExternal` mit
  http(s)-Check). renderer `vault-link.ts` (pure: `splitWikilink`/`resolveWikilink` 3-stufig/
  `preprocessWikilinks`) + `GehirnView` (Datei-Liste + Render + Link-Interception + Zurück + Notice).
- **Review (reviewer Opus/max): PASS-mit-Minor** — Path-Traversal solide (alle Vektoren → null inkl.
  Sibling-Prefix/UNC/Null-Byte), kein XSS (`html:false` + `validateLink`), `openExternal` doppelt
  geprüft. **2 Minors GEFIXT:** (a) `will-navigate`→preventDefault im Main (Defense-in-Depth gegen
  In-App-Navigation/White-Screen), (b) try/catch um `decodeURIComponent` (kaputter `wikilink:` →
  Hinweis statt ungefangener URIError). Backlog: externe Bilder beim Render auto-laden (CSP `img-src`);
  GehirnView remountet bei Tab-Wechsel (State-Verlust, für Viewer ok).
- 112/112 Vitest grün (+23: `vault.test` 7, `vault-link.test` 16), `verify` + `build` grün.
  Lesson: [[lessons/vault-viewer-electron-sicherheit]].
- **Nächster Schritt:** 4.2 (Gehirn-Aktivität: Datei-Watcher zeigt Claudes Vault-Schreibzugriffe live).

## 2026-06-13 — 3.3 erledigt: TODOs- & Notizen-Tab (persistent) ☑✎
- **Gate 3.3 grün (Persistenz keystroke-frei per Screenshot belegt):** Beide Tabs speichern als
  Markdown im userData-Ordner (`app.getPath('userData')` = `…/Roaming/claude-gui-pixel/{todos.md,
  notizen.md}`). Probe: Dateien vorab befüllt → App-Start lädt sie (READ-nach-Neustart ✅);
  Checkbox-Klick auf eine offene Aufgabe schreibt sofort `- [x]` in `todos.md` (WRITE-on-Mutation ✅).
  Notiz-Pre-Seed erscheint im Textfeld.
- **Umsetzung (builder/Sonnet; Orchestrator: Architektur, Recon, Gate, Fix):** `main/notes.ts` —
  electron-frei, reines `parseTodos`/`serializeTodos` (CRLF-fest, `# TODOs`-Header ignoriert) +
  `read/write` (mkdir recursive, try/catch). `shared` `TodoItem`/`NotesApi` + IPC `notes:*`; `ipc.ts`
  Handler (userData-Pfade, defensive Validierung); `preload` Bridge; `TodosView` (persistiert sofort
  mit dem NEUEN Array → kein stale State) + `NotesView` (debounced Autosave) + Sidebar (`soon`
  entfernt) + App-Routing + `.todos`/`.notes`-Tokens-CSS.
- **Review (reviewer Opus/max): PASS-mit-Minor + 1 Major gefunden & GEFIXT:** NotesView verlor die
  letzten <500 ms bei Tab-Wechsel (Cleanup machte nur `clearTimeout`). **Fix:** Speichern nur bei
  echter Nutzereingabe (kein Save-nach-Laden) + Flush ausstehender Eingabe bei Unmount (`pendingRef`);
  behebt zugleich den redundanten Save-nach-Laden (Minor). Re-verify grün.
- 89/89 Vitest grün (+13 `notes.test.ts`), `verify` + `build` grün. **Meilenstein 3 (Kontrolle)
  komplett.** Lesson: [[lessons/debounced-autosave-flush-unmount]].
- **Nächster Schritt:** Meilenstein 4 — 4.1 (Vault-Auswahl + Markdown-Renderer + klickbare `[[Wikilinks]]`).

## 2026-06-13 — 3.2 erledigt: Agents- & Skills-Ansicht 🤖✦
- **Gate 3.2 grün (GUI per Screenshot belegt):** Tabs „Agents" & „Skills" listen Einträge aus
  Benutzer-Ebene (`~/.claude`) + Projekt-Ebene (`<cwd>/.claude`) mit Name + Beschreibung. Skills
  zeigt `aseprite` + `watch` mit Beschreibung; Agents zeigt sauberen Leerzustand (User-`agents`
  fehlt, Projekt = Home dedupliziert) → Probe „fehlender Ordner → leer, kein Crash" erfüllt.
  Projekt-Agents (builder/researcher/reviewer) erscheinen über denselben Pfad, sobald cwd aufs Repo zeigt.
- **Umsetzung (builder/Sonnet; Orchestrator: Recon + Gate):** `main/catalog.ts` — **electron-frei**
  (nur fs/path → vitest-testbar), reines `parseFrontmatter` + `listAgents`/`listSkills`. Agents =
  `.claude/agents/*.md`, Skills = `.claude/skills/<name>/SKILL.md`. **Dedup**, wenn Projekt-Pfad ==
  User-Pfad (cwd=home). Jeder FS-Zugriff try/catch → graceful. `shared/agent.ts` Catalog-Typen +
  IPC `catalog:agents`/`catalog:skills`; `ipc.ts` Handler (home via `app.getPath`, projekt via
  `getCurrentCwd`); `preload` Bridge; `CatalogView.tsx` (Prop kind, zwei Scope-Abschnitte,
  Empty-States) + Sidebar (`soon` entfernt) + App-Routing + `.catalog`-Tokens-CSS.
- **Review (reviewer Opus/max): PASS** — CRLF-fest (reale Probe gegen `watch/SKILL.md`), Dedup real
  geprüft, graceful empty, Agents/Skills-Trennung (isFile vs. isDirectory+SKILL.md), parseFrontmatter
  (erster `:`, nicht-gierige Quotes), Renderer ohne Node, keine hartkodierten Farben, keine
  useEffect-Race (Mount/Unmount). 2 Nits bewusst ohne Fix.
- 76/76 Vitest grün (+25 `catalog.test.ts`), `verify` + `build` grün.
  Lesson: [[lessons/claude-config-katalog-lesen]].
- **Nächster Schritt:** 3.3 (TODOs- & Notizen-Tab; Markdown im App-Datenordner, überlebt Neustart).

## 2026-06-13 — 3.1 erledigt: Werkzeuge-Tab mit echten Tool-Sperren 🧰
- **Gate 3.1 grün (live bestätigt, sogar in acceptEdits):** Neuer Sidebar-Tab „Werkzeuge" mit
  An/Aus-Schaltern für die 7 eingebauten Tools. User-Probe im Modus „Edits automatisch": Read/Glob/
  Grep aus → „Lies das Textdokument" / „Schau in den Ordner" → Claude meldet sichtbar, es habe
  **kein Read/LS/Glob/Bash** und könne weder Verzeichnis auflisten noch Datei lesen. Echte Sperre. ✅
- **Enforcement (Kern, area: engine):** Deaktivierte Tools fliegen in `buildToolOptions` aus `tools`
  UND `allowedTools` → das SDK gibt sie dem Modell gar nicht (`sdk.d.ts:1391`: `tools` = verfügbare
  Tools, `[]` = alle aus). **Nicht** über `canUseTool` — das wird in acceptEdits/bypass übersprungen
  und wäre keine verlässliche Sperre. Genau in acceptEdits live bewiesen.
- **Umsetzung:** `shared/agent.ts` Katalog `BUILTIN_TOOLS` (Single Source; READ_ONLY/ALL_TOOLS daraus
  abgeleitet) + `ToolsApi`/IPC `tools:list`/`tools:set-enabled`. `ipc.ts` `disabledTools`-Set (synchroner
  Snapshot pro Query) + Handler mit ID/Boolean-Validierung. `preload` tools-Bridge. `ToolsView.tsx`
  (Schalter role=switch, optimistisch) + Sidebar-Tab + App-Routing + `.tools*`-Tokens-CSS. MCP/Skills
  bewusst als ehrliche „noch nicht aktiv"-Platzhalter (keine Schein-Schalter; MCP nicht verdrahtet,
  Skills-Browser = 3.2). Schalter-Optik vom User abgenommen.
- **Review (reviewer Opus/max): PASS** — Enforcement gegen sdk.d.ts verifiziert, keine Lücke in allen
  4 Modi (inkl. bypass/acceptEdits), `allowedTools ⊆ tools` über 40 Kombis, Race ausgeschlossen
  (synchroner Snapshot, single-threaded), Katalog byte-identisch zu 1.4 (keine Regression),
  Tokens/contextIsolation sauber.
- **Beobachtung:** Claude beschrieb seine Tools im Chat ungenau (nannte „Aseprite-Tools", die die App
  nicht einbindet) — maßgeblich ist `tools`, nicht die Selbstauskunft; das Lesen blieb real gesperrt.
- **Tooling-Notiz (area: infra):** GUI-Screenshot-Automation hat hier am Windows-Foreground-Lock
  gescheitert (Keystrokes leakten kurz ins Chrome-Fenster) — Live-Probe daher vom User. Siehe
  [[lessons/gui-gate-screenshot-automation-windows]] (Vordergrund VOR jedem Keystroke verifizieren!).
- 51/51 Vitest grün (+8 buildToolOptions-disabled), `verify` + `build` grün.
  Lesson: [[lessons/tool-gating-via-tools-not-canusetool]].
- **Nächster Schritt:** 3.2 (Agents- & Skills-Ansicht: `~/.claude/` + Projekt-Ebene listen).

## 2026-06-13 — 2.4 erledigt: dezente Pixel-Hintergrundszene hinter dem Chat 🌳
- **Gate 2.4 grün (selbst per Screenshot-Automation verifiziert, beide Paletten mit echtem Text):**
  Eine kleine Pixel-Wald-Szene (5 weiche Bäume + Büsche/Steine/Funken auf 3-Ton-Gras) liegt mit
  niedriger Deckkraft (`--scenery-op`) als unten verankerter, horizontal gekachelter Streifen HINTER
  dem Verlauf. Test: Liste 1–35 streamen lassen → Zahlen 28–35 liegen über den Baumkronen, in Dark
  (helle Schrift) wie Hell (dunkle Schrift) **voll lesbar**.
- **Asset (Aseprite-MCP):** 240×100, transparenter Hintergrund (kein Himmel → App-bg scheint durch).
  Krone in Etappen: Schatten-Kreise (unten-rechts) + Licht (oben-links) + herbstliche Akzente
  (oliv/orange/rost/gelb) — Quelle gesichert: `src/renderer/src/assets/scenery.{png,aseprite}`.
- **Einbau:** neuer `.stage`-Wrapper in `ChatView.tsx` umfasst `.scenery` (absolute, `repeat-x bottom`,
  `opacity:var(--scenery-op)`, `pointer-events:none`, z-index 0, `aria-hidden`) + `.transcript`
  (z-index 1). Szene ist Kind von `.stage`, **nicht** vom scrollenden transcript → scrollt nicht mit.
  `--scenery-op` lag aus 2.2 schon pro Theme vor (chunky .28/milady .3/pastell .32/minimal .14),
  Dark erbt. Vite inlined die 2.2-KB-PNG als data-URI in die CSS (kein separates Asset).
- **Review (reviewer, Opus/max): PASS** — alle 6 Bug-Hypothesen widerlegt (Flex-Kette mit `min-height:0`
  durchgängig, Stacking/Klicks via z-index+pointer-events, Token-Erbe in Dark, data-URI-Build,
  Tiling/Verdeckung bei niedrigem Fenster, kein Wrapping-Regress). Quantitativ: Szenen-Luminanz über
  dark bg selbst bei pastell .32 nur ~42 vs. Text ~230. Nit (Asset 100→240px hochskaliert, rein
  ästhetisch) bewusst gelassen — Bäume präsenter, Lesbarkeit unberührt.
- 43/43 Vitest grün, `verify` + `build` grün. Lesson: [[lessons/gui-gate-screenshot-automation-windows]].
- **Meilenstein 2 (Pixel-Design-System) komplett.** Nächster Schritt: 3.1 (Tool-/MCP-/Skill-Übersicht
  mit An/Aus-Schiebern — *Opus*, greift in Permissions ein).

## 2026-06-13 — 2.3 erledigt: Sidebar-Gerüst + Tab-Navigation 🧭
- **Gate 2.3 grün (visuell bestätigt per Screenshots, alle 5 Punkte):** Sidebar links (buntes Logo
  + 8 Tabs + Theme-Wähler unten links), Navigation funktioniert (jeder Tab zeigt Platzhalter mit
  Planphase-Hinweis), Chat-Verlauf überlebt Tab-Wechsel (auch mit laufendem Chat), Theme/Dark wirkt
  überall, schmal ziehen → Sidebar wird Icons-only, nichts überlappt.
- **Architektur:** App = Shell (Sidebar + `main`). Chat aus App.tsx in `ChatView.tsx` extrahiert —
  bleibt beim Tab-Wechsel **gemountet** (`display:none`) → Verlauf/Event-Subscription/laufender Stream
  überleben (kein Unmount). Neu: `Sidebar.tsx` (exportiert `Tab`/`TABS`/`ThemeName`/`THEMES`),
  `TabPlaceholder.tsx`. Theme-Wähler von Header → Sidebar unten links (finaler Platz, 2.1-Decision).
  `.app` jetzt CSS-Grid (`auto 1fr`); responsive `@media (max-width:760px)` → Icons-only.
- **Review (reviewer): PASS** — ChatView Zeile-für-Zeile gegen alte App.tsx verglichen: keine
  Chat-Regression, kein Unmount, kein Layout-Überlauf. Toter `.app__title`-CSS-Rest entfernt.
- 43/43 Vitest grün, `verify` + `build` grün.
- **Nächster Schritt:** 2.4 (dezente Pixel-Hintergrundszene Baum & Deko hinter dem Chat-Verlauf;
  `--scenery-op`-Token + Szene-SVG aus `design/alle-themes.html` liegen schon bereit).

## 2026-06-13 — 2.2 erledigt: Design-Tokens + Pixel-Font + 4 Themes × Dark/Light in der App 🎨
- **Gate 2.2 grün (visuell bestätigt):** Theme-Wähler (🎨) + Dark/Light-Button (🌙/☀️) im Header;
  User bestätigt: „alle 4 Designs funktionieren + Hell/Dunkel-Switch". Dark/Light ändert nur Farben,
  Layout identisch (per Review nachgewiesen: kein `.dark`-Block setzt Geometrie-Tokens).
- **Umsetzung:** `src/renderer/src/tokens.css` (4 Themes × Light/Dark als Body-Klassen; semantische
  Status-Tokens `--st-run/ok/err` getrennt von Marken-Akzenten `--c-*`; Font-Vars). `App.css`
  komplett auf `var(--token)` refactored (nur `#fff` als Button-Text auf Farbgrund bleibt; Banner via
  `color-mix()`). `App.tsx`: Theme+Mode-State, `localStorage`-Persistenz, body-Klasse via useEffect,
  Titel „CLAUDE GUI PIXEL". Pixel-Fonts **lokal** via `@fontsource` (offline statt CDN, woff2 gebündelt).
- **Review (reviewer): PASS** — Layout-Gate nachgewiesen, alle 78 `var()` auflösbar, Kontraste geprüft.
  Lesbarkeits-Fix übernommen (User-Text Grün→`--text`).
- **Backlog (notiert):** xterm-Inneres an Tokens koppeln (`--term-text` noch ungenutzt); Kontrast-
  Feinschliff (dark-Status-Buttons, muted/panel2); Theme-Wähler → Sidebar unten links (2.3).
- 43/43 Vitest grün, `verify` + `build` grün. Lesson: [[lessons/design-tokens-theme-system]].
- **Nächster Schritt:** 2.3 (Sidebar-Gerüst mit allen Tabs + Theme-Wähler an den finalen Platz).

## 2026-06-13 — 2.1 erledigt: Vier Design-Richtungen → alle vier als Themes 🎨
- **Gate 2.1 grün (visuell bestätigt):** 4 HTML-Richtungen im Browser; User-Entscheid: **alle vier
  behalten** als umschaltbare Themes. Live-Demo `design/alle-themes.html` (Wähler unten links +
  Dark/Light) vom User bestätigt: „Umschalten funktioniert perfekt, fürs Erste so lassen."
- **Artefakte:** `design/` — `index.html` (Galerie mit iframe-Vorschauen), `richtung-1-bunt-chunky`,
  `richtung-2-milady-hell`, `richtung-3-pastell-chibi`, `richtung-4-minimal-pixel`, `alle-themes.html`
  (Live-Switcher). Alle eigenständig (Doppelklick im Browser), Google-Fonts-CDN, Dark/Light-Toggle.
- **Umsetzung:** EINes Token-System (Farben **+** Outline-Stärke/Radius/Schatten/Szene-Intensität),
  Theme = Body-Klasse; Hintergrund-Pixelszene je Theme eigene Baum-Palette. Layout aus der
  User-Blaupause (Sidebar · Pixel-Szene hinter Chat · Terminal unten · 2 Charakter-Platzhalter).
- **Routing:** Richtung 1 selbst gebaut (Vision-Anker + Vorlage), Richtungen 2–4 als Varianten
  parallel via 3 builder-Subagenten (nur Paletten/Stil-Tokens getauscht) → kohärent (alle 13,3 KB).
- **Decision:** [[decisions/design-richtung-vier-themes]] (inkl. Blaupause + 2.2-To-dos: Tokens in
  React-App, Fonts lokal bündeln, Theme persistieren, Charaktere → 5.3).
- **Nächster Schritt:** 2.2 (Design-Tokens + Pixel-Font + Theme-Switcher in der echten App).

## 2026-06-13 — 1.5 erledigt: Eingebettetes Terminal → MEILENSTEIN 1 KOMPLETT 🎉🎉
- **Gate 1.5 grün (visuell bestätigt per Screenshot):** „Terminal"-Toggle öffnet ein echtes
  PowerShell-Panel; `Get-ChildItem` listet die Dateien im cwd. **Probe bestanden:** Chat
  („Hallo!") oben + Terminal unten gleichzeitig, keine gegenseitige Störung. Toggle auf/zu
  wiederholt → bleibt tippbar.
- **Architektur:** xterm.js (`@xterm/xterm` 6 + addon-fit) im Renderer ↔ node-pty (ConPTY) im
  Hauptprozess via IPC (`terminal:start/data/input/resize/kill`). pty-Manager `src/main/terminal.ts`
  (Shell aus `platform.ts`, startet in `getCurrentCwd()`); Toggle-Panel + `Terminal.tsx` (FitAddon +
  ResizeObserver). Eigener Prozess/Kanal → stört den Agent-Stream nicht.
- **node-pty-Build-Sumpf (3 Hürden, alle gelöst):** node-pty 1.1.0 baut winpty → scheitert mit
  node-gyp 12 (`GetCommitHash.bat`) → **beta 1.2.0-beta.13** (ConPTY-only). Dann fehlende
  **Spectre-Libs** + **C++20** (`std::erase_if`) → zwei `binding.gyp`-Patches, persistent via
  **patch-package** + `postinstall: patch-package && electron-rebuild`. Reproduzierbar (560-B-Patch
  im Repo). Lesson: [[lessons/node-pty-electron-windows-build]].
- **Eingabe-Bug gefunden+behoben (FAIL→PASS):** Tippen ging zuerst nicht — React-StrictMode-
  Doppel-Mount + fire-and-forget `kill` (send) auf anderem IPC-Kanal als `start` (invoke) →
  Umordnung killte das frische pty (`term=null`). Fix: `kill`→`invoke` (FIFO mit start) +
  onData-Härtung (`term===proc`) + `term.focus()`. Lesson: [[lessons/pty-lifecycle-strictmode-race]].
- **Stolperfalle (notiert):** Bash-`cd` in node_modules verschob das geteilte CWD → ein `npm install`
  lief im falschen Ordner (verschachteltes node_modules). Künftig: absolute Pfade / Set-Location Root.
- 43/43 Vitest grün, `verify` + `build` grün, node-pty lädt in Electron (kein ABI-Fehler); Review PASS.
- **Stufe 1 komplett:** Chat · grafische Tool-Blöcke · Ordnerwahl · Permission-Schalter · Terminal.
  **Nächster Schritt:** Meilenstein 2 (Pixel-Design-System) — Schritt 2.1 (vier HTML-Design-Richtungen).

## 2026-06-13 — 1.4 erledigt: Permission-Schalter (default/acceptEdits/plan/bypass) 🎉
- **Gate 1.4 grün (visuell + Dateisystem):** `default` zeigt vor Write/Edit ein Permission-Banner
  (Erlauben/Ablehnen), `acceptEdits` führt Edits ohne Nachfrage aus, `plan` führt nichts aus, `bypass`
  nur nach Warn-Dialog. test.txt landet im gewählten Ordner mit Leerzeichen
  (`C:\Users\user\Test Ordner\test.txt`, Inhalt am Dateisystem geprüft).
- **Architektur:** `canUseTool` (funktioniert mit String-Prompt — die 1.2-Annahme war widerlegt)
  fragt den Renderer via `permission:request`/`respond`; Modus-State `currentMode` im Hauptprozess
  (gilt pro Query, Umschalten ab nächster Anfrage); reine `buildToolOptions(mode)`
  (tools/allowedTools/permissionMode/allowDangerouslySkipPermissions); Write/Edit verfügbar (Bash
  bewusst nicht). Nicht-Hängen: deny bei Abbruch + Listener-Cleanup + finally-abort. UI:
  Modus-Switcher (disabled bei running), bypass-Warn-Block, Prompt-Banner + Queue.
- **Review:** reviewer **PASS**; zwei Befunde (Map-Leck im Fehlerpfad, Listener-Akkumulation) noch
  im Schritt behoben.
- **Beobachtungen (kein Bug):** Write-Tool verlangt Read-vor-Überschreiben (Block-Folge
  Write→Read→Write); `plan`-Modus ruft das nicht verfügbare ExitPlanMode (Fehler-Block) + schreibt
  sein internes Plan-File → Backlog. Lesson: [[lessons/permission-flow-canusetool]].
- 43/43 Vitest grün (inkl. `buildToolOptions`), `verify` + `build` grün.
- **Meilenstein 1 bis auf 1.5 fertig** (Stufe-1-Kern: Chat, Tool-Blöcke, Ordnerwahl, Permissions).
  **Nächster Schritt:** 1.5 (eingebettetes Terminal, xterm.js + node-pty, ConPTY/electron-rebuild).

## 2026-06-13 — 1.3 erledigt: Ordnerwahl setzt die Session-cwd 🎉
- **Gate 1.3 grün (visuell bestätigt per Screenshot):** „Ordner wählen" → nativer Dialog → Pfad
  **mit Leerzeichen** (`C:\Users\user\Test Ordner`) erscheint im Header; während laufender Antwort
  ist der Button **ausgegraut + Sperr-Cursor** (Wechsel verhindert). cwd-Wirksamkeit zusätzlich per
  Code-Review belegt (`currentCwd` → `query({cwd})`).
- **Architektur:** IPC `folder:get`/`folder:choose` (`src/shared/agent.ts`), Modul-State
  `currentCwd` im Hauptprozess (`src/main/ipc.ts`, init Home; `runQuery` nutzt ihn), Backend-
  busy-Guard bei laufender Query, `dialog.showOpenDialog` an das Fenster geparented; Preload-Bridge
  `window.api.folder`; Header zeigt Pfad (ellipsis + `title`), Button `disabled={running}` + 3-s-
  busyHint. Umsetzung an `builder`-Subagent (Sonnet) delegiert, vom Orchestrator gegengeprüft.
- **Entscheidung (User):** cwd-Gate per **Lese-Tool** bewiesen, Tools bleiben **read-only** — kein
  ungebremstes Schreiben vor dem Permission-Schalter. Der wörtliche „test.txt anlegen"-Schreibtest
  wandert nach **1.4** (dann ermöglicht `acceptEdits` ihn sicher).
- **M7-Notiz (CachyOS):** `folderChoose` schließt sich nicht explizit gegen `agentSend` aus — auf
  Windows deckt die Fenster-**Modalität** des Dialogs das ab; unter GTK/Linux in 7.2 prüfen (ggf.
  `dialogOpen`-Flag). Kein 1.3-Blocker (Review: PASS).
- 39/39 Vitest grün, `verify` + `build` grün; adversariales Review (reviewer, read-only) **PASS**
  (Race-Szenarien einzeln durchgerechnet); `src/main/agent.ts` nachweislich unverändert read-only.
- **Nächster Schritt:** 1.4 (Permission-Schalter default/acceptEdits/plan/bypass — Opus,
  sicherheitsrelevant; holt auch den Schreibtest aus 1.3 nach).

## 2026-06-13 — 1.2 erledigt: Tool-Events als grafische Blöcke 🎉
- **Gate 1.2 grün (visuell bestätigt per Screenshot):** „Lies CLAUDE.md und fasse zusammen" →
  aufklappbarer **Read**-Block (Dateiname + Ergebnis, Status *läuft…*→*fertig*), danach die
  Zusammenfassung als Text-Bubble. Probe (Nicht-Hängen) deterministisch abgesichert.
- **Architektur:** Eventstrom um `tool_use`/`tool_result` erweitert (`src/shared/agent.ts`);
  `mapSdkMessage` mappt assistant→`tool_use` (Text NICHT erneut — der streamt über Deltas),
  user→`tool_result`, `system/permission_denied`→`tool_result`-Fehler (schließt pending-Block).
  Verlaufs-Verzahnung als reine, testbare Reducer (`src/renderer/src/transcript.ts`),
  ein-/ausklappbarer `ToolBlock.tsx` mit generischem Fallback; `App.tsx` = reine React-Schicht.
- **Nicht-Hängen-Garantie (ohne Permission-UI — die kommt erst 1.4):** `runQuery` aktiviert NUR
  lesende Tools (`tools`=`allowedTools`=Read/Glob/Grep/WebFetch/WebSearch) + `permissionMode:'dontAsk'`
  → keine Tool-Anfrage kann je auf eine UI-Antwort warten. Lesson: [[lessons/tool-events-dontask-nonblocking]].
- 39/39 Vitest grün (Mapper 24 + Reducer 11 + platform 4), `verify` + `build` grün, dyn-`import()`
  im CJS-Output erhalten; adversariales Review (reviewer-Subagent, read-only) **PASS** mit eigenen Probes.
- **Nächster Schritt:** 1.3 (Ordnerwahl: nativer Dialog setzt `cwd` der Session).

## 2026-06-13 — 1.1 erledigt: Claude-Chat streamt im Fenster (über Max-Abo) 🎉
- **Gate 1.1 grün (visuell bestätigt):** Frage → Antwort streamt live; Stop greift sofort & sauber
  (auch beim „Denken"); kein Crash; Neu-Senden ok. Max-Abo-Auth auf Windows bestätigt.
- **Architektur:** quellen-neutraler Eventstrom (`src/shared/agent.ts`), reine testbare
  `mapSdkMessage()` (`src/main/agent.ts`), IPC `agent:send/stop/event` (`src/main/ipc.ts`),
  Preload-Bridge `window.api.agent`, minimaler React-Chat. SDK NUR im Hauptprozess, contextIsolation.
- **Stolpersteine gelöst:** SDK ist ESM-only → dyn. `import()` aus CJS-Main (sonst ERR_REQUIRE_ESM);
  `ANTHROPIC_API_KEY` defensiv gelöscht (Max-Abo-Schutz); Stop-Latenz durch UI-Entkopplung behoben.
  Lessons: [[lessons/agent-sdk-integration]] · [[lessons/stop-abort-responsiveness]]; Auth-Ergebnis
  in [[decisions/integration-max-abo]] nachgetragen.
- 8/8 Vitest-Tests grün, `npm run verify` + `build` grün; `npm audit --omit=dev` weiter 0 Findings.
- **Nächster Schritt:** 1.2 (Tool-Events als grafische Blöcke im Verlauf).

## 2026-06-13 — 0.4 erledigt: OS-Weiche platform.ts + Vitest → Meilenstein 0 fertig 🎉
- **Gate 0.4 grün:** `src/main/platform.ts` als einzige OS-Weiche (Shell win32→powershell.exe /
  linux→bash; System-Root C:\ bzw. /). Reine, für BEIDE Zweige testbare Funktionen → 4 Vitest-Tests
  grün. grep-Probe sauber: `process.platform` nur in platform.ts.
- **Vitest** eingerichtet (vitest.config.ts, `test`-Script) und in `npm run verify` eingehängt →
  verify = typecheck + lint + **test**.
- **npm audit ehrlich eingeordnet:** `dependencies` ist leer → `npm audit --omit=dev` = **0 Findings**.
  Alle 7 Audit-Treffer (inkl. 1 critical) stecken im Dev-Tooling (vitest/esbuild-Kette), nichts
  davon wird in der App ausgeliefert.
- Lesson: [[lessons/git-commit-message-powershell]] (commit -F statt -m auf Windows).
- **Meilenstein 0 (Fundament) komplett** (0.1–0.4). Nächster: **1.1 Agent-SDK-Anbindung** im
  Hauptprozess (Opus: IPC-Schnitt Haupt↔Renderer; bestätigt nebenbei Max-Abo-Auth auf Windows).

## 2026-06-13 — 0.3 erledigt: Electron-Grundgerüst läuft (Fenster offen)
- **Gate 0.3 grün (visuell bestätigt per Screenshot):** `npm run verify` (typecheck strict + lint)
  grün, `npm run build` baut main/preload/renderer, `npm start` öffnet das Fenster „Claude GUI Pixel".
- **Stack:** electron-vite 2 + Vite 5 + React 18 + TS 5.5 (strict) + ESLint 8. main/preload/renderer
  getrennt, `contextIsolation: true`, Renderer ohne Node (Preload-Bridge minimal, IPC ab M1).
  Framework-Wahl dokumentiert → [[decisions/ui-framework-react]].
- **Stolperstein gelöst (area: infra):** Start-Crash durch `ELECTRON_RUN_AS_NODE=1` aus dem
  VSCode-Terminal → Launcher `scripts/launch.mjs` bereinigt die Variable.
  Lesson: [[lessons/electron-run-as-node-vscode]].
- Follow-up: `npm audit` meldet 4 Findings (2 moderate/2 high, transitiv) — bewusst nicht blind
  `--force`-gefixt; später prüfen. ESLint 8 ist EOL (Migration auf Flat-Config 9 später möglich).
- **Nächster Schritt:** 0.4 (OS-Weiche `src/main/platform.ts`; Gate prüft per grep: kein
  `process.platform` außerhalb des Moduls).

## 2026-06-13 — 0.2 erledigt: Windows-Dev-Umgebung steht
- **Gate 0.2 grün:** in PowerShell laufen `node` v24.13.0 (aktuelle LTS-Linie), `npm` 11.11.0,
  `git` 2.50.1, `claude` 2.1.168. Max-Abo-Login aktiv (Session läuft darin). Nichts nachzuinstallieren.
- **Nächster Schritt:** 0.3 (Electron-Grundgerüst, TypeScript strict, `npm run verify` einrichten).

## 2026-06-13 — 0.1 erledigt: Scaffold auf GitHub gepusht
- **Gate 0.1 grün:** `git push -u origin main --force` → Remote `main` = `5b5f92c` (alle 29
  Scaffold-Dateien liegen auf `github.com/Jfizzel007/Claude_GUI_Pixel`).
- **Stolperstein (area: infra):** Repo war *nicht* leer — GitHub hatte beim Anlegen einen
  Auto-Commit `128d68a` „Initial commit" mit 2-Zeilen-`README.md`. Unabhängige Historie (kein
  gemeinsamer Vorfahr) → normaler Push abgelehnt (non-fast-forward). Mit `--force` die wertlose
  Stub-README überschrieben (User-OK eingeholt). Für den CachyOS-Klon irrelevant (klont `5b5f92c`).
- Hinweis: `git fetch`/`ls-remote` über HTTPS dauert hier ~30 s (Auth-Aushandlung) — kein Hänger.
- **Nächster Schritt:** 0.2 (Windows-Dev-Umgebung: `node`/`git`/`claude --version` prüfen).

## 2026-06-13 — Cross-platform: Windows-Entwicklung startet (Prompt Master)
- User-Wunsch: sofort auf Windows loslegen statt auf CachyOS zu warten. Entscheidung:
  **eine Codebase**, kein Fork → [[decisions/cross-platform-ein-codebase]].
- `Claude_GUI_Pixel_W` = Klon desselben Repos, **ab jetzt die aktive Arbeitskopie**;
  Remote zeigt auf `github.com/Jfizzel007/Claude_GUI_Pixel`. Alter Ordner `Claude_GUI_Pixel`
  ist nach dem ersten Push verzichtbar (CachyOS klont später von GitHub).
- PLAN umgebaut: M0 = Windows-Fundament (+ neuer Schritt 0.4 `platform.ts`-OS-Weiche),
  neuer M7 = CachyOS-Umzug & Validierung. Spec/CLAUDE.md entsprechend aktualisiert.
- **Nächster Schritt:** `/next` → PLAN-Schritt 0.1 (GitHub-Push; braucht GitHub-Login des Users).

## 2026-06-11 — Projekt aufgesetzt (Prompt Master)
- Interview + Spec bestätigt, Scaffold komplett angelegt (CLAUDE.md, spec.md, PLAN.md,
  `.claude/` mit Commands/Agents/Settings, Vault).
- Entscheidungen: [[decisions/tech-stack-electron]] · [[decisions/integration-max-abo]].
- Konzepte notiert: [[concepts/agent-event-mapping]] · [[concepts/xp-training-loop]].
- Referenzen: [[sources/pi-emote]] · [[sources/hermes-agent]] · [[sources/stil-referenzen]].
