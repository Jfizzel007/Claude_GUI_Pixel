# Plan — Claude GUI Pixel

> MVP in kleine, **verifizierbare** Schritte zerlegt. Jeder Schritt hat ein Erfolgskriterium (Gate).
> Status: [ ] offen · [~] in Arbeit · [x] verifiziert fertig · [»] zurückgestellt (mit Begründung + Wiedervorlage).

## MVP-Ziel

**Stufe 1 = „erster Abend":** Desktop-App startet auf Windows, Claude-Chat läuft über das Max-Abo,
Tool-Aufrufe erscheinen als grafische Blöcke, Arbeitsordner wählbar, Permission-Modus umschaltbar.
Ohne Charakter, ohne Pixel-Design — Funktion vor Stil. (CachyOS-Validierung später: Meilenstein 8.)

## Meilenstein 0 — Fundament (Windows, ab sofort)

- [x] 0.1 Scaffold zu GitHub pushen (`git push -u origin main` — Remote ist schon gesetzt) — *Gate:* Repo auf GitHub zeigt alle Scaffold-Dateien — *Modell:* Sonnet
- [x] 0.2 Windows-Dev-Umgebung prüfen/komplettieren: Node LTS + Git (winget falls fehlt); Claude Code CLI läuft mit Max-Abo-Login (vorhanden) — *Gate:* `node --version` (≥ LTS) + `git --version` + `claude --version` laufen in PowerShell — *Modell:* Sonnet
- [x] 0.3 Electron-Grundgerüst (TypeScript strict, electron-vite o. ä.): leeres Fenster „Claude GUI Pixel"; `npm run verify` einrichten (typecheck + lint) — *Gate:* `npm start` öffnet Fenster auf Windows; `npm run verify` grün — *Modell:* Sonnet
- [x] 0.4 OS-Weiche als Modul (`src/main/platform.ts`): Shell-Wahl (win32 → `powershell.exe`, linux → `bash`), Pfad-Helper; einzige erlaubte Stelle für OS-Abfragen — *Gate:* Unit-Test für beide OS-Zweige grün; **Probe:** grep findet kein `process.platform` außerhalb des Moduls — *Modell:* Sonnet

## Meilenstein 1 — Motor (= Stufe-1-Erfolgskriterium)

- [x] 1.1 Agent-SDK-Anbindung im Hauptprozess: Prompt senden, Antwort streamt ins UI (Rohdarstellung reicht) — *Gate:* Frage → gestreamte Antwort sichtbar; **Probe:** Stop-Button mitten im Stream → sauberer Abbruch, kein Crash. Bestätigt nebenbei den Max-Abo-Auth-Weg auf Windows — *Modell:* Opus (Architektur: IPC-Schnitt Haupt↔Renderer)
- [x] 1.2 Tool-Events als grafische Blöcke im Verlauf (Read/Write/Edit/Bash/Web, ein-/ausklappbar mit Detail) — *Gate:* „Lies Datei X und fasse zusammen" zeigt Tool-Block mit Dateiname + Ergebnis; **Probe:** unbekannter Event-Typ → generischer Block statt Crash — *Modell:* Sonnet
- [x] 1.3 Ordnerwahl: nativer Dialog setzt `cwd` der Session; aktueller Ordner immer sichtbar — *Gate:* „Lege test.txt an" landet im gewählten Ordner (Windows-Pfad mit Leerzeichen testen!); **Probe:** Ordnerwechsel während laufender Antwort wird sauber verhindert/angekündigt — *Modell:* Sonnet
- [x] 1.4 Permission-Schalter (default / acceptEdits / plan / bypass) mit Warnstufe bei bypass — *Gate:* in `default` fragt die App vor Edits, in `acceptEdits` nicht; **Probe:** bypass nur nach explizitem Warn-Dialog aktivierbar — *Modell:* Opus (sicherheitsrelevant)
- [x] 1.5 Eingebettetes echtes Terminal (xterm.js + node-pty, Shell aus `platform.ts`; Windows: ConPTY, `electron-rebuild` für node-pty einplanen) — *Gate:* `Get-ChildItem` läuft im Panel; **Probe:** Terminal offen + Claude-Session gleichzeitig aktiv → keine gegenseitige Störung — *Modell:* Sonnet

## Meilenstein 2 — Pixel-Design-System

- [x] 2.1 Vier anklickbare HTML-Design-Richtungen (`design/`) generieren: z. B. bunt-chunky (PixelLab-Typo), Milady-hell, pastell-chibi, minimal-pixel — User wählt/kommentiert — *Gate:* 4 HTML-Dateien öffnen sich im Browser; Favorit + Begründung in `vault/decisions/` — *Modell:* Opus (Design) — Tipp: `/fast` zum Iterieren
- [x] 2.2 Design-Tokens + Pixel-Font + Dark/Light-Paletten-Toggle in der App — *Gate:* Umschalten ändert nur Farben (Screenshot-Vergleich), Layout identisch — *Modell:* Sonnet
- [x] 2.3 Sidebar-Gerüst mit allen Tabs (Dashboard · Gehirn · Agents · Skills · Ordner · TODOs · Notizen · Training), Platzhalter-Inhalte — *Gate:* Navigation funktioniert; **Probe:** Fenster schmal ziehen → nichts überlappt unlesbar — *Modell:* Sonnet
- [x] 2.4 Pixel-Hintergrundszene (Baum & Deko) hinter dem Verlauf, dezent — *Gate:* Verlauf bleibt voll lesbar (Kontrast-Check in beiden Paletten) — *Modell:* Sonnet + Aseprite-MCP

## Meilenstein 3 — Kontrolle

