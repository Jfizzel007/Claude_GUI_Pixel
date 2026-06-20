# 🎮 Claude GUI Pixel

> Persönliches Claude-Code-Desktop-Cockpit im bunten Pixel-Art-Stil — ein Chat- und Agenten-Cockpit auf dem Claude Agent SDK, das sich (innerhalb klar gegateter Grenzen) selbst und andere Projekte verbessern kann. Alles sichtbar, alles klickbar, mit animierten Pixel-Charakteren.

![Status: in aktiver Entwicklung](https://img.shields.io/badge/Status-in%20aktiver%20Entwicklung-orange)
![Plattform: Windows 11 (primär)](https://img.shields.io/badge/Plattform-Windows%2011%20(prim%C3%A4r)-blue)
![Linux: CachyOS geplant](https://img.shields.io/badge/Linux-CachyOS%20geplant-lightgrey)
![Auth: Claude Max-Abo](https://img.shields.io/badge/Auth-Claude%20Max--Abo%20(kein%20API--Key)-7c3aed)
![Lizenz: privates Projekt](https://img.shields.io/badge/Projekt-privat%20%2F%20Einzelnutzer-red)
![Tech: Electron · TypeScript](https://img.shields.io/badge/Tech-Electron%20%C2%B7%20TypeScript-3178c6)

> ⚠️ **Hinweis:** Dies ist ein **persönliches Einzelnutzer-Projekt** in **aktiver Entwicklung**. Es ist kein Produkt, hat keine externen Nutzer und keine Team-Funktionen. Es läuft primär auf **Windows 11**; Linux (CachyOS) ist vorbereitet, aber noch nicht validiert.

---

## 📑 Inhaltsverzeichnis

1. [Bilder](#-bilder)
2. [Was ist das / Wofür](#-was-ist-das--wofür)
3. [Funktionen im Detail](#-funktionen-im-detail)
4. [Sicherheitsmodell](#-sicherheitsmodell)
5. [Vergleich vs. VSCode-Extensions / agentische Tools](#-vergleich-vs-vscode-extensions--agentische-tools)
6. [Architektur & Tech-Stack](#-architektur--tech-stack)
7. [Status, Grenzen & Roadmap](#-status-grenzen--roadmap)
8. [Erste Schritte](#-erste-schritte)

---

## 🖼 Bilder

Die beiden Pixel-Art-Begleiter, die live auf die Agenten-Ereignisse reagieren (jeweils ein Sprite-Sheet mit sieben Zuständen, 96×96 px pro Frame, generiert via PixelLab):

| Begleiter 1 — „Teufelmädchen" | Begleiter 2 — „Catgirl" |
| :---: | :---: |
| ![Charakter 1](src/renderer/src/assets/character-1.png) | ![Charakter 2](src/renderer/src/assets/character-2.png) |

Die Pixel-Art-Hintergrundszene des Cockpits:

![Hintergrundszene](src/renderer/src/assets/scenery.png)

Screenshots der laufenden App:

<!-- Screenshot hier einfügen -->
![Dashboard / Chat-Cockpit](docs/screenshot-dashboard.png)

<!-- Screenshot hier einfügen -->
![Self-Steering-Ansicht](docs/screenshot-selfsteer.png)

---

## 💡 Was ist das / Wofür

**Claude GUI Pixel** ist ein persönliches Desktop-Cockpit für die Arbeit mit dem **Claude Agent SDK** — gebaut als Electron-App in TypeScript. Statt im Terminal oder in einer IDE-Extension läuft der Agent hier in einem **eigenen, vollständig anpassbaren UI** mit Chat, eingebettetem Terminal, sichtbarem Tool- und Permission-Gating und animierten Pixel-Charakteren.

Der Login erfolgt über das **Claude Max-Abo** — es wird **kein API-Key** verwendet (der Schlüssel wird beim App-Start sogar aktiv aus der Umgebung entfernt, damit keine kostenpflichtige API-Nutzung möglich ist).

Die zentrale Idee dahinter: Das Cockpit soll mit der Zeit ein **kompoundierendes Ingenieurs-Gedächtnis** aufbauen (Obsidian-Vault + projektübergreifendes „Gehirn") und — innerhalb klar gegateter Sicherheitsleitplanken — **sich selbst und andere Projekte verbessern** können (Self-Steering: planen → bauen → Gate → adversarialer Review → manuelle Freigabe). Das ist bewusst ein langfristiges Ziel und teils noch Roadmap (siehe [Status & Grenzen](#-status-grenzen--roadmap)).

**Eine Codebase, zwei Plattformen:** Entwicklung läuft primär auf Windows 11; OS-Spezifika sind streng in einer einzigen Datei (`platform.ts`) gekapselt. Linux (CachyOS) ist vorbereitet, aber noch nicht live validiert — kein OS-Fork.

---

## 🔧 Funktionen im Detail

### 💬 Chat & Cockpit

- **Chat-Agenten-Motor mit Multi-Turn & Session-Persistenz.** Interaktive Chat-Schnittstelle zum Agent SDK. Jeder Turn fängt die SDK-`session_id` und speichert Verlauf + Metadaten pfadsicher als JSON (`userData/sessions/`). Alte Sessions lassen sich aus einem Verlauf-Drawer wieder öffnen (Resume über den SDK-`resume`-Mechanismus). Live-Beweis: Multi-Turn merkt sich Kontext über einen App-Neustart hinweg.
- **Tool-Blöcke im Verlauf.** Agent-Ereignisse (`tool_use`, `tool_result`, `text_delta`) werden als grafische Blöcke gerendert — Tool-Name, Input (eingeklappt) und Ergebnis. Defensives Parsing: unbekannte Event-Typen lassen die UI nicht abstürzen.
- **Eingebettetes echtes Terminal** über xterm.js + node-pty (Windows: ConPTY; Linux: bash, Shell-Wahl aus `platform.ts`). Läuft **unabhängig** vom Claude-Chat — beide stören sich nicht. Das ist eine Besonderheit: ein vollwertiges Terminal in einem Custom-UI **außerhalb einer IDE**.
- **Arbeitsordner-Verwaltung.** Nativer Ordner-Dialog oder direkte Pfad-Eingabe; der aktuelle Arbeitsordner ist immer in der Sidebar sichtbar. Ein Ordnerwechsel lädt automatisch das passende Projekt-Gehirn (siehe unten). Wechsel während eines laufenden Jobs wird verweigert.
- **Diff-Ansicht für Chat-Edits.** Ein „Änderungen"-Panel zeigt die geänderten Dateien des Arbeitsordners (`git status`, Status-Badges modified/deleted/untracked), Klick zeigt den Diff. Per-Datei-Rücknahme mit Bestätigung (`git checkout HEAD -- …` bzw. pfadgeprüftes Löschen untracked Dateien).
- **Bild-Anhänge im Chat.** Dateidialog für Bilder; die Pfade werden dem Prompt vorangestellt, der Agent analysiert sie über das Read-Tool (Vision via SDK).
- **Token-/Kosten-Anzeige.** Token-Verbrauch und Kosten werden aus dem Usage-Event gesammelt und live angezeigt.
- **Multi-Job-Architektur.** Zwei entkoppelte Slots: ein interaktiver Chat-Job und ein Hintergrund-Job (Self-Steering/Training/Recap). Ein langer Hintergrund-Lauf blockiert den Chat **nicht**; ein Status-Indikator zeigt laufende Jobs.

### 🔁 Self-Steering (autonome Selbst-Verbesserung)

- **4-Schritte-Loop:** Decider plant → Builder editiert → Gate prüft → Reviewer reviewt den Diff streng (adversarial). Eine Auto-Korrektur-Schleife ist möglich; danach entscheidet der Mensch über die Freigabe.
- **Isolierter Git-Worktree.** Änderungen laufen auf einem eigenen Branch (`self-steer/<slug>-<id>`) in einem isolierten Worktree. **`main` bleibt unberührt bis zur manuellen Freigabe** (Merge + Push). Der Auto-Modus hat strukturell **keine Merge-Rechte** — er endet immer mit „commit" oder „discard", nie mit „merge".
- **Zustandsautomat mit Reentrancy-Schutz.** Explizite Phasen `idle → running → awaiting → applying`. Ungültige Übergänge (z. B. ein zweiter Start mitten im Lauf) werden abgelehnt — verhindert überlappende Worktrees und Apply-Races. Invariante: `selfSteer != null ⟺ steerPhase != idle`.
- **Echtes Rollback.** Merge-Konflikt → sofort `git merge --abort`, `main` bleibt makellos (per Integrationstest belegt). Nach einem Apply führt der „Rückgängig"-Button `git revert -m 1 --no-edit` aus (Audit-Spur, **kein** Force-Push).
- **Audit-Trail.** Pro Lauf werden Merge-SHA, Pre-Merge-SHA, Push-Status, Stop-Grund, Schritt-für-Schritt-Records (Titel, passed/failed, Reviewer-Verdict, Versuche) und ein gekappter Diff-Snapshot gespeichert — im Verlauf aufklappbar. Autonome/Scheduler-Läufe landen zusätzlich als Audit-Dateien unter `.selfsteer-runs/` (Summary-JSON + Events-JSONL pro Lauf), lesbar in der „Nachtläufe"-Sektion.
- **Rollen mit echtem Tool-Gating.** Decider/Reviewer sind read-only (kein Write/Edit/Bash); der Builder darf Write/Edit, **aber kein Bash**. Diese Gating-Listen sind **Code-erzwungen**, nicht nur Prompt-Bitten.
- **Autonome Auto-Sessions (Scheduler).** Mehrere Ziele können nacheinander im Hintergrund laufen (zeitgesteuert), jedes folgt der normalen Loop-Orchestrierung. Ein `deadline` begrenzt Läufe **zwischen** Schritten (kein Abbruch mitten im Schritt).

### 🧠 Gehirn (Gedächtnis)

- **Zweischichtiges Gehirn.** *Lokal*: Beim Ordnerwechsel lädt die App automatisch `<cwd>/vault/index.md` + den `PLAN.md`-Pointer des Projekts (falls vorhanden). *Global*: projektübergreifende Lessons im `app-brain/` (eine Lesson aus Projekt A wird in Projekt B abrufbar). Dazu der immer geladene Selbst-Kern `app-brain/core.md`.
- **Index-First-Strategie.** Vor jeder Dashboard-Anfrage werden nur die **Karten** (Index-Einträge) injiziert, Seiten on-demand — pro Schicht gekappt, um Kontext-Überlauf zu vermeiden.
- **Obsidian-Vault-Integration.** Vault-Auswahl per Dialog, persistenter Vault-Root, rekursiver Markdown-Lister, Live-Watcher (chokidar → add/change/unlink), klickbare `[[Wikilinks]]`. Schreibzugriffe (z. B. Lessons) erscheinen live im Gehirn-Tab.
- **Auto-Write-back.** Nach jedem Self-Steering- oder Training-Lauf wird ein kuratierbarer Stub nach `vault/daily/` geschrieben (Outcome + Verdict/Score + Reason), vollständig fehlerrobust.
- **Schreib-Tool für den Agenten** (`merke_global`, In-Process-MCP): Der Agent kann eine Lesson ins globale Gehirn schreiben (Titel, Body, `area`, Index-Eintrag — idempotent).
- **Memory-gestützter Reviewer.** Der Reviewer bekommt die `area`-passenden Lessons-Karten und prüft den Diff gegen dokumentierte frühere Fehler.

### 🎓 Training

- **Trainings-Tab mit XP-System.** Spezialisten werden live aus `~/.claude/training/<name>/` geladen (`progress.json`, `stats.json`). Die GUI zeigt XP-Balken, Level (Score-Schwellen) und eine Verlaufskurve.
- **Eval-Loop (Doer ≠ Judge).** Der Specialist produziert ein Asset, ein **separater** Judge bewertet es, der Score wird ins Gehirn geschrieben und der XP-Fortschritt aktualisiert. Belegt: Das **Level sinkt** bei schlechten Scores (echte Beobachtung L3 → L2).

### 🐾 Charaktere

- **Zustandsautomat + Animation.** SDK-Ereignisse werden über einen zentralen Event-Mapper auf sieben Charakter-Zustände abgebildet (idle, think, read, write, tool, success, failure). Der Sprite-Player rendert je Zustand eine Frame-Schleife (96×96 px pro Frame, sieben Zustände je eigener `frameTag`).
- **Sprechblasen mit Drosselung.** Der Charakter spricht auf Zustands-Übergänge (idle schweigt). Ein Text-Pool je Zustand; **frühestens alle 1600 ms** eine neue Blase — **Ausnahme:** Endzustände (success/failure) dürfen immer sprechen. Zusätzlich stimmungsabhängiger Text (worried/happy) bei Stimmungswechsel.
- **Charakter-Umschaltung.** Zwei Begleiter (character-1 „Teufelmädchen", character-2 „Catgirl"), persistent in `localStorage`, über alle Tabs synchron. Beide teilen sich dieselbe Animations-Struktur, nur die Grafik unterscheidet sich.

> Die Charaktere sind ein bewusster **Persönlichkeits-/Freude-Faktor** ohne Produktivitätsvorteil — und in diesem Produktsegment einzigartig: kein anderes produktives Coding-Tool hat live auf Agent-Ereignisse reagierende, animierte Charaktere mit Sprechblasen.

### 🧳 Fremd-Projekt-Fähigkeiten (FP.1–FP.7)

Das Cockpit kann auf **beliebige Projekte** gerichtet werden, nicht nur auf sich selbst:

- **FP.1 — Projekt-Profil-Erkennung.** Heuristische Stack-Erkennung (TypeScript/Python/Rust/Go/Godot/CMake/Maven/Gradle/Make …) aus Top-Level-Dateien + Manifesten; additiv (mehrere Stacks möglich), defensiv geparst, mit Gate-Hinweisen.
- **FP.2 — Sprach-adaptiver Decider.** Im GUI-Modus eine feste Checkliste, im Fremd-Modus generische, stack-bezogene Ziele samt Gate-Vorschlag.
- **FP.3 — Verifizierender Builder.** Der Builder verifiziert über ein eng gefasstes `run_gate`-MCP-Tool (nur der projekt-aufgelöste Gate-Befehl im Worktree) — **keine** offene Shell.
- **FP.4 — Diagnose-/Report-Schritt.** Ein `REPORT:`-Schritt schreibt eine Notiz nach `.steer-notes/` und zählt als bestandener Schritt (Whitelist-erzwungen — kein Code).
- **FP.5 — Onboarding-Assistent.** Ein Banner erscheint **nur für ein nacktes Git-Repo** (kein `vault/`, keine `CLAUDE.md`, kein `.claude/`). Bietet opt-in: `vault/index.md`-Stub, `PLAN.md`-Stub, Gate-Vorschlag aus dem Profil. Bestehendes Setup wird respektiert (nie überschrieben); eine `.env`-Warnung, falls die Datei existiert, aber nicht in `.gitignore` ist.
- **FP.6 — Codemap-MCP (read-only).** Navigation großer Repos ohne Embedding-RAG: `find_symbol` (`git grep` mit Wort-Grenzen, Symbol-Namen streng validiert gegen Regex-/Argument-Injection) und `file_imports` (Dependency-Skizze). Pfad-Traversal-geschützt, respektiert `.gitignore` (nur getrackte Dateien).
- **FP.7 — PR-Modus.** Pro Repo opt-in: pusht den verifizierten Branch und legt einen Draft-PR an (`gh`), `main` bleibt unangetastet, kein Force-Push. Fehlt `gh`, wird trotzdem gepusht (PR dann manuell).
- **FP.8 — Verbrauch pro Lauf.** Token-/Kosten-Verbrauch (Max-Abo-Indikator) wird je Self-Steering-/Auto-Lauf aufsummiert und im Verlauf + in den Nachtläufen angezeigt (💸 Tokens · ~USD).

**Live belegt:** Auf einer Kopie eines Godot-IDLE-Spiels diagnostizierte und fixte das Cockpit einen echten Parse-Fehler im Gate (grün → rot → grün bestätigt), inklusive Custom-Gate (`verify.ps1`) und `.godot`-Cache-Junction im Worktree; der Reviewer nutzte dabei das Projekt-Gehirn.

---

## 🔒 Sicherheitsmodell

Das Sicherheitsmodell ist mehrschichtig und — wo möglich — **als Code erzwungen, nicht als Prompt-Bitte**.

- **No-Merge / Worktree-Isolation.** Self-Steering-Änderungen laufen in einem isolierten Git-Worktree auf eigenem Branch. `main` bleibt bis zur manuellen Freigabe unberührt; der Auto-Modus hat strukturell keine Merge-Rechte.
- **Leitplanken als Code.** Schutzpfade (`PROTECTED_PATHS`: u. a. `selfsteer.ts`, `ipc.ts`, `platform.ts`, `package.json`, `.mcp.json`, `tsconfig*.json`, `.env*`) erfordern manuelle Freigabe. **Secret-Dateien (`.env*`, `.mcp.json`) werden NIE angewendet** — weder automatisch noch manuell, auch nicht mit `force`-Flag. Das ist die letzte Verteidigungslinie. Diese Regeln sind durch Unit-Tests abgesichert.
- **Shell-freie Agenten (Ausnahme: gegatetes `run_gate`).** Builder/Decider/Reviewer haben kein Bash. Der Builder verifiziert ausschließlich über das eng gefasste `run_gate`-MCP-Tool. Nur der **interaktive** Chat-Nutzer kann Bash per Permission-Toggle freigeben (dann im Prompt sichtbar). Bash startet bewusst **deaktiviert** (mächtigstes Werkzeug, opt-in).
- **Echtes Tool-Gating.** Deaktivierte Tools werden vor dem SDK-Aufruf aus der Tool-Liste **entfernt** — das SDK bekommt sie gar nicht erst angeboten (nicht nur per Prompt blockiert). In-Process-MCP-Tools prüfen `disabledTools` zusätzlich im `canUseTool`-Callback. Vier Permission-Modi: `default`, `acceptEdits`, `plan`, `bypassPermissions` (mit sichtbarer Warnstufe).
- **Max-Abo, kein API-Key.** Auth über das Max-Abo; `ANTHROPIC_API_KEY` wird beim App-Start aktiv entfernt, um kostenpflichtige API-Nutzung zu verhindern.
- **Renderer-Isolation.** `contextIsolation: true`, `nodeIntegration: false` — der Renderer hat **keinen** Node-Zugriff. Alles läuft über eine schmale, getypte Preload-IPC-Bridge, die als Zugriffskontrolle dient. Das SDK lebt ausschließlich im Hauptprozess. Eine Content-Security-Policy sperrt inline-Scripts, `eval` und externe Ressourcen im paketierten Build.
- **Permission-Flow ohne Hängen.** Bricht eine Session ab, wird der Permission-Callback auf „deny" aufgelöst statt das SDK warten zu lassen; ausstehende Prompts werden bei Session-Ende aufgeräumt.
- **Rollback als Sicherheitsnetz.** Merge-Konflikt → `git merge --abort`; Rücknahme via `git revert` (Audit-Spur, kein Force-Push).

> **Ehrliche Einordnung:** Beeindruckende Worktree-Isolation, Doer-≠-Judge-Trennung und Defense-in-Depth — aber das Konstrukt eines sich selbst modifizierenden Agenten bleibt grundsätzlich fragil (Prompt-Injection-Risiko ist real). Es ist audit-fähig, aber **nicht** als produktionsreifes Sicherheitsprodukt zu verstehen.

---

## ⚖️ Vergleich vs. VSCode-Extensions / agentische Tools

Ehrlicher Vergleich gegen GitHub Copilot, Cursor, Cline, Continue.dev und Claude Code (CLI). Legende: ✅ stark/vorhanden · 🟡 teilweise/geerbt · ❌ fehlt/nicht geplant.

| Dimension | Claude GUI Pixel | Copilot | Cursor | Cline | Continue | Claude Code CLI |
| :-- | :--: | :--: | :--: | :--: | :--: | :--: |
| Persistentes, projektübergr. Gedächtnis | ✅ (MOAT) | 🟡 | 🟡 | ❌ | ❌ | 🟡 |
| Sicherheitsmodell als sichtbares UI | ✅ | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 |
| Animierte Charaktere (Agent-Events) | ✅ (unique) | ❌ | ❌ | ❌ | ❌ | ❌ |
| Self-Steering (Tool ändert sich selbst) | 🟡 (teils Vision) | ❌ | ❌ | ❌ | ❌ | 🟡 |
| Eingebettetes Terminal | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Agentische Multi-Datei-Edits | 🟡 (SDK-Loop) | ✅ | ✅ | ✅ | 🟡 | ✅ |
| Codebase-Indexing / sem. Suche | ❌ | ✅ | ✅ | ❌ | ✅ | ❌ |
| Inline-Autocomplete / Ghost-Text | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| PR-Review / Git-Workflow-UI | 🟡 (Draft-PR opt-in) | ✅ | 🟡 | ❌ | ✅ | 🟡 |
| Checkpoints / Undo / Rewind | ✅ | ❌ | 🟡 | ✅ | ❌ | ✅ |
| MCP-Unterstützung | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ |
| Cloud-Fleet / Remote-Agenten | ❌ | ✅ | ✅ | 🟡 | 🟡 | ✅ |
| Team-/Multi-User-Features | ❌ | ✅ | ✅ | ❌ | 🟡 | ❌ |

**Wo einzigartig / besser:**
- **Tiefstes persistentes Gedächtnis.** Strukturiertes, versioniertes, `area`-gescoptes Obsidian-Vault + separates `app-brain` mit Skript-gestützter Suche — kein verglichenes Tool hat ein derart queryables Langzeit-Gedächtnis. Copilot Memory und `CLAUDE.md` sind flacher.
- **Sicherheitsmodell als erstklassiges UI-Feature.** Permission-Schalter, Tool-An/Aus-Schieber und Warn-Dialoge sind sichtbar, nicht versteckt.
- **Animierte Pixel-Charaktere**, die live auf Agent-Ereignisse reagieren — in diesem Segment neuartig.
- **Vollständiges Terminal in einem Custom-UI außerhalb einer IDE.**

**Wo (noch) schwächer:**
- **Kein Inline-Autocomplete / keine Editor-Integration.** Es ist ein Chat-/Agenten-Cockpit, kein Code-Editor. Wer Tab-Completion braucht, hält einen anderen Editor offen. Bewusste Entscheidung, aber eine echte Lücke im typischen Coding-Workflow.
- **Kein Codebase-Indexing.** Es erbt die Datei-Lese-Fähigkeiten des Agent SDK (plus Codemap-MCP über `git grep`), aber keine semantischen Embeddings.
- **Kein vollwertiges PR-Review.** Nur ein opt-in Draft-PR-Modus; kein grafischer PR-Workflow.
- **Kein Cloud-Fleet / keine Team-Features.** Explizit Einzelnutzer, lokale Worktrees statt Remote-VMs.
- **Frühe Entwicklungsphase.** Die Konkurrenten sind produktionsreife, millionenfach genutzte Tools — dieses hier hat keine externen Nutzer.

---

## 🏗 Architektur & Tech-Stack

- **Electron + TypeScript (strict)**, gebaut mit electron-vite; **React** im Renderer, Node im Hauptprozess.
- **Agent SDK:** `@anthropic-ai/claude-agent-sdk`, dynamisch importiert, Streaming + Stop, Max-Abo-Login (kein API-Key).
- **Terminal:** xterm.js + node-pty (Windows ConPTY via electron-rebuild).
- **IPC-Modell:** Preload-Bridge mit `contextIsolation: true`; der Hauptprozess hält Gehirn, Sessions und Secrets, der Renderer liest nur über die getypte Bridge.
- **In-Process-MCP-Server:** `pixellab` (REST, Pixel-Art-Generation), `gehirn` (`merke_global`), `codemap` (`find_symbol`/`file_imports`), `steer` (`run_gate`).
- **OS-Weiche nur in [`src/main/platform.ts`](src/main/platform.ts)** — die **einzige** Lesestelle von `process.platform` (per Gate-grep erzwungen). Sie kapselt Shell-Wahl (PowerShell ↔ bash), System-Root und Junction/Symlink-Helfer. Alle Pfade über die `path`-API.
- **Git-Engine:** Worktree-Isolation, Temp-Merges zum Testen, Revert statt Force-Push.
- **Design-System:** CSS-Token-basiert (Dark/Light = reiner Paletten-Wechsel, Layout identisch); Pixel-Hintergrundszene + Charakter-Sprites.
- **Persistenz:** Sessions in `userData/sessions/`, Trainings-XP in `~/.claude/training/`, Write-back-Stubs in `vault/daily/`.

Relevante Module: `src/main/index.ts` (App-Setup, Auth, CSP), `src/main/ipc.ts` (IPC + Gating), `src/main/selfsteer.ts` / `selfsteer-agentic.ts` (Self-Steering), `src/main/brain.ts` / `brain-fs.ts` (Gehirn), `src/main/platform.ts` (OS-Weiche).

---

## 📊 Status, Grenzen & Roadmap

> Die granulare, schrittweise Änderungs-Historie steht in **[`PLAN.md`](PLAN.md)** (jeder Schritt mit Gate-Beweis).

### ✅ Fertig & live verifiziert
- **Stufe 1 (MVP), Meilensteine 0–6:** Fundament, Chat-Motor, Design-System, Tool-/Permission-Kontrolle, Vault-Gehirn, Charaktere + Sprechblasen, Training-Backend — alle mit Gate-Beweis.
- **Autonomie-Fundament (Phase 3 & 7):** Self-Steering-Loop, Zustandsautomat, echtes Rollback, Audit-Trail, agent-native UI-Verifikation.
- **Universelles Gehirn (3 Schichten):** integriert und live (inkl. memory-gestütztem Reviewer).
- **Stufe 2 (Fremd-Projekt-Tauglichkeit): KOMPLETT.** FP.1–FP.8 fertig + gegated + reviewt, am Godot-Test live belegt.
- **Verifikation = hart:** **536 Unit-Tests** grün (typecheck + lint + vitest), **26 UI-Invarianten** (Playwright headless, liest `data-verify`-Attribute; Bruch → Exit 1, kein Falsch-Grün). CI verifiziert + baut auf Windows **und** Ubuntu (Node 20).
- **Packaging:** electron-builder erzeugt Windows portable + NSIS-Installer; die gepackte App startet, Chat läuft über das Max-Abo.

### 🅿️ Bewusst geparkt / ehrliche Grenzen
- **Kein Bash in GUI-Agenten.** Builder/Decider/Reviewer/Chat-Agenten haben kein Shell; der Builder verifiziert nur über `run_gate`. Folge: Fremd-Projekte ohne npm-Gate brauchen für die Verifikation den Menschen (oder ein Custom-Gate).
- **Auto-Loop ist GUI-self-scoped.** Der autonome Auto-Loop sucht fest verdrahtete Pfade des GUI-Projekts; auf Fremd-Repos liefert er korrekt „DONE" (kein Bug — er findet eben keine seiner eigenen offenen Ziele). Die **manuellen** Modi laufen gegen jedes Projekt.
- **Training-Score zu 100 % LLM-basiert.** Der Score ist reine Judge-Bewertung, keine objektive Metrik im Code; der Inflations-Schutz ist eine Prompt-Bitte, nicht erzwungen.
- **Meilenstein 8 (CachyOS) auf Eis.** Noch keine Linux-Validierung; nur Windows-Gates laufen lokal, die CI baut Ubuntu (verify + build), startet die App dort aber nicht.
- **Loop-Falle Diagnose.** Reine Analyse-Schritte ohne Datei-Änderung stoppen den Loop (kein Diff) — gelöst durch den `REPORT:`-Schritt (FP.4) oder durch Verlagern ins Chat.
- **Self-Steering insgesamt:** audit-fähig, aber **nicht produktionsreif** (ein sich selbst modifizierender Agent bleibt grundsätzlich fragil).

### ❌ Nicht geplant / nicht vorhanden
- **Inline-Autocomplete / Ghost-Text / Tab-Completion** (bewusste Entscheidung — Cockpit, kein Editor).
- **Vollwertiges PR-Review-UI** (nur opt-in Draft-PR-Modus).
- **Cloud-Fleet / Remote-Agent-Ausführung** (nur lokale Worktrees).
- **Team-/Multi-User-Features, Sharing, Org-Audit-Logs** (explizit Einzelnutzer-Tool).

### 🗺 Backlog (priorisiert, Auszug)
- spawn-Timeout für saubere Stop-Reaktion · Gehirn-Index-Größe per `/dream` reduzieren · Training-Score auf `0,6 × objektiv + 0,4 × Judge` (braucht Pixel-Diff-Parser) · optional eng gegateter Builder-Shell-Zugang (Sicherheits-Entscheidung offen) · Codemap auch dem Reviewer geben · PR-URL klickbar im Verlauf · App-Icon · CachyOS-Validierung (Meilenstein 8).

---

## 🚀 Erste Schritte

> Persönliches Projekt, primär für Windows 11. Voraussetzung: **Node 20** und ein aktives **Claude Max-Abo** (kein API-Key nötig).

```bash
# 1. Abhängigkeiten installieren
npm install

# 2. Verifikation (typecheck + lint + Tests) — sollte grün sein
npm run verify

# 3. App im Entwicklungsmodus starten
npm start
```

**Login (Max-Abo):** Die App authentifiziert über die bestehende Claude-Session. Stelle sicher, dass du im Claude-CLI eingeloggt bist; die App nutzt die vorhandenen Anmeldedaten. Der `ANTHROPIC_API_KEY` wird beim Start absichtlich ignoriert/entfernt — es entstehen **keine** API-Kosten.

**Optionale Schritte:**
```bash
npm run test:ui     # 26 UI-Invarianten (Playwright headless, gegen die gebaute App)
npm run build       # Renderer (Vite) + Main (esbuild) bauen
npm run dist        # Windows portable + NSIS-Installer paketieren
```

> ℹ️ Dies ist ein **privates Einzelnutzer-Projekt** ohne Support- oder Stabilitätszusage. Es eignet sich nicht für Teams oder den Unternehmenseinsatz.