- [x] 3.1 Tool-/MCP-/Skill-Übersicht mit An/Aus-Schiebern — *Gate:* deaktiviertes Tool wird real verweigert (**Probe:** Claude auffordern, es zu nutzen → Ablehnung sichtbar im Verlauf) — *Modell:* Opus (greift in Permissions ein)
- [x] 3.2 Agents- & Skills-Ansicht: listet `~/.claude/` (Windows: `C:\Users\<name>\.claude\`) + Projekt-Ebene — *Gate:* vorhandene Einträge erscheinen mit Beschreibung; **Probe:** leerer Ordner → leere Ansicht ohne Fehler — *Modell:* Sonnet
- [x] 3.3 TODOs- & Notizen-Tab (einfache Markdown-Dateien im App-Datenordner) — *Gate:* Eintrag anlegen/abhaken überlebt App-Neustart — *Modell:* Sonnet

## Meilenstein 4 — Gehirn (Obsidian)

- [x] 4.1 Vault-Auswahl + Markdown-Renderer + klickbare `[[Wikilinks]]` — *Gate:* `vault/` dieses Projekts öffnen, `index.md` lesbar, Links navigieren; **Probe:** kaputter Wikilink → Hinweis statt Crash — *Modell:* Sonnet
- [x] 4.2 Gehirn-Aktivität: wenn Claude in den Vault schreibt, zeigt der Tab es (Datei-Watcher + Markierung) — *Gate:* `/lesson` aus der App heraus → neue Datei erscheint live im Tab — *Modell:* Sonnet

## Meilenstein 5 — Charaktere

- [x] 5.1 Sprite-Player in der UI: Zustände idle/think/read/write/tool/success/failure, Frames aus Sprite-Sheets — *Gate:* Test-Sprite durchläuft per Debug-Menü alle Zustände flüssig — *Modell:* Sonnet
- [x] 5.2 Event-Mapping live: SDK-Events → Charakter-Zustände (siehe `vault/concepts/agent-event-mapping.md`) — *Gate:* echte Session → Animationen wechseln passend; **Probe:** unbekanntes Event → idle, kein Hängen nach Session-Ende — *Modell:* Opus (Zustandsmaschine)
- [x] 5.3 Charakter-1-Assets im Chibi-Pixel-Stil, alle Zustände — *Gate:* User-Abnahme; jede Animation hat ≥2 Frames und loopt sauber — *Modell:* Opus + Vision — **ERLEDIGT 2026-06-14:** Profi-Figur (Anime-Chibi-Teufelmädchen, Twin-Tails/Hörner/rote Schleife) via **PixelLab** (Agent-Hand-Pixel-Ceiling ~65 → PixelLab löste die Qualität). **49-Frame-Spritesheet** (`character-1.png` 4704×96) mit **7 voll animierten Zuständen**: idle (Atmen), think (Hand-an-Wange + Blinzeln), read (Buch blättern), write (auf Block schreiben), tool (Schweißermaske + Bunsenbrenner-Flamme nach unten), success (freudiges Hüpfen), failure (trauriges Absacken). Je Zustand eigener `frameTag` (7-Frame-Loop) + Tempo. Player/Event-Mapping (5.1/5.2) greifen ohne Umbau. Commit 3f2ebe8.
- [x] 5.4 Sprechblasen: kurze Kommentare zu Ereignissen — *Gate:* erscheinen/verschwinden animiert; **Probe:** viele Events schnell hintereinander → keine Blasen-Flut (Queue/Drosselung) — *Modell:* Opus — **ERLEDIGT 2026-06-14:** `speech-bubble.ts` (reine Logik: `shouldSpeak` mit Drosselung THROTTLE_MS=1600, success/failure umgehen die Drossel; `lineFor` Text-Pool je Zustand) + Hook `useSpeechBubble` (HOLD→`out`→entfernen, Timer-Cleanup). Blase über dem Kopf, CSS-Ein-/Ausblend-Animation (`bubble-in`/`bubble-out`) + umrandeter Zipfel. **Probe bestanden:** Test „7 schnelle Wechsel in 600 ms → genau 1 Blase". Live verifiziert (Screenshot: „Läuft!" über dem Kopf). Zusätzlich: Figur auf **scale 2 (192px)**, absolut verankert → ragt nach oben in den Chat (User-Wunsch). verify grün (182).

## Meilenstein 6 — Training (XP-System)

- [x] 6.1 Trainings-Konzept festziehen: Metriken je Tool-Typ, Level-Schwellen, Gehirn-Dateien auf User-Ebene (`~/.claude/`), Schutz vor Selbstbewertungs-Inflation — *Gate:* Decision in `vault/decisions/`, vom User abgenickt — *Modell:* Opus → [[vault/decisions/training-xp-konzept]]
- [x] 6.2 Training-Tab: Spezialisten-Liste, XP-Balken, Level, Verlaufskurve, Gehirn-Viewer — *Gate:* mit Mock-Daten korrekt gerendert; **Probe:** Agent ohne Trainingshistorie → Level 0, keine NaN-Anzeige — *Modell:* Sonnet
- [x] 6.3 Trainings-Loop v1 (Beispiel Aseprite): Lauf → Eval (objektive Metrik + strenger Judge) → Lesson ins Gehirn → XP-Update — *Gate:* ein kompletter Lauf erzeugt Score, Gehirn-Eintrag und XP; **Probe:** absichtlich schlechtes Ergebnis → Score sinkt, kein Level-Up — *Modell:* Opus → **erledigt:** Spezialist `aseprite-meister`, 6 Läufe via Aseprite-MCP, strenger Judge-Subagent (Doer≠Judge: Münze 87 … Probe „Stern" 15). App liest die echten `~/.claude/training/`-Daten **live** und sank in der Probe sichtbar **L3 → L2**. Speicher: `~/.claude/{agents,training,skills}/`. [[vault/lessons/aseprite-add-frame-kopiert-cel]] · [[vault/lessons/training-loop-v1-aseprite-meister]]
- [x] 6.4 Trainings-Loop v2 (referenz-getrieben) + GUI-Steuerung + Tool-Recherche/-Ausbau — *Gate:* App zeigt Training live (Status-Pille + Lauf x/N + Balken + Konfig-Formular → `request.json`), Judge ehrlich geeicht, Tools/Server laufen, verify+build grün — *Modell:* Opus → **erledigt:** TRACING/Clean-Redraw-Methodik; strenger **Anker-geeichter** Judge; **4 selbstgebaute Tools** (`posterize_clean`/`shade_ramp`/`silhouette_clean`/`sel_out`); **diivi-MCP-Server** (`run_lua_script` + Animations-/QA-Tools) lokal eingerichtet; GUI-Trainings-Steuerung. **Erkenntnis:** Char-1 plateaut ~56–69 (Agent-Ceiling für komplexes Anime-Gesicht @96px über 5 Ansätze); Selbst-Judge inflationiert (74 vs unabhängig 56 → Doer≠Judge bestätigt). Echte Pro-Figur → PixelLab/Mensch. [[vault/lessons/aseprite-agent-ceiling-und-methodik]]

## Meilenstein 7 — Selbst-Verbesserung & Härtung (aus `Verbesserungen.md`)

> Aus den Multi-Agenten-Audits (6 Code-Bereiche + Gehirn) + dem Wissensarchiv `Prompt_Master/knowledge`
> konsolidiert in **`Verbesserungen.md`** (4-Phasen-Roadmap). Kernmuster, das alle Phasen adressieren:
> **„versprochen ≠ erzwungen"** — Leitplanken existierten als Prompt-Text/Doku statt als erzwungener,
> getesteter Code. Leitsatz: *die Autonomie-Leiter nicht höher bauen als das Sicherheitsnetz trägt.*

### Phase 1 — Leitplanken hart + Fundament (ERLEDIGT 2026-06-15)
Billigste Hoch-Impact-Fixes zuerst (chirurgisch, auf sauberer Architektur). Commits `fad9010` ·
`15fc503` · `dae533c` · `3dfa9e4`; Gate je grün (249 Tests + build).

- [x] 7.1 **MCP-Gating + Sichtbarkeit** — `canUseTool` prüft `disabledTools` VOR dem Auto-Allow; die
  kostenpflichtigen PixelLab-Tools sind jetzt in der Werkzeuge-Ansicht sichtbar + echt schaltbar (MCP
  nur einhängen wenn Key da + nicht alle deaktiviert). **Wozu:** „deaktiviert = wirklich gesperrt" galt
  ausgerechnet für die einzigen Geld-kostenden Tools NICHT → Budget-/Kontroll-Lücke geschlossen.
- [x] 7.2 **Apply gehärtet** — Secrets (`.env*`/`.mcp.json`) werden NIE angewandt (`touchesSecrets`, +Test);
  Schutzdateien (Self-Steering/Build) beim manuellen Apply **bestätigungspflichtig** (`force`). **Wozu:**
  bisher prüfte nur der seltene Auto-Apply-Pfad — manuelles Apply + Loops konnten eigene Leitplanken/
  Secrets still überschreiben.
- [x] 7.3 **read-only-Rollen konsolidiert** (`READ_ONLY_DISABLED`, eine Quelle) für Planner/Reviewer/
  Decider/Judge. **Wozu:** duplizierte Listen → beim Hinzufügen eines mutierenden Tools wird keine mehr
  vergessen; Bash explizit ausgeschlossen. Befund: der „Reviewer-Bash"-Audit war FALSCH (`tools` lässt
  nur die 7 Built-ins zu) → am Code verifiziert statt ein Nicht-Problem zu „fixen".
- [x] 7.4 **Session-Verklemmung behoben** — `current=session` erst direkt vor `try` (trainingStart hatte
  echtes Wurf-Risiko via `writeProgress`/Parsing). **Wozu:** ein Wurf in der Vorbereitung konnte den
  einzigen Session-Slot dauerhaft auf „busy" verklemmen (App bis Neustart tot).
- [x] 7.5 **app-brain wahr gezogen** — `architecture.md` + `capabilities.md` kennen jetzt selfsteer.ts,
  Training-Backend, in-process-MCP (Stand 2026-06-15); toter Wikilink `[[self-steering-gui-endstate]]`
  (3×) → Vault-Seite. **Wozu:** das Selbst-Gehirn war veraltet → selbstverstärkendes Risiko (stale Karte
  → falsche Selbst-Änderung). Lektion: [[vault/lessons/leitplanke-als-code-nicht-prompt]].
- [x] 7.6 **Infra/Härtung** — CI (`.github/workflows/ci.yml`: verify+build auf windows + ubuntu, Node 20,
  `npm ci --ignore-scripts`); `engines.node >=20` + `.nvmrc`; **CSP** (prod-strikt via `onHeadersReceived`,
  Dev unangetastet); globaler **`:focus-visible`** (Tokens). **Wozu:** Backup-Beweis vor dem Laptop-Wipe +
  Cross-Platform-Frühwarnung; „Node-24-lügt-gegen-Electron-20" entschärft; letzte XSS-Verteidigungslinie;
  App erstmals sichtbar tastaturbedienbar (vorher 0 Fokus-Stile).
einfahc mal 
### Phase 2 — Gehirn ehrlich machen (GEPLANT, nächster Block)
Ziel: die zwei offenen Lern-Schleifen schließen, die das System sonst still verfallen lassen.

- [x] 7.7 **Index-First erzwingen** — `vault/index.md` (gekürzt) zusätzlich zu `core.md` an jede Dashboard-
  Anfrage hängen (oder `search_brain` als in-process-MCP-Tool). *Gate:* eine Wissensfrage zieht
  nachweislich den Index/relevante Seiten heran, ohne dass der Mensch es anstößt. **Wozu:** heute geht nur
  `core.md` real an den Agenten, NICHT der Index — „Index zuerst" ist Hoffnung statt Mechanismus. —
  **ERLEDIGT 2026-06-15:** pure `composeBrainContext` ([src/main/brain.ts](src/main/brain.ts), 5 Tests) +
  dünne IO `readVaultIndex`/`readBrainContext`; chirurgisch nur an der Dashboard-Stelle ([ipc.ts](src/main/ipc.ts)).
  verify grün (254). **Live-Gate bestanden** (Screenshot-Automation): Frage nach Tool-Gating/Permission-Lessons
  → Agent zog die 4 korrekten Slugs **wortgleich** aus dem Index, ohne Gehirn-Tab. Commit `58fdb41`.
  [[lessons/index-first-dashboard-kontext]]
- [x] 7.8 **Auto-Write-back ins Gehirn** — nach jedem Self-Steering-/Trainings-Lauf automatisch einen
  Lesson-/Daily-Stub in `vault/` schreiben (Outcome+Verdict+Score; `writeVaultFile` existiert, pfadsicher),
  vom `/dream` später kuratiert. *Gate:* ein Lauf erzeugt einen Vault-Eintrag, der live im Gehirn-Tab
  erscheint. **Wozu:** `selfsteer.ts` schreibt 0× ins Gehirn, `training.ts` nur ins Silo → der versprochene
  Compound-Effekt ist nicht realisiert; Lernen geht verloren. —
  **ERLEDIGT 2026-06-15:** pure Builder `buildWritebackStub`/`writebackStubPath`/`slugify`
  ([src/main/brain.ts](src/main/brain.ts), 5 Unit-Tests) + dünne IO `appVaultRoot`/`writeBrainStub`
  (best-effort, try/catch, schreibt in den eigenen App-Vault `<repo>/vault/daily/`); 3 Hooks in
  [ipc.ts](src/main/ipc.ts): Self-Steering applied + discarded/gatefail, Training **ein Stub pro Batch**
  (nicht pro Lauf — Vault bleibt kuratierbar). *Gate:* `npm run verify` grün (**260**, +1 Integrationstest:
  echte Builder → echtes `writeVaultFile` → gültiger `daily/…​.md`-Pfad + korrekter Inhalt). Probe
  (fehlender/leerer Vault → Skip statt Crash) im Code (Früh-`return` + try/catch). **Live-Gate bestanden**
  (Screenshot-Automation): Self-Steering-Einzelschritt → Builder legte Probe-Datei an, Gate grün/Reviewer
  PASS → **Verwerfen** → Stub `daily/…-selfsteer-…md` (Ausgang: discarded, Reviewer: pass) erschien **live
  im Gehirn-Tab ohne Reload**; main unberührt (`81b935c`), Worktree+Branch sauber entfernt, Probe-Stub danach
  gelöscht. (Discard statt Apply gewählt — kein Repo-Eingriff, keine Credits; Training-Hook gleichartig.)
  [[lessons/auto-writeback-gehirn]]

### Produktrichtung — Klärung (zuerst besprechen, dann Decision)

- [x] 7.9 **Cockpit als Daily Driver — Vision schärfen** (ZUERST gemeinsam besprechen) — Nordstern: die
  GUI vollwertig täglich nutzen, so wie heute VSCode + Claude Code. *Gate:* Decision in `vault/decisions/`
  (priorisierte Lücken + Definition „was macht es zum Daily Driver"), vom User abgenickt. — **ERLEDIGT
  2026-06-15:** [[decisions/cockpit-daily-driver]] (am Code geerdet). **Kernbefund:** Chat hat heute KEIN
  Gedächtnis (One-Shot pro Nachricht, kein `resume`); Multi-Turn + „alte Chats wieder öffnen" = dieselbe
  Mechanik (SDK `session_id` → `resume` + Verlauf auf Platte). **User-abgenickte Priorität:** P1 Multi-Turn+
  Persistenz → P2 Bash (mit Gating, „ja") → P3 Diff-Ansicht → P4 Tempo/Packaging; Phase 3 (Autonomie) folgt
  nach P1–P3. Konkretisiert in 7.10–7.13.

### Daily-Driver-Umsetzung (aus 7.9-Decision, re-priorisiert VOR Phase 3/4)

- [x] 7.10 **P1 — Multi-Turn + Session-Persistenz** (Fundament) — `session_id` aus dem SDK-Init-Event fangen
  → beim Senden `resume: sessionId` mitgeben (Multi-Turn); Verlauf + Session-Index pfadsicher auf Platte
  (Muster wie `notes.ts`/`vault.ts`: pure + dünne IO + Test); UI: Session-Liste, „neuer Chat", „fortsetzen".
  *Gate:* Folgefrage nutzt nachweislich den Kontext der vorigen Antwort; App-Neustart → alte Session wieder
  öffnen + weiterschreiben. *Probe:* leerer/fehlender Store → kein Crash. *Modell:* Opus (engine+ui, IPC/Sicherheit).
  **Wozu:** ohne Gedächtnis kein Daily Driver — und kein Treibstoff für 7.8/Training. —
  **ERLEDIGT 2026-06-15** (2 Commits `d416072`+`6a46e68`): runQuery fängt `session_id` (neues `session`-Event),
  Renderer reicht `resumeSessionId` mit → `query({resume})`; `src/main/sessions.ts` (pure + dünne IO, pfadsicher
  via id-Whitelist, 11 Tests) speichert `{id,title,createdAt,updatedAt,sdkSessionId,items}` als JSON in
  `userData/sessions/`; UI: Verlauf-Drawer (Liste/neu/öffnen/löschen), speichert am Turn-Ende, lädt Verlauf +
  setzt resume beim Öffnen. `npm run verify` grün (**271**, +12). **Live-Gate bestanden** (Screenshot-Automation):
  Multi-Turn — „merke 4711" → Folgefrage „+3" → **4714** ohne Tool-Aufruf; Persistenz — nach **App-Neustart**
  Session in der Liste, Klick lädt den Verlauf neu, „+5" → **1239** (1234+5) = SDK-Session über Neustart resumed.
  [[lessons/chat-sessions-multiturn-persistenz]] · [[decisions/cockpit-daily-driver]]
- [x] 7.11 **P2 — Bash für den Chat-Agenten** (mit Permission-Gating) — `Bash` in `BUILTIN_TOOLS`, abgesichert
  über den vorhandenen `canUseTool`-Flow + Werkzeuge-Schalter (`disabledTools`); Default im `default`-Modus
  bestätigungspflichtig. *Gate:* Agent führt nach Freigabe `npm run verify`/git aus; deaktiviert → wirklich
  gesperrt (Probe). *Modell:* Opus (Sicherheit/Permissions). **Wozu:** volle Coding-Power wie Claude Code. —
  **ERLEDIGT 2026-06-15:** `Bash` als schaltbares Werkzeug (Werkzeuge-Ansicht, auto aus `BUILTIN_TOOLS`),
  **standardmäßig AUS** (`disabledTools`-Seed = opt-in); permission-gated (nicht in `allowedTools`), der
  Prompt **zeigt den Befehl** (`promptTarget`). **Schärfer als nur Toggle:** Shell NUR im (prompted) Chat —
  autonome/bypass-Kontexte bleiben shell-frei (`BUILDER_DISABLED` für Self-Steering-Builder, Producer →
  `READ_ONLY_DISABLED`). Character: Bash → `tool`-Animation. `npm run verify` grün (**271**; Tool-Katalog-Tests
  nachgezogen). **Live-Gate bestanden** (Screenshot-Automation): Toggle aus→an; Agent führte nach Freigabe
  `ls`/`stat`/`chmod`/`icacls` aus (Prompt zeigte jeden Befehl). **Selbst-Fix-Probe (.env-Warnung):** Agent
  erkannte `chmod`=No-Op auf NTFS, prüfte per `icacls` die echte ACL (`PC\user:(R,W)` = schon owner-only)
  und schloss korrekt „schon sicher, Warnung ist git-bash-POSIX-Artefakt" — **kein Fake-Erfolg**.
  [[lessons/bash-werkzeug-im-chat]]
- [x] 7.12 **P3 — Diff-Ansicht für Chat-Edits** — Änderungen des Agenten sehen/reviewen/zurücknehmen
  (baut auf der Self-Steering-Diff-Logik auf), im Pixel-Stil. *Gate:* eine Chat-Edit-Session zeigt einen
  lesbaren Diff + Rücknahme. *Modell:* Sonnet (UI), Opus bei Diff-Edge-Cases. —
  **ERLEDIGT 2026-06-15:** „Änderungen"-Panel (Topbar-Toggle) für den Arbeitsordner — Datei-Liste (git status,
  Status-Badges) + Diff der gewählten Datei (wiederverwendete `DiffView`) + **per-Datei zurücknehmen** mit
  Bestätigung. Engine `src/main/gitwork.ts` (working-tree-fokussiert, NICHT Worktree wie selfsteer): pure
  `parseStatus` + dünne git-IO (`isGitRepo`/`changedFiles`/`fileDiff`/`discardFile`); Rücknahme = `git checkout
  HEAD -- <datei>` (modified/deleted) bzw. pfadgeprüftes Löschen (untracked). IPC/preload `window.api.git`.
  `npm run verify` grün (**277**, +6: `parseStatus` + **Integration mit echtem Temp-git**: modify→Liste→Diff→
  Rücknahme→zurückgesetzt, untracked→löschen, `../`-Schutz). **Live:** Panel-Shell bestätigt (Toggle, Header,
  „Kein Git-Repo"-Zustand auf Home-cwd). Der „mit-Änderungen"-Pfad durchs Panel **nicht** live getrieben — den
  Chat-cwd auf ein Git-Repo zu setzen geht nur über den nativen Ordner-Dialog (auf dem Multimonitor nicht
  automatisierbar); die Diff/Rücknahme-Logik deckt der Integrationstest ab. *Folge-Idee:* cwd per Pfad-Eingabe
  setzbar machen (Ordner-Tab) — bessere UX + live-testbar. [[lessons/diff-ansicht-chat-edits]]
- [x] 7.13 **P4 — Tempo, Stabilität & Packaging** — Latenz/Robustheit + `electron-builder`
  (Windows portable/NSIS). *Gate:* installierbare App startet + Kern-Flows laufen. *Modell:* Sonnet, Opus bei Build-Fails. —
  **ERLEDIGT 2026-06-15:** `electron-builder` + `electron-builder.yml` + Skripte (`dist`, `dist:dir`); Windows
  **portable + NSIS** (je ~125 MB) erzeugt. **Build-Fix (Opus-Triage):** das Agent-SDK bündelt seine `claude.exe`
  und SPAWNT sie — aus einem asar-Archiv nicht startbar (`existsSync` ok, `spawn` scheitert) → **`asar: false`**
  (alles entpackt auf Platte, claude.exe + node-pty starten zuverlässig). node-pty wird von electron-builder
  für die Ziel-Electron rebuilt. **Gate bestanden (live, Screenshot-Automation):** gepackte `Claude GUI Pixel.exe`
  startet, volle UI (inkl. 7.10–7.12), Chat-Flow live OK („Hallo! Die Zahl ist 99."), d. h. gebündeltes SDK +
  claude.exe + Max-Abo-Login funktionieren im Package. `npm run verify` grün (277). Stabilität = robustes
  Packaging; Tempo: keine offensichtlichen Wins nötig. *Offen/Backlog:* App-Icon (Pixel-`.ico`), öffentliche
  Distribution (Login-State nötig). [[lessons/packaging-electron-builder]]

### Phase 3 — Autonomie-Fundament (VOR mehr Auto-Apply)

> **Leitsatz:** *Die Autonomie-Leiter nicht höher bauen als das Sicherheitsnetz trägt.* Quelle: `Verbesserungen.md`
> (Big-Bets a/b/c + 4.2, Audit-Befunde #3/#4/#7/#8). Reihenfolge bewusst: erst getestete Loops + Zustandsautomat
> + **Rollback**, DANN mehr Autonomie. Nötig fürs G5-End-Ziel [[decisions/self-steering-gui-endstate]].

- [x] 7.14 **Self-Steering-Loop-Logik extrahieren + testen** (Big-Bet a) — die Loop-/Orchestrierungslogik
  steckt inline in [ipc.ts](src/main/ipc.ts) (`selfsteerStartLoop`/`-Agentic`: Schritt-Sequenz, Korrektur,
  Abbruch-Übergänge) → in **reine, testbare** Funktionen ziehen (Muster wie `parsePlan`/`parseNextStep`, aber
  die Loop-Steuerung selbst). *Gate:* Unit-Tests für die Loop-/Übergangslogik grün, Verhalten unverändert
  (`npm run verify` grün). *Modell:* Opus (Architektur). **Wozu:** ungetestete Loops sind der Audit-Befund
  „noch nicht autonomie-reif"; Tests sind Voraussetzung für alles Weitere. —
  **ERLEDIGT 2026-06-15:** 5 reine Funktionen in [selfsteer.ts](src/main/selfsteer.ts) —
  `normalizeLoopSteps` (Schritt-Normalisierung), `decideFixedStep` (Schritt-Übergang sequentieller Loop),
  `classifyAttempt` (ok/retry/stop im Korrektur-Loop), `formatDoneList`, `finalizeLoop` (discard/done/stopped
  + `LoopResult`). Beide IPC-Loops (`selfsteerStartLoop` + `selfsteerStartAgentic`) verdrahtet — Seiteneffekte
  (runQuery/git/Events) bleiben im Handler, die **Entscheidungen** kommen aus den reinen Funktionen.
  *Gate:* `npm run verify` grün (**293**, +16 Unit-Tests). **Adversarialer Reviewer (frischer Blick): VERDICT
  PASS** — alle 7 Verhaltens-Kriterien (Event-Reihenfolge/-Bedingungen, Übergänge, `reason`-Strings,
  `selfSteer.gateOk/.verdict`-Zeitpunkte, `finalizeLoop`-Defaults, entfernte `continue`, Stale-`verdict`)
  als deckungsgleich nachgewiesen → reines verhaltenserhaltendes Refactoring. [[lessons/selfsteer-loop-logik-extrahiert]]
- [x] 7.15 **Self-Steering-Zustandsautomat** (Big-Bet b, #7) — expliziter Automat (idle→running→gated→reviewed→
  applying) statt `selfSteer`-Singleton + `current`-Slot ad hoc; **ungültige Übergänge ablehnen** (Race bei
  überlappenden IPC-Aufrufen weg). *Gate:* reine Transitions-Tests (gültig/ungültig); überlappende Start-/
  Apply-Calls werden sauber abgelehnt (Probe). *Modell:* Opus (Zustandsmaschine/Sicherheit). **Wozu:** heute
  können überlappende Aufrufe den Zustand verklemmen/korrumpieren. —
  **ERLEDIGT 2026-06-15:** reiner Reducer `steerTransition(phase, event)` in [selfsteer.ts](src/main/selfsteer.ts)
  mit Phasen `idle|running|awaiting|applying` + Events `begin/subBegin/settle/beginApply/finishApply/reset`
  (gated/reviewed bewusst in `awaiting` zusammengefasst — frei wiederholbare Sub-Schritte, kein linearer Zwang).
  Modul-State `steerPhase` + `steerDispatch` in [ipc.ts](src/main/ipc.ts), verdrahtet in allen 7 Handlern;
  Invariante `selfSteer != null ⟺ phase != idle`. **Geschlossener Bug:** ein zweiter Start während ein Lauf auf
  Entscheidung wartet (`awaiting`) überschrieb bisher `selfSteer` → Worktree-Leak; ebenso Apply mitten im Lauf.
  Jetzt: `begin` nur aus idle, `beginApply` nur aus awaiting → überlappend = sauber abgelehnt (`busy`/„Kein
  aktiver Lauf"). *Gate:* `npm run verify` grün (**300**, +7 Transitions-Tests inkl. Lebenszyklus + alle ungültigen
  Übergänge). **Adversarialer Reviewer: VERDICT PASS** (8 Kriterien: Invariante an allen set/null-Stellen, kein
  Deadlock [runQuery/git-Wrapper werfen nicht], keine Reentrancy-Lücke [begin→selfSteer synchron], `current` vor
  `begin`/Review-Clobbern geprüft, Apply-Leitplanken vor `beginApply`, Merge-Fail→awaiting, Stop-Pfade konsistent).
  [[lessons/selfsteer-zustandsautomat]]
- [x] 7.16 **Echtes Rollback** (#3, #4 — riskantester Schritt) — (a) Merge-Fail → sofort `git merge --abort`
  + Cleanup, Branch vor Merge gegen `main` aktualisieren (nie halb-gemergtes `main`); (b) **Pre-Merge-SHA**
  im Verlauf speichern + „Rückgängig"-Knopf (Revert nach Apply), Push-Fehler differenzieren. *Gate:*
  simulierter Merge-Konflikt lässt `main` sauber (Test/Probe); nach Apply ist „Rückgängig" auf den
  Pre-Merge-SHA möglich. *Modell:* Opus (Git-Sicherheit). **Wozu:** ohne Rollback ist Auto-Apply+Push
  unrückholbar — die gefährlichste Lücke. —
  **ERLEDIGT 2026-06-15:** (a) `applyChange` ([selfsteer.ts](src/main/selfsteer.ts)) gehärtet: `preMergeSha`
  vor jeder Mutation; Branch ZUERST im isolierten Worktree gegen `main` aktualisieren (Konflikt taucht dort
  auf, nicht auf `main`); jeder Merge-Fehler → sofort `git merge --abort` → `main` bleibt makellos; Worktree
  erst NACH Erfolg entfernt. (b) `mergeSha`/`preMergeSha` im Verlauf; neuer `selfsteerUndo`-IPC → `revertMerge`
  (`git revert -m 1 --no-edit` + Push, KEIN Force-Push, Audit-Spur); reiner Guard `canRevert` (nur jüngster
  Apply = Spitze von `main`, nicht schon zurückgenommen) + `markReverted`; UI „↩ Rückgängig"-Button am
  jüngsten Apply + „rückgängig"-Marker. *Gate:* `npm run verify` grün (**308**, +8: reine `canRevert`/
  `markReverted` + **2 Temp-Git-Integrationstests** — Happy-Round-Trip [merged→SHAs→main trägt Änderung→Revert
  stellt zurück] und **Merge-Konflikt lässt `main` MAKELLOS** [HEAD==preMerge, clean, Inhalt unverändert]).
  **Adversarialer Reviewer: VERDICT PASS** — alle Git-Sicherheitsgarantien per echten Proben bestätigt
  (`merge --abort`/`revert --abort` decken alle Fehlerpfade, `-m 1` korrekt, `canRevert` schützt vor
  Nicht-Tip-Revert, Undo nur idle+!current, Wiring vollständig). [[lessons/echtes-rollback-merge-abort-revert]]
- [x] 7.17 **Belastbarer Audit-Trail** (Big-Bet c, #8) — Verlauf-Eintrag um `mergeSha, pushed, stoppedReason,
  perStep[], diffSnapshot` erweitern; in der UI **aufklappbar**. *Gate:* ein Lauf erzeugt einen vollständigen
  Eintrag (SHA/pushed/Reason/Schritte/Diff), UI zeigt ihn aufklappbar. *Modell:* Opus (Daten-/Sicherheitsmodell),
  Sonnet (UI). **Wozu:** Nachvollziehbarkeit ist Pflicht für unbeaufsichtigte Autonomie. —
  **ERLEDIGT 2026-06-15:** `SelfSteerHistoryEntry` um `pushed/stoppedReason/perStep[]/diffSnapshot` erweitert
  (+ Typ `SelfSteerStepRecord`); `mergeSha/preMergeSha` kamen aus 7.16. Beide Loops akkumulieren `perStep`
  (Titel · passed/failed · verdict · attempts beim autonomen Loop) + `stoppedReason` auf `selfSteer`; apply
  schreibt zusätzlich `pushed` + `diffSnapshot` (gekappt via reiner `clampSnapshot`), discard liest den Diff
  VOR dem Worktree-Entfernen. UI: Verlauf-Zeilen **aufklappbar** (Caret) → Ende-Grund, Merge-SHA + gepusht +
  Pre-SHA, Schritt-Liste, Diff (`DiffView`); alte Einträge ohne Felder bleiben crashfrei. *Gate:* `npm run
  verify` grün (**311**, +3: `clampSnapshot` + Audit-Felder-Persistenz-Round-Trip). **Adversarialer Reviewer:
  VERDICT PASS** (perStep deckungsgleich mit Schritt-Ausgängen, kein Off-by-one, Abbrüche zählen nicht,
  rein additiv, UI verträgt Altdaten, Persistenz gekappt). *Backlog (vorbestehend, außer Scope):* ein
  Mehrschritt-Lauf mit `completed===0` wird ohne Verlauf-Eintrag weggeräumt — späterer Schritt.
  [[lessons/audit-trail-perstep-aufklappbar]]
- [x] 7.18 **Agent-native UI-Verifikation** (`data-verify` + Playwright, 4.2 ⭐) — React-Komponenten
  `data-verify`-Attribute geben (Tab-Zustand, Stream-Status, Self-Steer-Phase, Sessions, Diff-Panel) +
  **Playwright-MCP** einbinden → Self-Steering/Tests öffnen den Renderer headless, lesen `data-verify`, prüfen
  Invarianten (statt Screenshot-Scraping). *Gate:* ein Playwright-Lauf liest `data-verify` headless + prüft
  eine Invariante (z. B. Self-Steer-Phase nach einem Schritt) grün. *Modell:* Opus (Test-Infrastruktur).
  **Wozu:** macht die heute fragile UI-Live-Prüfung (Screenshot-Automation) robust + agent-first. —
  **ERLEDIGT 2026-06-16:** `data-verify`-Attribute an den Schlüsselstellen — `main` (`data-verify-tab`),
  `chat` (`-streaming`/`-sessions`/`-changes`), `selfsteer` (`-phase`, = 7.15-Automat), Sidebar-Tabs
  (`tab-<id>`). `scripts/ui-verify.mjs` startet die **echte gebaute App** via Playwright `_electron`
  (echtes `window.api`/IPC, KEIN Mock), liest `data-verify` headless und prüft 4 Invarianten; eigener
  `--user-data-dir` (echte Sessions/Verlauf unberührt), `ELECTRON_RUN_AS_NODE` nur fürs Kind entfernt.
  `playwright-core` als devDep (kein Browser-Download — `_electron` nutzt die Projekt-Electron); Skript
  `test:ui` (= build + verify), **bewusst NICHT in `verify`/CI** (braucht Display). *Gate:* `node
  scripts/ui-verify.mjs` grün (4 Invarianten: Boot-Tab dashboard · Chat nicht-streaming · Klick→Tab
  selfsteer · Self-Steer-Phase idle); `npm run verify` weiter grün (311). **Adversarialer Reviewer: VERDICT
  PASS** — Ehrlichkeit empirisch bewiesen (vertippter Selektor/fehlendes Attribut → Exit 1, kein Falsch-Grün),
  echte App, userData-Isolierung greift, Pipeline unberührt. [[lessons/agent-native-ui-verify-playwright]]

> **Phase 3 KOMPLETT (7.14–7.18, 2026-06-15/16):** Autonomie-Fundament steht — getestete Loop-Logik,
> Zustandsautomat, echtes Rollback, Audit-Trail, agent-native UI-Verifikation. Das Sicherheitsnetz trägt
> nun mehr Autonomie (G5-Endziel [[decisions/self-steering-gui-endstate]]).

### Phase 4 — Cockpit-Reife & universelles Gehirn (GEPLANT, nach Phase 3)

> **Leitgedanke (Opus, 2026-06-16, vom User abgenickt):** Phase 1–3 haben aus der GUI ein *sicheres,
> selbst-umbaubares* Cockpit gemacht — aber nur für sich selbst und mit dem eigenen Gehirn. Phase 4 macht
> daraus ein **universelles Werkzeug**: es versteht *jedes* Projekt, auf das du es richtest, verbessert es
> sicher und wird dabei dauerhaft klüger. Der Moat gegenüber generischen Agent-Desktops (Hermes/OpenClaw …)
> sind **drei Dinge, die die nicht haben**: ein *kompoundierendes Gedächtnis*, *sicherer Selbstumbau* und
> eine *affektive Pixel-Identität*. Jeder Block unten zieht an genau einem davon. Reihenfolge bewusst: erst
> das Gehirn universell machen (Fundament), dann den Selbstumbau darauf öffnen, dann Charakter + Politur.
> Disziplin wie in Phase 3: jeder Schritt mit Gate **+ Probe abseits Happy Path**, Doer≠Judge-Review, Commit,
> Vault-Eintrag. Quelle Politur-Cluster: `Verbesserungen.md` (Phase-4-Backlog) + Folge-Ideen aus 7.12.

#### Block A — Universelles Gehirn (Fundament + größter Moat)

- [x] 7.19 **Pro-Projekt-Gehirn beim Ordnerwechsel laden** (Fundament) — Wird ein Ordner gewählt (cwd),
  erkennt die App dessen **eigenes Gehirn** und speist es als „Karte zuerst" ein: `vault/index.md` (falls da)
  + `PLAN.md` des Ordners — **zusätzlich** zum immer-geladenen Selbst-Kern (`app-brain/core.md`).
  `readVaultIndex`/`composeBrainContext` ([brain.ts](src/main/brain.ts)/[ipc.ts](src/main/ipc.ts)) suchen den
  Index künftig **zuerst im cwd**, dann Fallback GUI-Repo; Index-First-Disziplin bleibt (nur Index, Seiten
  on-demand). *Gate:* Fremd-Ordner mit `vault/` wählen → eine Wissensfrage zieht **dessen** Slugs (nicht die
  der GUI), am eigenen GUI-Ordner weiter das GUI-Gehirn (verifizierbar via `data-verify`/zitierte Slugs).
  *Probe:* Ordner **ohne** `vault/` → kein Crash, nur CLAUDE.md (SDK) + Selbst-Kern. *Modell:* Opus
  (Kontext-Architektur). **Wozu:** heute lädt nur die CLAUDE.md des Ordners automatisch (SDK-Default) — `PLAN.md`
  + Obsidian-Gehirn des Fremd-Projekts nicht. Größte Lücke zum „Daily Driver über *alle* Projekte". —
  **ERLEDIGT 2026-06-16:** reine `resolveProjectBrain(cwd, home, exists)` ([brain.ts](src/main/brain.ts)) wählt
  das Projekt-Gehirn: (1) `<cwd>/vault/index.md` → dieses + `<cwd>/PLAN.md`-Pointer; (2) cwd === home (kein
  Ordner gewählt) → GUI-Heimat-Gehirn; (3) gewählter Fremd-Ordner ohne Vault → keiner (nur Selbst-Kern +
  CLAUDE.md via SDK). `composeBrainContext` um `planPath`-Pointer erweitert (Index-First: nur Pfad, nicht der
  PLAN-Inhalt). Dünne IO `readProjectBrain` + umgebautes `readBrainContext` in [ipc.ts](src/main/ipc.ts) (nur
  der Chat-Send-Pfad betroffen). *Gate:* `npm run verify` grün (**316**, +5: PLAN-Pointer an/aus + alle 3
  `resolveProjectBrain`-Zweige). **Adversarialer Reviewer: VERDICT PASS** — Selbst-Kern bleibt IMMER injiziert,
  alte „immer GUI-Vault"-Logik greift nachweislich nicht mehr (Probe bestanden), TOCTOU sauber abgefangen,
  chirurgisch. **Live verifiziert (2026-06-16, User):** Fremd-Projekt `Datenprojekt` gewählt → der Agent
  las **dessen** `vault/lessons` (outcomes/factors/ranks) und fasste sie zusammen — nicht die GUI-Lessons.
  *Hinweis:* cwd zeigte auf den `\vault`-**Unterordner** → der Agent fand die Lessons per Exploration; für die
  7.19-**Auto-Injektion** des Index (vorgeladene Karte + PLAN-Pointer) den **Projekt-Wurzel**-Ordner wählen,
  der `vault/` enthält. [[lessons/pro-projekt-gehirn-cwd]]
- [x] 7.20 **Projektübergreifendes Gehirn** (kompoundierendes Lernen) — Zweischichtig: eine **globale**
  Lessons-/Decision-Schicht (im Selbst-Gehirn `app-brain/`, projektunabhängig) zusätzlich zur pro-Projekt-Schicht
  (`vault/`). Eine Lesson aus Projekt A („node-pty unter Windows …") wird in Projekt B abrufbar.
  Retrieval-Muster wie `search_brain` (Index-First, area-skopiert), nicht Voll-Dump. *Gate:* eine in Projekt A
  geschriebene globale Lesson taucht bei einer passenden Frage in Projekt B im Kontext auf. *Probe:* sehr viele
  Lessons → Retrieval bleibt fokussiert (kein Kontext-Überlauf, Kappung greift). *Modell:* Opus (Wissensmodell).
  **Wozu:** das einzige Feature, das die App mit *jedem* Projekt klüger macht — ein kompoundierendes
  Ingenieurs-Gehirn statt Wegwerf-Kontext. **Kein Konkurrent hat das.** —
  **ERLEDIGT 2026-06-16:** globale Schicht `app-brain/lessons/` (index.md + 3 echte projektübergreifende Seeds:
  doer-not-judge, leitplanke-als-code, index-first-retrieval). `composeBrainContext` ([brain.ts](src/main/brain.ts))
  auf **Schichten** (`BrainLayer[]`) umgestellt; `readGlobalBrainIndex` ([ipc.ts](src/main/ipc.ts)) liest aus dem
  App-Repo (`app.getAppPath()`-Kandidaten wie `core.md`) → **immer da, egal welcher Ordner**. `readBrainContext`
  speist jetzt 3 Lagen: Selbst-Kern (immer) + Globales Gehirn (immer) + Projekt-Gehirn (cwd, 7.19). Kappung
  `INDEX_MAX_CHARS` **pro Schicht**, leere Schichten weggelassen, Index-First (nur Karte + Wurzel-Pointer).
  *Gate:* `npm run verify` grün (**317**; geschichtete `composeBrainContext`-Tests inkl. global+projekt-Reihenfolge,
  Kappung pro Schicht, Leer-Fälle). **Adversarialer Reviewer: VERDICT PASS** — Selbst-Kern genau einmal, globale
  Schicht gleicher (bewährter) Mechanismus wie core.md → wirklich projektübergreifend, Refactor vollständig
  (ein Aufrufer), Seeds echt global, robust. *Verschoben auf 7.22:* die agent-native **Schreib-Seite**
  („merk dir global" per in-process-MCP-Tool) — gehört zu den Schreib-Pfaden. [[lessons/globales-gehirn-schichten]]
- [x] 7.21 **Memory-gestützter Reviewer** — der adversariale Reviewer (G5.2) lädt VOR dem Urteil die
  `area`-passenden Lessons (via Retrieval aus 7.20) und prüft den Diff *gegen vergangene Fehler*. *Gate:* ein
  Diff, der eine dokumentierte Lesson verletzt (z. B. hartkodierte Farbe trotz Token-Regel), wird vom Reviewer
  als FAIL mit Verweis auf die Lesson erkannt. *Probe:* keine passende Lesson → Reviewer arbeitet normal weiter
  (kein Hängen, kein Falsch-FAIL). *Modell:* Opus (Sicherheit/Qualität). **Wozu:** „nie zweimal denselben
  Fehler" wird **erzwungener Mechanismus** statt Hoffnung — Wissen wirkt aktiv beim Prüfen. —
  **ERLEDIGT 2026-06-16:** `readBrainContext`/`readProjectBrain` um einen **cwd-Parameter** erweitert
  ([ipc.ts](src/main/ipc.ts)); alle **3** Self-Steering-Reviewer (sequentieller Loop, agentischer `runReviewer`,
  `selfsteerReview`-Handler) bekommen jetzt `appBrainCore = readBrainContext(<worktree>)` statt nur `core.md` —
  also die **Lessons-Karten** (Global + Worktree-Projekt, „Index zuerst", gekappt) zum gezielten Read. Builder/
  Planner/Decider bleiben auf `core` (chirurgisch). [reviewer.md](.claude/agents/reviewer.md) angewiesen
  („Gehirn-Abgleich": 1–3 passende Lessons öffnen, bei Verletzung FAIL **mit Slug**; keine passende → normal
  weiter, nichts erfinden). *Gate:* `npm run verify` grün (**317**). **Adversarialer Reviewer: VERDICT PASS**
  (genau die 3 Reviewer geändert, Worktree-cwd korrekt, kein Dashboard-Regress, Probe abgedeckt [Kern+Global
  bleiben], Read auf absolute Lesson-Pfade möglich, nur Karten = kein Bloat). *Live (2026-06-16):* Im Test lehnte
  schon der **Builder** den Token-Verstoß ab (Linie 1, kennt CLAUDE.md) → kein Diff erreichte den Reviewer
  (Verteidigung in der Tiefe). Der Reviewer-**Lesson-Intake** ist per Assembly-Proof bestätigt: er bekommt
  Selbst-Kern + globale Lessons + Worktree-Projekt-Index inkl. `[[lessons/design-tokens-theme-system]]`. Ein
  behavioraler FAIL bleibt schwer forcierbar (der Builder zensiert offensichtliche Verstöße selbst).
  [[lessons/memory-gestuetzter-reviewer]]
- [x] 7.22 **Agent-native globale Schreib-Seite (`merke_global`)** — vervollständigt den 7.20-Moat: ein
  in-process-MCP-Tool `mcp__gehirn__merke_global` (schaltbar in Werkzeuge, Muster wie `createPixellabMcp`),
  damit man aus JEDEM Projekt eine projektübergreifende Lesson nach `app-brain/lessons/` schreibt (+ Index-Append).
  *Gate:* `merke_global` in Projekt A → die Lesson liegt in `app-brain/lessons/` + im Index → erscheint dank 7.20
  in Projekt B im Kontext (Schreib-Kreis geschlossen). *Probe:* deaktiviertes `merke_global` → wirklich gesperrt
  (canUseTool deny); doppelter Titel → kein doppelter Index-Eintrag. *Modell:* Opus (in-process-MCP/Permissions).
  **Wozu:** das kompoundierende Gehirn (7.20) wird **self-service** — „merk dir das projektübergreifend" per Tool,
  statt manuell Dateien zu pflegen. —
  **ERLEDIGT 2026-06-16:** pure Builder `buildGlobalLesson`/`globalLessonRelPath`/`appendGlobalIndexLine`
  ([brain.ts](src/main/brain.ts)) + thin IO `writeGlobalLesson` & `createGehirnMcp` ([gehirn-tools.ts](src/main/gehirn-tools.ts));
  in [ipc.ts](src/main/ipc.ts) verdrahtet (mcpServers kombiniert pixellab+gehirn, immer gemountet wenn aktiv;
  `canUseTool` auto-allow/deny via `disabledTools`; Werkzeuge-Katalog + toolsSetEnabled). Schreibt **nur** nach
  `app-brain/lessons` des GUI-Repos (nicht in den cwd). *Gate:* `npm run verify` grün (**327**, +9: pure Builder +
  `writeGlobalLesson`-Temp-Round-Trip inkl. Idempotenz). **Reviewer fand 1 echten FAIL** (Titel „index" → `index.md`
  → kuratierter Index überschrieben = Datenverlust); **gefixt** (reservierter Slug `index`→`index-lesson` + Test);
  **Re-Review: VERDICT PASS** (alle Casing-Varianten geschützt, keine weiteren Kollisionen, kein Regress, Pfad-
  sicher, Permission-Schalter wirksam). *Live-Grenze:* der Agent-Aufruf von `merke_global` im echten Chat (braucht
  Login) nicht live getrieben; Schreiblogik + Wiring voll getestet/reviewt, Cross-Projekt-Sichtbarkeit = 7.20 (bewiesen).
  [[lessons/merke-global-mcp-schreibtool]]
- [x] 7.22b **Lernen aus Self-Steering-Fails (Fehler-Stub + `completed===0`-Loch schließen)** — wenn ein
  Self-Steering-Lauf nichts Verifiziertes hinterlässt (`completed===0`, wird heute still verworfen), automatisch
  einen **Fehler-Stub** ins Gehirn schreiben (Reason + gescheiterte Schritte = das Fehlermuster), via der 7.8-
  Stub-Infra (`writeBrainStub`/`buildWritebackStub`). *Gate:* ein Lauf mit `completed===0` hinterlässt einen
  Stub in `vault/daily/` (im Gehirn-Tab sichtbar). *Probe:* erfolgreicher Lauf (`completed>0`) schreibt KEINEN
  Fehler-Stub (nur der spätere Apply/Discard-Stub). *Modell:* Opus. **Wozu:** das System lernt aus eigenem
  Scheitern; schließt das bekannte 7.17-Audit-Loch (gescheiterte Läufe hinterließen keine Spur). —
  **ERLEDIGT 2026-06-16:** pure `buildFailNote(reason, failedStepTitles)` ([brain.ts](src/main/brain.ts)) +
  in beiden Loops (`selfsteerStartLoop` + `-Agentic`) im `fin.discard`-Zweig ein `writeBrainStub`
  (`kind:'selfsteer'`, outcome `gatefail`/`discarded`, note = `buildFailNote`) — genau **ein** Stub pro
  gescheitertem Lauf, best-effort, `gateOk` vor dem Nullen gelesen. *Gate:* `npm run verify` grün (**330**, +3:
  `buildFailNote`). **Adversarialer Reviewer: VERDICT PASS** (nur bei `completed===0`, kein Doppel-Stub [Phase
  nie `awaiting`], kein Spam, kein Regress an den Apply/Discard-Stubs). [[lessons/lernen-aus-fails-stub]]
- [x] 7.22c **Auto-Lesson am Session-Ende (Vorschlag-UI)** — am Ende eines Chats schlägt die App 0–2 Lesson-/
  Decision-Kandidaten aus dem Verlauf vor (annehmen/editieren/verwerfen → ins Projekt- oder globale Gehirn).
  *Gate:* eine Session erzeugt einen annehmbaren Kandidaten; Übernehmen landet im Gehirn. *Probe:* triviale
  Session ohne Erkenntnis → kein aufgedrängter Kandidat. *Modell:* Opus (UI + LLM-Extraktion). **Wozu:**
  „merken" wird ein Klick statt Disziplin. *(Aus 7.22b herausgelöst — eigener UI-/LLM-Flow.)* —
  **ERLEDIGT 2026-06-16:** Button „💡 Lessons" im Chat → `lessons.suggest(transcriptToText(items))` (LLM-Extraktion
  über den Verlauf, READ_ONLY, busy-gated) → 0–2 Kandidaten; editierbares Panel (Titel/Body/area/scope) →
  `lessons.save` schreibt ins Projekt-Gehirn (`cwd/vault/lessons` via `writeVaultFile`) oder globale Gehirn
  (`writeGlobalLesson`, 7.22). Pure `parseLessonCandidates` (robust: Prosa/Fence-eingebettetes JSON, kappt 2,
  filtert title/body) + `buildLessonDoc` (DRY-Refactor von `buildGlobalLesson`, byte-identisch) +
  `transcriptToText`. *Gate:* `npm run verify` grün (**338**, +8) · `npm run test:ui` grün (App/ChatView booten).
  **Adversarialer Reviewer: VERDICT PASS** (pfad-sicher doppelt abgesichert, `parseLessonCandidates` crash-fest,
  Slot-Muster korrekt, kein 7.22-Regress); 1 Mini-Nit (Index→Referenz beim Entfernen nach `await`) gleich gefixt.
  *Live-Grenze:* die LLM-Extraktions-Qualität im echten Chat (Login) nicht live getrieben; Parsing/Schreiben/
  Wiring voll getestet/reviewt. [[lessons/auto-lesson-vorschlag-ui]]

> **Block A (Universelles Gehirn) KOMPLETT (7.19–7.22c):** Pro-Projekt-Gehirn · globales Gehirn · Memory-
> Reviewer · `merke_global` · Lernen aus Fails · Auto-Lesson-Vorschlag. Liest projektübergreifend, schreibt
> self-service + per Klick, prüft gegen vergangene Fehler, lernt aus dem eigenen Scheitern.

#### Block B — Universeller, sicherer Selbstumbau (der Moat von Phase 3 einlösen)

- [x] 7.23 **Self-Steering auf Fremd-Projekte** (die Killer-Kombi) — Worktree + Gate + Reviewer + Rollback +
  Audit (7.14–7.17) auf das **gewählte Projekt** generalisieren (dessen Gehirn ist via 7.19 geladen). Das Gate
  je Projekt aus dessen `package.json`/Config ableiten (nicht hart `npm run verify`); Schutzpfade/Secrets-Guards
  bleiben. *Gate:* an einem zweiten Repo einen kleinen Schritt durchlaufen lassen → Worktree-Lauf, Gate, Diff,
  Apply/Discard, Rollback — `main` des Fremd-Repos bleibt sauber. *Probe:* Projekt ohne Test-/Build-Skript →
  klarer Hinweis statt Crash (Gate „nicht definiert"). *Modell:* Opus (Architektur/Git-Sicherheit). **Wozu:**
  „das Cockpit verbessert *jedes* Projekt sicher, auf das du es richtest" — hier zahlt sich die ganze Phase 3 aus. —
  **ERLEDIGT 2026-06-16:** `targetRepo()` ([ipc.ts](src/main/ipc.ts)) = Git-Toplevel des cwd, sonst GUI-Fallback;
  in alle 3 Start-Handler + Planner verdrahtet → `selfSteer.repo` friert das Ziel ein. **Basis-Branch** nicht
  mehr hart `main`: `currentBranch(repo)` erfasst (main/master/…), als `selfSteer.baseBranch` durch ALLE
  `getDiff`/`applyChange`/Worktree-Update gefädelt. **Gate aus `package.json` abgeleitet** (reine `deriveGateSteps`:
  verify→build, je falls vorhanden; keins → `{ok:true, gated:false}` + Hinweis). **Kein Auto-Apply ohne Gate**
  (`gated===false` → blocked, nur manuell). **Agenten** (Builder/Reviewer/Decider/Planner) immer aus dem
  **GUI-Repo**. **Undo** am `entry.repo` (Fremd-Apply rückgängig; Alt-Einträge → GUI-Fallback). **UI:** Ziel-Repo-
  Badge im Self-Steering-Kopf (Projekt vs. GUI). *Gate:* `npm run verify` grün (**347**, +Temp-Git: applyChange
  (baseBranch=master)+revert, runGate-Ableitung mit/ohne Skript, repoToplevel/currentBranch) · `test:ui` grün.
  **Adversarialer Reviewer: VERDICT PASS** — Fremd-`main` makellos in allen Fehlerpfaden, baseBranch-Threading
  vollständig (kein hartes `main`), `node_modules`-Junction kann Fremd-Repo nie löschen, kein Regress am GUI-Pfad.
  *Live-Grenze:* der volle In-App-Lauf (mit LLM-Builder, braucht Login) nicht getrieben — die Engine ist
  end-to-end gegen echtes Git/npm getestet; Abnahme an `c:\tmp\selfsteer-sandbox` nach App-Neustart.
  *Mini-Backlog:* Fremd-Repo im detached-HEAD-Zustand → unklare Fehlermeldung (Basis bleibt aber sauber).
  [[lessons/self-steering-fremd-projekte]]
- [x] 7.24 **Eval-Suite für die GUI selbst** (Selbstschutz beim Selbstumbau) — eine wachsende Sammlung „die App
  muss X können"-Checks auf der 7.18-Basis (`data-verify` + headless Playwright), die **jeder Self-Steering-Lauf
  grün halten muss** (zusätzlich zu verify+build). *Gate:* die Eval-Suite läuft als Teil des Self-Steering-Gates;
  ein Lauf, der eine UI-Invariante bricht, wird abgelehnt. *Probe:* absichtlich gebrochene Invariante → Lauf
  rot, `main` unberührt. *Modell:* Opus (Test-Infrastruktur). **Wozu:** Unterschied zwischen „kann sich ändern"
  und „ändert sich *sicher*" — die App bewacht ihre eigene Qualität, während sie sich umbaut. —
  **ERLEDIGT 2026-06-16:** als **opt-in Gate-Schritt** verdrahtet — `deriveGateSteps` (7.23) hängt nach `build`
  ein `gate:eval`-Skript an (falls im Projekt vorhanden); die GUI definiert `gate:eval` = `node scripts/ui-verify.mjs`
  (kein Doppel-Build — der Gate-Build erzeugt `out/`). Fremd-Projekte ohne `gate:eval` überspringen ihn. Eval-Suite
  von 4 auf **10 Invarianten** gewachsen (Ziel-Repo-Badge, Shell-Navigation aller Haupt-Tabs, Chat nach Nav).
  Kette bei Bruch: ui-verify exit 1 → `gate:eval` exit≠0 → `runGate {ok:false}` → Gate rot → Schritt nicht
  angewandt → `main` unberührt. *Gate:* `npm run verify` grün (**348**, +`deriveGateSteps`-gate:eval-Test) ·
  `npm run test:ui`/`gate:eval` grün (10/10). **Adversarialer Reviewer: VERDICT PASS** — inkl. **Live-Probe**
  (eingeschleuster Fake-Tab → Lauf rot, exit 1 = Ehrlichkeit bewiesen); opt-in korrekt, Reihenfolge nach build,
  isolierte Electron-Instanz, kein Regress (gate:eval NICHT in `verify`). [[lessons/eval-suite-als-gate-schritt]]
- [x] 7.25 **Vorschlags-Modus (advisory Decider)** — der Decider als **Berater**: liest PLAN/Gehirn/git-Status des
  Ziel-Projekts (read-only) und schlägt *dir* den nächsten konkreten Schritt vor — **keine** autonome Ausführung.
  *Gate:* „Was als Nächstes?" liefert einen am Projekt geerdeten Vorschlag ohne etwas zu ändern (read-only).
  *Probe:* nichts Offenes/Ziel erreicht → Berater sagt „fertig" statt zu erfinden. *Modell:* Opus. **Wozu:** senkt
  die Vertrauensschwelle (Mensch entscheidet), nutzt aber die Maschinerie; Autonomie *opt-in*. *(b/geplante Läufe
  → 7.25b.)* —
  **ERLEDIGT 2026-06-16:** `selfsteerAdvise`-IPC ([ipc.ts](src/main/ipc.ts)) führt den `decider` **read-only** auf
  dem Ziel-Repo aus (cwd=Projekt, `READ_ONLY_DISABLED` → nur Read/Glob/Grep, KEIN Worktree/Apply/Commit/Phase,
  kein MCP), `appBrainCore=readBrainContext(repo)` (Projekt-Gehirn), `parseNextStep` → `{step}`/`done`. UI:
  „💡 Vorschlag"-Button im Einzelschritt → füllt nur das Aufgabenfeld vor (führt NICHTS aus), Mensch prüft + Start.
  *Gate:* `npm run verify` grün (**348**) · `test:ui` grün (10/10). **Adversarialer Reviewer: VERDICT PASS** —
  Read-only-Garantie wasserdicht (kein mutierendes Tool im Set, `selfSteer` unangetastet, busy-Guard), „nichts
  erfinden" via `parseNextStep`, kein Regress. *Live-Grenze:* Vorschlag-Qualität im echten Lauf (Login) nicht
  getrieben; Wiring/Read-only voll reviewt. [[lessons/vorschlags-modus-advisory-decider]]

> **Block B (Universeller, sicherer Selbstumbau) KERN KOMPLETT (7.23–7.25):** Self-Steering auf Fremd-Projekte ·
> Eval-Suite als Gate · advisory Vorschlags-Modus. (Offen: 7.25b geplante Läufe — Architektur-Entscheid.)
- [x] 7.25b **Geplante (autonome) Läufe / Headless-Einstieg** — einen autonomen Self-Steering-Lauf ohne GUI starten
  (→ Nachtlauf), verantwortbar *weil* Rollback + Audit (7.16/7.17) da sind. *Architektur-Hürde:* `/schedule` plant
  **Cloud**-Cron-Agenten, die das **Desktop**-GUI-Self-Steering nicht antriggern → braucht einen **Headless-Einstieg**
  in die Loop-Orchestrierung (war electron-gekoppelt in `ipc.ts`). *Gate:* ein geplanter Lauf erzeugt einen prüfbaren
  Audit-Trail. *Modell:* Opus. *(Aus 7.25 herausgelöst — eigener Architektur-Entscheid.)*
  - [x] **Schritt 1 — Loop electron-frei extrahieren (2026-06-17):** `runAgenticLoop` in
    [selfsteer-agentic.ts](src/main/selfsteer-agentic.ts) — der autonome Loop (Decider→Builder→Gate→Reviewer→1×Korrektur)
    ohne Electron/IPC/Modul-State; Fortschritt via injiziertem `onEvent`, Gehirn/Agenten/Tool-Gating/Session injiziert,
    Rückgabe `AgenticOutcome` statt `selfSteer`-Mutation. GUI-Handler `selfsteerStartAgentic` ruft sie auf — **verhaltens-
    gleich** (adversarialer Review PASS, eine folgenlose Snapshot-Abweichung dokumentiert). Eine Wahrheit für GUI + CLI.
    `verify` grün (348 Tests), `test:ui` grün. *Commit nach Push.*
  - [x] **Schritt 2 — CLI-Einstieg (2026-06-17):** [selfsteer-cli.ts](src/main/selfsteer-cli.ts) + [build-cli.mjs](scripts/build-cli.mjs)
    bauen `out/cli/selfsteer-cli.cjs` (eigenes vite-SSR-Bundle, kein Electron, SDK extern). Fährt headless DENSELBEN
    `runAgenticLoop` + `brain-fs` + Agenten + Tool-Gating wie die GUI (eine Wahrheit). Aufruf:
    `node out/cli/selfsteer-cli.cjs --goal "…" [--cwd <projekt>] [--max-steps N] [--apply]`. Default **kein** Auto-Merge
    (Branch + Audit-Trail `.selfsteer-runs/` → Mensch merged morgens). **Sicherheit (Review fand+fixte Lücke):** `--apply`
    ist unbeaufsichtigt → erzwingt die GUI-AUTO-Apply-Leitplanken im Code (Secrets nie · echtes Gate · Reviewer strikt
    PASS · keine Schutzpfade · kein force); `PROTECTED_PATHS` um die neuen Engine-Dateien erweitert. *Gate:* echter
    Sandbox-Lauf erzeugte einen prüfbaren Audit-Trail (1 Schritt verifiziert, `main` unangetastet). verify grün (356),
    test:ui grün, Re-Review PASS. [[lessons/headless-apply-zweite-engstelle]]

> **7.25b KOMPLETT (Headless-Einstieg):** der autonome Loop läuft jetzt GUI-frei über eine geteilte Engine
> (`runAgenticLoop` + `brain-fs`) — Basis für geplante Nachtläufe (Zeitbudget-/Scheduler-Aufsatz später, eigener Schritt).

#### Block C — Charakter als echte Intelligenz (der Look IST der Moat)

- [x] 7.26 **Companion mit Gedächtnis + Stimmung** — die Figur surft im Leerlauf relevante Erinnerungen an
  („Letztes Mal hier hat dich der node-pty-Build gebissen") und spiegelt Stimmung aus dem Session-Verlauf
  (Erfolgssträhne → fröhlich, wiederholte Fails → besorgt). Quelle: Retrieval (7.20) + Self-Steering-/Session-
  Historie. *Gate:* nach mehreren Fails wechselt die Figur in einen besorgten Zustand + zeigt einen passenden
  Erinnerungs-Hinweis; bei Erfolg fröhlich. *Probe:* keine relevante Erinnerung → neutrale Idle-Animation, kein
  erfundener Hinweis. *Modell:* Opus (Zustand + Vision). **Wozu:** Ambient Intelligence mit Persönlichkeit —
  unkopierbar ohne deinen Stil; macht die App unverwechselbar *deine*.
  - [x] **7.26a/Kern — Stimmungs-Reducer (2026-06-17):** [mood-state.ts](src/renderer/src/sprite/mood-state.ts) rein/getestet
    (`deriveMood`/`outcomeOf`/`pushOutcome`, Muster wie `reduceCharacterState`): Erfolgssträhne → `happy`, ≥2 Fails in Folge
    → `worried`, sonst `neutral`; `aborted` (User-Stop) zählt nicht; gleitendes Fenster (alte Pannen verblassen). 10 Tests,
    `verify` grün (368). *Visuelle Anbindung + Idle-Hinweis folgen (Design-Frage offen).*
  - [x] **7.26a/UI — Stimmung sichtbar machen (2026-06-17):** `useMood`-Hook (live aus dem Eventstrom) + dezenter
    CSS-Tint via `data-mood` am Canvas (nur saturate/brightness, theme-neutral) + Stimmungs-Sprechblasen
    (`MOOD_BUBBLE_LINES`/`moodLineFor`, Vorrang bei Wechsel) in `SpriteDebug` (Live-Figur) verdrahtet. Design-Wahl:
    Sprechblase + Tint (kein neues Asset). verify grün (370), test:ui grün, Review PASS. *(Seeding aus Historie → 7.26b.)*
  - [x] **7.26b — Idle-Erinnerungs-Hinweis (2026-06-17):** im Leerlauf (>12 s) blendet die Figur EINE zum jüngsten Fehler
    passende Erinnerung ein — **lokal** gematcht (`brain:lessons`-IPC liefert global+Projekt-Index → reiner `pickReminder`,
    Schwelle Score≥2), ohne SDK/Kosten. *Probe erfüllt:* kein Fehler-Kontext / kein guter Treffer → schweigt (kein erfundener
    Hinweis). Pure Teile getestet (`parseBrainIndexEntries`, `keywordsFrom`/`pickReminder`); Lifecycle-Guard gegen async-Nachlauf.
    verify grün (381), test:ui grün, Review PASS.
- [x] 7.27 **Session-Recap + Subagenten-Crew (Charakter 2)** — (a) „Erzähl, was du gemacht hast": die Figur
  fasst die Session in Klartext zusammen (liest Audit-Trail/Transcript); (b) Charakter 2 visualisiert parallele
  Subagenten als kleine Truppe (Backlog-Idee). *Gate:* nach einer Multi-Tool-Session liefert der Recap eine
  korrekte Klartext-Zusammenfassung; parallele Agents erscheinen als eigene Figuren. *Probe:* leere Session →
  „nichts passiert", kein Halluzinieren. *Modell:* Sonnet (UI), Opus bei Recap-Qualität. **Wozu:** Nachvollzieh-
  barkeit menschlich statt Log-Wühlen; die Crew macht Parallelität *sichtbar*.
  - [x] **7.27a — Session-Recap (2026-06-17):** „📝 Recap"-Button/Panel in ChatView. **Hybrid:** lokale, deterministische
    Fakten ([transcript.ts](src/renderer/src/transcript.ts) `recapStats`/`formatRecapFacts`/`isTrivialSession`, immer korrekt,
    kostenlos) + LLM-Erzählung via **Sonnet 4.6** (`recap:generate`-IPC) **nur bei echtem Inhalt**. *Probe erfüllt:* leere/
    triviale Session → „Nichts passiert.", **kein** LLM-Aufruf (dreifach abgesichert). verify grün (387), test:ui grün, Review PASS.
  - [ ] **7.27b — Subagenten-Crew (Charakter 2) → ZURÜCKGESTELLT (Backlog):** kein Backend-Support heute — der Chat-Agent
    hat bewusst **kein `Task`-Tool** (keine parallelen Subagenten), keine `subagent_*`-Events, kein `character-2`-Asset.
    Eine Crew ohne echtes Substrat wäre Fassade. Kommt natürlich mit **echter Parallelität** (7.29 Hintergrund-Jobs /
    Training-/Self-Steering-Pipelines). *(Vault markiert Charakter 2 ohnehin als „später".)*
  - **7.27c — Recap für Headless-Läufe:** den Session-Recap (7.27a) auch auf den `.selfsteer-runs`-Audit-Trail
    (Summary-JSON, 7.25b) anwenden → die GUI „erzählt" auch **Nachtläufe** in Klartext, nicht nur Chat-Sessions.
    - [x] **7.27c/1 — Deterministische Nachtläufe-Liste (2026-06-18):** reines Shared-Modul
      [selfsteer-runs.ts](src/shared/selfsteer-runs.ts) (`RunSummary` + `normalizeRunSummary`/`formatRunFacts`/
      `summarizeRuns`/`runOutcomeMeta`, 17 Tests) + electron-freier Reader [selfsteer-runs-fs.ts](src/main/selfsteer-runs-fs.ts)
      (`readSelfsteerRuns`, best-effort, neueste zuerst, 5 Tests) + IPC `selfsteer:runs` (read-only) + Sektion „Nachtläufe"
      in [SelfSteerView.tsx](src/renderer/src/SelfSteerView.tsx) (Batch-Summary + per-Lauf-Fakten, aufklappbar perStep/
      diffStat, Leerzustand, Design-Tokens). **Kostenlos/kein LLM.** *Gate:* verify grün (**422**), test:ui grün (10) —
      SelfSteerView rendert live gegen die 8 echten Audits. **Adversarialer Reviewer: FAIL→Fix→abgesichert** (perStep
      ließ Nicht-Objekt-Einträge durch → `formatRunFacts` (pro Lauf unbedingt) hätte die Sektion bei EINER kaputten Datei
      gecrasht; gefixt: Element-Filter + Regressionstest). [[lessons/headless-recap-nachtlaeufe-deterministisch]]
    - [x] **7.27c/2 — Optionale Sonnet-Erzählung pro Lauf (2026-06-18):** reine `buildRunRecapFacts(summary)`
      ([selfsteer-runs.ts](src/shared/selfsteer-runs.ts), Fakten-Block als LLM-Erdung; trivial → '') + IPC
      `recap:selfsteer` ([ipc.ts](src/main/ipc.ts), Eingabe = eventsFile-id → Summary im Main NEU gelesen,
      bgJob-gated, Sonnet, nur aus Fakten) + „📝 Erzählen"-Button je Nachtlauf in [SelfSteerView.tsx](src/renderer/src/SelfSteerView.tsx)
      (On-Demand, Busy-Lock, Retry bei ''). **Probe (im Code):** alle 4 Früh-Returns (kein/leerer eventsFile · bg-Slot
      belegt · Lauf nicht gefunden · trivial) liegen VOR `runQuery` → triviale Erzählung kostet null Tokens. *Gate:*
      verify grün (**426**), test:ui grün (10). **Adversarialer Reviewer: VERDICT PASS** (kein-LLM-bei-trivial auf der
      ganzen Kette bestätigt, Slot atomar, eventsFile fließt nur in String-Match [kein FS/Traversal], kein UI-Doppel-
      Trigger). *Live-Grenze:* Erzähl-Qualität im echten Lauf (Login) erst beim Abendlauf prüfbar. [[lessons/headless-recap-nachtlaeufe-deterministisch]]

#### Block D — Daily-Driver-Politur (Pflicht, kein Moat — aus `Verbesserungen.md` + 7.12-Folge-Ideen)

- [x] 7.28 **cwd per Pfad-Eingabe + Projekt-Switcher (2026-06-17)** — Arbeitsordner per Tippen/Einfügen setzen +
  Zuletzt-Benutzt-Sortierung + Pin. [OrdnerView.tsx](src/renderer/src/OrdnerView.tsx): Pfad-Eingabefeld (+ Enter) →
  `folder.set` (Backend validiert schon: statSync + busy-Guard); `Project` um `lastOpened`/`pinned` erweitert,
  `sortProjects` (pinned zuerst, dann zuletzt-benutzt), localStorage-persistiert. *Probe:* ungültiger Pfad → klare
  Meldung „Ordner nicht gefunden", kein Crash. *Modell:* Sonnet (an Builder-Subagent delegiert). verify grün (387),
  test:ui grün (10), adversarialer Review PASS (Pin-Hover-Affordanz nachgebessert). **Löst die 7.12-Live-Grenze.**
- [x] 7.29 **Chat von Hintergrund-Jobs entkoppeln** — lange Läufe (Self-Steering/Training) blockieren den Chat
  nicht mehr; mehrere Vorgänge nebeneinander mit Status. Der `current`-Singleton (heute *ein* Slot) wird zu einer
  kleinen Job-Verwaltung. *Gate:* ein Self-Steering-Lauf läuft, während du im Chat weiterarbeitest — beide sauber
  getrennt. *Probe:* zwei Läufe, die dieselbe Ressource wollen (Worktree) → sauber serialisiert/abgelehnt (baut
  auf dem 7.15-Zustandsautomaten auf). *Modell:* Opus (Nebenläufigkeit/Sicherheit). **Wozu:** echtes Multitasking
  statt „App ist busy" — größter spürbarer Daily-Driver-Gewinn.
  - **User-Idee (einplanen):** ein **sichtbarer „läuft im Hintergrund"-Indikator** (tab-übergreifend, z. B. in
    Sidebar/Shell): welcher Job, seit wann (Laufzeit), aktueller Status/Schritt, Stop-Knopf — während man im Chat
    weiterarbeitet. Das ist der greifbare Beweis der Entkopplung.
  - [x] **7.29a — Slot-Aufteilung (2026-06-17):** der eine `current`-Singleton in [ipc.ts](src/main/ipc.ts) → **`chatJob`**
    (interaktiver Chat-Turn) **+ `bgJob`** (EIN Hintergrund-/Hilfslauf: Self-Steering/Training/Recap/Lessons/Advise/Review).
    Chat ist NICHT mehr durch einen Hintergrund-Job blockiert (und umgekehrt); pro Slot weiter max. einer. Worktree-
    Exklusivität bleibt lückenlos (7.15 `begin` synchron + `bgJob`-Guard, kein `await` dazwischen → atomar); kein
    Permission-Race (bg läuft bypass). verify grün (387), test:ui grün (10), adversarialer Review PASS (Nebenläufigkeit).
  - [x] **7.29b — Sichtbarer Hintergrund-Job-Indikator (2026-06-17):** tab-übergreifender Streifen ([JobIndicator.tsx](src/renderer/src/JobIndicator.tsx),
    in der Shell): Art · Ziel/Specialist · **Laufzeit live** · Stop. Status-Push aus dem Main (`jobs:status`) bei Start/Ende
    der 4 langen Läufe; generischer `jobs:stop` (bgJob). **Regressionsfix:** SelfSteerView stoppte via `agent.stop()` (nach
    7.29a nur Chat-Slot) → auf `jobs.stop()` umgestellt (sonst Self-Steering unstoppbar). verify grün (387), test:ui grün (10),
    adversarialer Review PASS (kein Indikator-Hänge-Pfad, Single-Slot, Tokens-only).
- [x] 7.30 **Kosten/Token-Transparenz + PixelLab-Reife** — Token-Verbrauch je Session sichtbar + PixelLab-Credits
  (Endpoint vorhanden) + Export/Inpaint im Chat. *Gate:* eine Session zeigt verbrauchte Tokens; PixelLab-Balance
  + ein Export/Inpaint-Flow funktionieren. *Probe:* kein PixelLab-Key → Funktionen sauber ausgegraut, kein Crash.
  *Modell:* Sonnet, Opus bei API-Edge-Cases. **Wozu:** Kostenkontrolle (Geld-kostende Tools) + die Pixel-Art-
  Pipeline rund.
  - [x] **7.30a — Token-/Kosten-Transparenz (2026-06-17):** die SDK-`result`-Message trägt `usage`+`total_cost_usd` —
    wurde bisher verworfen. Jetzt: neues `AgentEvent {kind:'usage'}` (mapSdkMessage liest `input_tokens`/`output_tokens`/
    `total_cost_usd`, defensiv), ChatView kumuliert pro Session + zeigt einen Topbar-Badge „▦ 12,3k Tok · ≈ $0,08"
    (Tooltip: Max-Abo = Verbrauchs-Indikator), persistiert in `ChatSession.usage` (Round-Trip Save→Load getestet).
    verify grün (391), test:ui grün, adversarialer Review PASS (fand+fixte: `parseSession` strippte `usage`).
  - [x] **7.30b — PixelLab-Balance + sauberes Key-Handling (2026-06-17):** `getBalance` ([pixellab.ts](src/main/pixellab.ts),
    GET /v1/balance → `usd`, verifiziert `{"type":"usd","usd":…}`) + `pixellab:status`-IPC (kein Key → `{hasKey:false}`,
    Key+ok → Guthaben, Key+Fehler → `{error}`, **Key verlässt den Main nie**). [ToolsView](src/renderer/src/ToolsView.tsx)
    zeigt „Guthaben: ≈ $X" und graut die PixelLab-Tools **ohne Key aus** (Switch gesperrt, „Kein Key"). *Probe erfüllt:*
    kein Key → ausgegraut + klare Meldung, kein Crash. verify grün (391), test:ui grün, adversarialer Review PASS (Key-Hygiene).
  - [x] **7.30c — Export im Chat (2026-06-17):** erzeugte Sprites erscheinen jetzt **inline im Chat** (Vorschau, pixelscharf)
    + **„💾 Exportieren"** (Save-Dialog kopiert die PNG). [ToolBlock](src/renderer/src/ToolBlock.tsx) `SpritePreview` +
    `parseSpritePaths` (rein/getestet); IPC `pixellab:read-png`/`pixellab:export` **pfadsicher** (`isPixellabSpritePath`:
    `path.resolve` + exaktes Segment `pixellab-out` + `.png` → kein Traversal/Geschwister-Bypass; Review fand+fixte den
    schwachen Substring-Guard). verify grün (397), test:ui grün, Re-Review PASS.
    *Aufgeschoben (ehrlich): mask-basiertes **Inpaint** (`POST /v1/inpaint` existiert, braucht aber einen Mask-Editor —
    eigener Schritt) und Symlink-`realpath` im Guard (nur bei bereits-kompromittierter Maschine relevant).*

> **7.30 KOMPLETT:** Token-/Kosten-Transparenz (a) · PixelLab-Balance + Key-Handling (b) · Sprite-Vorschau + Export (c).
- [x] 7.31 **Logging + UI-Politur** — strukturiertes Logging (Main/Renderer, rotierend) für Diagnose + letzte
  UI-Schliffe (Leerzustände, Tastatur, Ladeindikatoren). *Gate:* ein reproduzierter Fehler ist im Log
  nachvollziehbar; UI-Durchlauf ohne sichtbare Brüche (`data-verify`-Eval grün). *Probe:* Log läuft nicht voll
  (Rotation greift). *Modell:* Sonnet. **Wozu:** Reife für den Dauerbetrieb; Diagnose ohne Rätselraten.
  - [x] **7.31a — Strukturiertes, rotierendes Logging (2026-06-17):** [logger.ts](src/main/logger.ts) (JSONL,
    Rotation `app.log` → `.1` → `.2`, max 1 MB×3; pure `formatLine`/`shouldRotate` getestet). Globale Capture:
    Main `uncaughtException`/`unhandledRejection`, Renderer `window.onerror`/`unhandledrejection` → `log:write`-IPC;
    Chat-Fehler (`agent:error`) geloggt (nur `message`, keine Secrets/Prompts). *Gate live bewiesen:* reproduzierter
    Renderer-Fehler stand in `app.log` („nachvollziehbar: true"). *Probe:* Rotation hält den Ordner beschränkt (Test).
    verify grün (401), test:ui grün, adversarialer Review PASS.
  - [x] **7.31b — UI-Politur (2026-06-17):** **Tastatur:** die 3 klickbaren `div`-Zeilen (Sessions-Item, Diff-Datei,
    SelfSteer-Verlauf) sind jetzt echte Tastatur-Buttons (`role`/`tabIndex`/`onKeyDown` Enter+Space, mit
    `e.currentTarget!==e.target`-Guard gegen Doppel-Trigger der verschachtelten Buttons); **Escape** schließt die
    Overlay-Panels (ChatView Sessions/Diff/Lessons/Recap, GehirnView Merk-dir/Editor). **Leerzustand:** `.training__empty`
    gestylt (war Rohtext). Ladeindikatoren bereits flächig vorhanden (Catalog/Tools/Recap/Lessons/Diff/Gehirn). verify
    grün (401), test:ui grün (10, = data-verify-Eval), adversarialer Review FAIL→Fix→PASS (Keydown-Bubble-Race behoben).

### Richtung G5 — „Netz vor Autonomie" (das Sicherheitsnetz ausbauen, BEVOR die Autonomie-Leiter höher klettert)

> **Leitsatz (bestätigt):** Self-Steering ist genau so vertrauenswürdig, wie der Gate eine Regression *fangen würde*.
> Mehr Autonomie braucht daher zuerst ein **stärkeres Netz** (mehr Eval-Abdeckung), nicht mehr Freiheit.
> Self-Steering bleibt ein **Werkzeug, kein Zwang**: kleine, scharf umrissene, gate-abgedeckte, UI/renderer-sichere
> Änderungen → delegierbar; Architektur/Visuelles/Engine-Leitplanken → Mensch (Schutzpfade blocken Auto-Merge by design).

- [~] 7.32 **Eval-Suite ausbauen** (Voraussetzung für mehr Self-Steering-Autonomie) — die `data-verify`/Playwright-
  Suite (7.18/7.24) deckt mehr der echten App ab, damit „Gate grün" mehr bedeutet (fängt Assembly-/Integrations-Regress,
  den reine Unit-Tests verpassen) + sichert die Daily-Driver-Features.
  - [x] **7.32a — Inkrement 1 (2026-06-18):** **10 → 15 Invarianten** in [ui-verify.mjs](scripts/ui-verify.mjs):
    Nav-Invarianten GEHÄRTET (statt nur „Tab-Attribut flippte" jetzt „Tab flippte UND View-Kerninhalt via
    `data-verify` da") für gehirn/werkzeuge/ordner/todos/training; Nachtläufe-Sektion rendert (7.27c abgesichert);
    Verlauf-Drawer öffnet per Toggle **+ Escape schließt** (sichert 7.31b); Änderungen/Diff-Panel öffnet. `data-verify`-
    Haken an 6 View-Wurzeln (jeder Render-Zweig) + 2 Chat-Toggles + Nachtläufe-Sektion. *Gate:* test:ui grün (**15**),
    verify grün (**426**), **Ehrlichkeits-Probe** (gebrochener Selektor → ✖ + Exit 1). **Adversarialer Reviewer:
    VERDICT PASS** (selbst 2 Bruch-Proben gefahren: Selektor + Escape-No-Op → je Exit 1; Datei bit-identisch
    wiederhergestellt; jede neue Invariante als ehrlich/nicht-trivial nachgewiesen). [[lessons/eval-suite-haerten-autonomie-netz]]
  - [x] **7.32b — Inkrement 2 (2026-06-18):** **15 → 21 Invarianten**. Neue `data-verify`-Haken: `catalog-agents`/
    `catalog-skills` (CatalogView), `notizen` (NotesView), `dark-toggle` (Sidebar). Neue Checks: Agents/Skills/Notizen-
    Tabs rendern Inhalt; **Job-Indikator im Leerlauf abwesend** (`.jobind` rendert null ohne Job); **Dark/Hell-Toggle**
    setzt/entfernt `body.dark` + Layout bleibt (sichert das „Dark/Light = nur Paletten-Wechsel"-Versprechen). *Gate:*
    test:ui grün (**21**), verify grün (**429**), Ehrlichkeits-Probe (gebrochener Selektor → ✖ 1/21 + Exit 1). [[lessons/eval-suite-haerten-autonomie-netz]]
  - [x] **7.32c — Inkrement 3 (2026-06-19):** **21 → 22 Invarianten** — **Session-Persistenz** headless abgesichert:
    Session via `window.api.sessions.save` injiziert → App **reload** → erscheint im Verlauf-Drawer (`.sessions__item`)
    → wieder entfernt (kein Reststand). Sichert das „Sessions überleben Neustart"-Versprechen ohne Login. *Gate:*
    test:ui grün (**22**), Ehrlichkeits-Probe (gebrochener Titel → ✖ 1/22 + Exit 1). [[lessons/eval-suite-haerten-autonomie-netz]]
  - [ ] **7.32d — Rest (optional):** Token-Badge braucht eine echte LLM-Session/Login → headless nicht
    deterministisch testbar; zurückgestellt bis Bedarf.

- [x] **G5 Self-Steering-Endausbau** (2026-06-20) — die GUI verbessert sich **autonom + zeitgesteuert + live
  beobachtbar**, Default **strukturell kein Auto-Merge**. **G5.0** reine Bausteine (`isSafeAutoGoal`,
  `autoLoopContinue`, `normalizeSchedule`/`isScheduleDue`, `buildAutoSessionRecap`). **G5.1** autonome
  Ziel-Wahl (read-only Decider + `isSafeAutoGoal`-Filter + „Auto-Ziel"-Button). **G5.2** Auto-Loop
  (`runAutoSession`, no-merge, live, `autoSession`-Sperre, Start/Stop). **G5.3** Scheduler
  (`schedule:get/set/tick` + `userData/selfsteer-schedule.json` + Heartbeat in `App.tsx` + Zeitplan-UI +
  Reentrancy; ehrlich nur bei offener App). **G5.4** Auto-/Scheduler-Läufe schreiben `.selfsteer-runs`-Audit
  (`openAutoRunAudit`) → Nachtläufe-Sektion + Recap. **Befund:** Auto-Loop ist GUI-self-scoped (Fremd-Repos →
  korrekt `DONE`; manuelle Modi laufen gegen jedes Projekt) [[lessons/auto-loop-ist-gui-self-scoped]]. *Gate:*
  verify grün (**465**), test:ui grün (**23**); G5.3 + G5.4 adversarial reviewt → **VERDICT PASS**; Scheduler
  live ausgelöst. [[decisions/g5-auto-loop-scheduler]] — schließt [[decisions/self-steering-gui-endstate]].

- [x] **Custom-Gate für Fremd-Projekte** (2026-06-20) — schließt die im Godot-Praxistest gefundene
  Verifikationslücke: auf **Nicht-npm-Projekten** war das Gate wirkungslos. Jetzt pro Repo konfigurierbarer
  Gate-Befehl (z. B. `powershell -File tools/verify.ps1`), den `runGate` als **Fallback** (npm hat Vorrang) am
  **bestehenden, kontrollierten Kanal** im isolierten Worktree ausführt. **CG.0** reine Funktionen
  (`resolveGate`/`normalizeGateConfig`/`gateForRepo`) · **CG.1** `runGate(…, customGate?)` · **CG.2** Persistenz
  (`userData/selfsteer-gates.json`) + IPC + Verkabelung (4 Gate-Stellen, CLI unverändert) · **CG.3** UI-Sektion
  (nur Fremd-Projekt) + Eval-Invariante 24 · **CG.4** Doku. Sicherheit: Befehl menschlich getippt (kein
  Agent-Pfad), Builder bleibt shell-frei, Auto-Anwenden opt-in. *Gate:* verify grün (**473**), test:ui grün
  (**24**); adversarialer Reviewer **VERDICT PASS**. **CG.5:** `prepareWorktree` teilt zusätzlich
  Godots `.godot/`-Import-Cache (`WORKTREE_SHARED_DIRS`), sonst scheitern Godot-Worktree-Gates am
  fehlenden `.ctex`-Cache. **GUI-Live-Test (IDLE-Game-Kopie) bestätigt:** Gate führt `verify.ps1` aus →
  Godot läuft durch → **✓ Gate grün** + Reviewer PASS → GUI verifiziert Godot-Fremd-Projekt-Änderungen
  end-to-end. [[decisions/custom-gate-fremd-projekte]] · [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]]

> **Empfohlene Kern-Kette (macht es einzigartig):** 7.19 → 7.20 → 7.23 → 7.24/7.21. Ergebnis: *„Ein Cockpit,
> das jedes deiner Projekte versteht, sicher verbessert und dabei dauerhaft klüger wird — mit einer Figur, die
> sich erinnert."* Politur (Block D) parallel/dazwischen nach Bedarf. Danach: G5-Self-Steering-Endausbau bzw.
> öffentliche Version (Backlog). [[decisions/self-steering-gui-endstate]]

## Stufe 2 — Fremd-Projekt-Tauglichkeit (die GUI auf EIGENE Projekte anwenden, besser als VSCode+Claude Code)

> **Quelle:** Multi-Agenten-Analyse 2026-06-20 (Workflow `gui-besser-als-vscode`). Ziel: die bestehenden Moats
> (Gehirn, sicheres Self-Steering, Gate+Reviewer) auf BELIEBIGEN Projekten des Users nutzbar machen. **North Star:**
> das einzige Cockpit, das aus jedem fremden Projekt lernt und sich selbst sicher umbaut. **Leitplanken bleiben:**
> Agenten shell-frei (Ausnahme: gegateter Gate-Lauf), no-merge default, `isSafeAutoGoal`/`PROTECTED_PATHS`/`touchesSecrets`
> als Code. Reihenfolge = höchster Hebel zuerst; FP.1 ist die gemeinsame Wurzel von FP.2/FP.5/FP.8.

- [x] **FP.1 Projekt-Profil-Detektor** (Impact hoch / Aufwand mittel, **WURZEL**) — reine `detectProjectProfile(repoFiles) → {languages, frameworks, manifest, gateHints}` (erkennt `package.json`/`pyproject.toml`/`Cargo.toml`/`go.mod`/`project.godot`/`Makefile`/`CMakeLists`; schlägt Gate-Kandidaten vor: pytest/cargo test/go test/make). Beim Ordnerwechsel einmal ausführen + cachen; als Profil-Layer in `composeBrainContext`/`readBrainContext` einspeisen (Decider+Builder+Reviewer sehen dasselbe Bild); `resolveGate` schlägt bei Nicht-npm den Profil-Gate-Hint als Default vor. *Wo:* NEU `src/main/project-profile.ts` (pure+Tests) · `ipc.ts` folderSet/Choose · `brain.ts` composeBrainContext · `selfsteer.ts` resolveGate. *Gate:* Unit-Tests je Stack grün; Profil erscheint im Dashboard-Kontext. *Risiko:* niedrig (nur Lese-Heuristik → „vermutlich …", nie harte Entscheidung). — **✓ erledigt (2026-06-20):** `project-profile.ts` (`detectProjectProfile`+`formatProfileForContext`, 27 Tests) + Injektion im **geteilten** `brain-fs.readBrainContext` (eine Wahrheit GUI **+** Headless-CLI; aus dem übergebenen cwd, beim Reviewer = Worktree) statt nur im ipc-Wrapper. *Gate:* verify grün (**502**), adversarialer Reviewer **VERDICT PASS**. **`resolveGate`-Auto-Vorschlag bewusst nach FP.5** verschoben (auto-erkannter Befehl braucht menschliche Freigabe → Onboarding). [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]]
- [x] **FP.2 Sprach-adaptiver Decider** (hoch / mittel) — Ziel-Heuristik aus dem GUI-fest-verdrahteten Prompt in reine `buildDeciderPrompt(profile, brainIndex, gitStatus)` verlagern; stack-passende Ziel-Klassen (fehlende Tests/Docstrings, TODO/FIXME, Lint) + dynamischer Gate-Satz statt hart `npm run verify`. GUI-eigene Ziele = Spezialfall. `isSafeAutoGoal`+Schutzpfade unverändert. *Wo:* `ipc.ts` chooseAutoGoal → pure `buildDeciderPrompt()` in `selfsteer.ts` (+Tests); `.claude/agents/decider.md` generischer. *Gate:* auf einem Fremd-Repo liefert der Decider (advise/read-only) sinnvolle Ziele statt DONE. *Risiko:* mittel → erst read-only testen, dann scharf. — **✓ erledigt (2026-06-20):** `buildDeciderPrompt({isGui, profile, status})` (GUI-Checkliste ↔ generische stack-passende Checkliste + Profil-Gate-Satz + Stack-Zeile), `chooseAutoGoal` nutzt sie (`isGui=repo===appRepoRoot()`, `brainfs.readProjectProfile`), decider.md generalisiert. GUI-Prompt wortidentisch (Regressionsschutz), Sicherheitsnetz unberührt. *Gate:* verify grün (**505**), Reviewer **VERDICT PASS**. **Follow-up:** `isSafeAutoGoal`/`PROTECTED_PATHS` für Fremd-Manifeste (Cargo.toml/go.mod/…) generalisieren — eigener Schritt (no-merge + manueller Apply schützen bis dahin).
- [x] **FP.3 Verifizierender Builder: gegateter Test-Lauf (kein offenes Shell)** (hoch / mittel) — eng gefasstes In-process-MCP `mcp__steer__run_gate`, das AUSSCHLIESSLICH den projekt-aufgelösten Gate-Befehl im aktuellen Worktree ausführt (keine Modell-Argumente) → Builder kann zwischen Schritten selbst-verifizieren + korrigieren, ohne offene Shell. *Wo:* NEU `src/main/steer-tools.ts` (createSteerMcp, ruft `selfsteer.runGate`); `selfsteer-agentic.ts` Builder-Call; `canUseTool`-Gating wie pixellab/gehirn. *Gate:* Builder fixt einen absichtlich gebrochenen Test im Loop selbst (Probe). *Risiko:* mittel → genau EIN fester Befehl, Timeout+Output-Cap, Worktree-isoliert. — **✓ erledigt (2026-06-20):** `steer-tools.ts` (`createSteerMcp` + pure `formatGateToolResult`, 5 Tests); nur dem **Builder**-`runQuery` als `mcpServers` injiziert (Decider/Reviewer/Chat bekommen es NICHT); Schema `{}` + Closure-fixierter Befehl/Worktree → Argument-Schmuggel strukturell ausgeschlossen; Bash bleibt gesperrt; best-effort. *Gate:* verify grün (**510**), Reviewer **VERDICT PASS** (Sicherheits-Kernfragen belegt). [[lessons/builder-verifiziert-via-gate-tool-kein-shell]]
- [x] **FP.4 Diagnose-/Report-Schritt als gültiger Loop-Schritt** (mittel / klein) — Schritt-Typ `report`: schreibt Erkenntnis in einen reservierten Notiz-Pfad (Whitelist, kein Quellcode) → legitimer Diff, zählt als bestanden, kein Code-Gate-Zwang. Macht Explore→Plan→Code im autonomen Loop möglich (statt künstlichem `DIAGNOSE.md`-Workaround). *Wo:* `selfsteer-agentic.ts` changed-Logik · `selfsteer.ts` parseNextStep (+Tests). *Gate:* reiner Analyse-Schritt bricht den Loop nicht mehr ab. *Risiko:* niedrig (report-Pfade auf Whitelist). — **✓ erledigt (2026-06-20):** Decider markiert Analyse-Schritte mit `REPORT:`; Builder schreibt NUR nach `.steer-notes/`; pure `parseReportStep`/`reportPathViolations` (`REPORT_DIR`) + `changedFilesSince` erzwingen die Whitelist als getesteten Code → Verstoß = nicht bestanden (resetHard); kein Code-Gate für Report, Code-Gate für Code-Schritte unverändert; reiner Report kann nie auto-gemergt werden (`gated` ungesetzt). *Gate:* verify grün (**516**, +6 Tests), Reviewer **VERDICT PASS** (empirische git-Umgehungsproben Traversal/rename/delete/Lookalike alle gefangen).
- [x] **FP.5 Onboarding-Assistent für neue Fremd-Projekte (ein Klick)** (mittel / mittel) — bei `folderSet` auf Ordner ohne `vault/`: nicht-blockierender Hinweis (Daten aus FP.1) → „Projekt einrichten" legt minimales `vault/` (index+lessons) + PLAN-Stub an, schlägt erkannten Gate-Befehl vor (`gateConfigSet`), warnt bei ungesichertem `.env` (kein Edit). Alles opt-in. *Wo:* `ipc.ts` folderSet + NEU IPC `project:onboard` (`vault.writeVaultFile`); Renderer-Banner. *Gate:* neues Projekt ist in 1 Klick gehirn-/gate-fähig. *Risiko:* niedrig (vorschlagend). — **✓ erledigt (2026-06-20):** NEU `onboarding.ts` (pure `buildOnboardingStatus`/`gitignoreCoversEnv`/Stubs, 13 Tests); Banner NUR für „nacktes" Fremd-Repo (kein vault/CLAUDE.md/.claude → **Prompt-Master-Projekt unangetastet**); Handler `project:onboard-status`/`onboard` mit frischem Re-Check + `existsSync` vor jedem Write → **nie überschreiben**, `CLAUDE.md` nie geschrieben, Gate nur in userData; OrdnerView-Sektion (opt-in) + `.env`-Warnung (nur Hinweis). *Gate:* verify grün (**523**), test:ui grün (**25**), Reviewer **VERDICT PASS** („nie überschreiben" strukturell wasserdicht).
- [x] **FP.6 Leichtes Codebase-Verständnis: read-only `codemap`-MCP** (mittel / **groß**) — deterministisches (ripgrep-basiert, KEIN Embedding-RAG) `mcp__steer__codemap`: „wo ist X definiert/benutzt?" + Import-Abhängigkeits-Skizze; on-demand, read-only, für Chat+Reviewer. *Wo:* NEU `src/main/codemap-tools.ts` (createSdkMcpServer, Zod). *Gate:* Multi-Datei-Frage wird ohne blindes Grep beantwortet. *Risiko:* sicher (read-only), aber Aufwand → erst ripgrep-Wrapper, nur Symbole+Imports. — **✓ erledigt (2026-06-20):** `codemap-tools.ts` mit `find_symbol` (via **`git grep`**, .gitignore-bewusst) + `file_imports`; pure `codemap.ts` (parse/klassifiziere/formatiere, 8 Tests). Sicher: Symbol-Name streng validiert (kein Regex/Shell/Arg-Injection, spawnSync ohne shell), `file_imports` path-traversal-geschützt, read-only. In den **Chat-Agenten** verkabelt (mcpServers + canUseTool-Gating + Katalog). *Gate:* verify grün (**531**), Reviewer **VERDICT PASS** (Injection/Path-Traversal empirisch geblockt). **Follow-ups:** (a) auch dem autonomen Reviewer geben; (b) `git grep` findet nur getrackte Dateien; (c) spawn-Timeout.
- [x] **FP.7 Optionaler Branch-Push + Draft-PR nach grünem Gate** (mittel / mittel) — `applyChange` um opt-in-Modus (pro Repo): statt direkt mergen den verifizierten Branch pushen (kein Force) + via `gh` Draft-PR mit Task/Gate/perStep-Audit als Body. No-merge bleibt Default; Push nur auf gated Stände. *Wo:* `selfsteer.ts` applyChange (+pushBranch/createDraftPR), Repo-Config analog gateConfig, `SelfSteerHistoryEntry.prUrl`. *Gate:* verifizierter Branch erzeugt Draft-PR; `gh`-Fehler crasht nicht (Branch bleibt lokal). *Risiko:* mittel (Remote) → nur verifiziert, nie Force, Draft, opt-in. — **✓ erledigt (2026-06-20):** per-Repo PR-Modus (`selfsteer-apply-modes.json`); `applyAsPr` (push `-u origin`, KEIN Force, dann `gh pr create --draft`), `main` unberührt; `buildPrBody`/`prCreateArgs` rein+getestet (Args-Array → injection-sicher); Apply-Handler verzweigt NACH allen Leitplanken; UI-Schalter + `'pr'`-Ergebnis (prUrl/ghErr) + Eval-Invariante. Graceful: gh fehlt → trotzdem gepusht; Push-Fehler → awaiting, Branch bleibt. *Gate:* verify grün (**536**), test:ui grün (**26**), Reviewer **VERDICT PASS** (main unberührt, keine Injection, kein Force, graceful). **Follow-up:** prUrl auch in History-Detail rendern (aktuell nur direkt nach Apply).
- [x] **FP.8 Kosten-/Usage-Transparenz pro Lauf** (niedrig / klein) — `usage` (Tokens + geschätzte USD) je Self-Steering-/Auto-Lauf in `SelfSteerHistoryEntry` aufsummieren + im Verlauf/Job-Indikator anzeigen (reine Aggregation). *Wo:* `ipc.ts` (usage je Turn) → `SelfSteerHistoryEntry`; Renderer. *Gate:* Verbrauch pro Lauf sichtbar. *Risiko:* niedrig (USD als Schätzung labeln). — **✓ erledigt (2026-06-20):** Akkumulation am EINEN Funnel `sendSelfSteer` (alle Rollen) → `selfSteer.usage`; geschrieben in History (apply/discard/PR) + Auto-Audit (`RunSummary.usage`); reine `formatUsage`/`normalizeUsage` (+2 Tests); Anzeige im Verlauf + Nachtläufe (💸 Tokens · ~USD). *Gate:* verify grün (**538**), test:ui grün (**26**), Reviewer **VERDICT PASS** (kein Doppelzählen, frisch pro Lauf, defensiv).

> **✅ Stufe 2 (Fremd-Projekt-Tauglichkeit) KOMPLETT** — FP.1–FP.8 alle fertig + gegated + reviewt. Die GUI versteht fremde Projekte (Profil), wählt stack-passende Ziele (adaptiver Decider), verifiziert selbst (run_gate), analysiert ohne Abbruch (Report-Schritt), richtet nackte Projekte ein ohne eingerichtete anzufassen (Onboarding), navigiert große Repos (codemap), liefert per Draft-PR (PR-Modus) und zeigt den Verbrauch pro Lauf. **Offene Follow-ups** (klein, optional): prUrl klickbar im Verlauf · codemap auch dem Reviewer · spawn-Timeout · Builder-Shell (bewusst geparkt). **Meilenstein 8 (CachyOS)** bleibt auf Eis.

## Meilenstein 8 — CachyOS-Umzug & Cross-Platform-Validierung ⏸️ AUF EIS

> **AUF EIS GELEGT (User-Entscheid 2026-06-14):** Windows läuft rund → CachyOS/Cross-Platform wird
> vorerst **komplett ausgeklammert** (nicht aktiv verfolgt). Jederzeit wieder aufnehmbar; die
> OS-Weiche in `platform.ts` bleibt vorbereitet. Die folgenden Schritte ruhen bis dahin.

- [ ] 8.1 Setup auf CachyOS: Repo klonen, Node LTS + Git (pacman), Claude CLI + Max-Abo-Login, `npm install` (+ node-pty-Rebuild) — *Gate:* `npm run verify` grün auf Linux — *Modell:* Sonnet
- [ ] 8.2 Alle Stufe-1-Gates (1.1–1.5) auf CachyOS erneut durchlaufen: Shell = bash, Pfade, Auth, Terminal — *Gate:* alle grün ohne Code-Fork; jede nötige Abweichung landet in `platform.ts` + als Lesson (`area: infra`) — *Modell:* Opus bei Fails, sonst Sonnet
- [ ] 8.3 Optisches Abnahme-Pärchen: gleiche Session auf beiden OS, Screenshots vergleichen (Fonts/Rendering) — *Gate:* keine sichtbaren Layout-Brüche — *Modell:* Opus (Vision)

## Backlog (nach MVP)

- **Nach M6 (Wiedervorlage 5.3/5.4):** Aseprite-Spezialist-Agent (aus 6.3) nutzen, um Charakter 1
  neu zu erstellen (deutlich bessere Figur) → Platzhalter `character-1.png` ersetzen, die 7
  Animationen (≥2 Frames, loopt) bauen + Sprechblasen (5.4). Player/Event-Mapping (5.1/5.2) sind
  bereit, Format = Aseprite-Spritesheet-JSON. Decision: [[vault/decisions/charakter-assets-nach-training]].
- Charakter 2 dauerhaft an Subagenten-Aktivität gekoppelt (eigene Animationen).
- Diff-Ansicht für Edits (VS-Code-Niveau und besser, im Pixel-Stil).
- Theme-Editor (eigene Paletten bauen).
- llm_wiki auf `vault/` (Graph + semantische Suche) bei großem Volumen.
- Packaging: electron-builder (Windows: portable/NSIS · Linux: AppImage) — erst wenn täglich genutzt.
- Öffentliche, kostenlose Version (Repo-Public-Schalter, Doku, Setup-Anleitung).

## Offene Fragen

- Auth-Detail: SDK-Session über Max-Abo-Login — Gate 1.1 verifiziert Windows, Gate 8.2 Linux
  (Fallback: CLI-Wrapper `claude -p --output-format stream-json`, gleiche Eventdaten).
- node-pty + Electron auf Windows: falls `electron-rebuild` zickt → Lesson (`area: infra`) und
  ggf. prebuilt-Alternative dokumentieren.
- Electron-RAM auf dem Laptop akzeptabel? Wechselkriterien in `vault/decisions/tech-stack-electron.md`.

---
*Arbeitsweise:* `/next` (= Schritt nehmen → delegieren/umsetzen → **`/gate`** → bei grün abhaken,
**committen**, Lesson/Decision in `vault/`) → nächster Schritt. Bei Gate-Fail: **Triage**, dann auf
Opus eskalieren (siehe CLAUDE.md).
*Gates gut formulieren:* prüfbar (Befehl/sichtbares Verhalten), plus möglichst **eine Probe abseits
des Happy Path** (z. B. „… und bei leerer Eingabe kein Crash").
