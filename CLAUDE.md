# Claude GUI Pixel

> Persönliches Claude-Code-Desktop-Cockpit im bunten Pixel-Art-Stil — eine Codebase für
> Windows und CachyOS — voller Funktionsumfang, animierte Pixel-Charaktere, alles sichtbar
> und klickbar.

## ▶ Weitermachen (lies das zuerst bei Session-Start in diesem Ordner)
Dieses Projekt ist **eigenständig** — du brauchst kein externes Skill. Wenn der User „mach weiter"
(o. Ä.) sagt: führe **`/next`** aus (= PLAN-Schritt holen → Routing → Gate → Vault → Commit).
Manuell ist das: `PLAN.md` (nächster `[ ]`-Schritt) + `spec.md` + `vault/index.md` (+ `area`-relevante
Lessons) lesen → Schritt als **Orchestrator** abarbeiten (s. „Modell-Routing") → **Gate** → bei grün
abhaken, committen, Decision/Lesson in `vault/`.

## Plattform-Hinweis (wichtig)
- **Eine Codebase, zwei Plattformen:** Entwicklung läuft **ab sofort auf Windows 11**
  (dieser Ordner, `Claude_GUI_Pixel_W`). **CachyOS** kommt nach der Linux-Installation dazu —
  Meilenstein 7 validiert dort alle Stufe-1-Gates erneut. **Kein OS-Fork!**
- **OS-Spezifika nur in `src/main/platform.ts`** (Shell-Wahl PowerShell↔bash, Pfad-Helper).
  Überall sonst sind direkte `process.platform`-Abfragen verboten (Gate 0.4 prüft das per grep).
- Bis Schritt 0.3 abgeschlossen ist, existiert **noch kein Code** — `npm run verify` gibt es erst
  danach. Vorher gilt als Gate: das im PLAN-Schritt genannte sichtbare Verhalten.
- Shell auf Windows ist **PowerShell** (kein `&&`-Chaining in PS 5.1; Pfade mit Leerzeichen quoten).

## Projekt-Commands (in `.claude/commands/`)
`/next` nächster PLAN-Schritt komplett · `/gate` Verifikation + adversarialer Review ·
`/lesson <text>` Erkenntnis in den Vault · `/dream` Vault aufräumen/anreichern (alle ~10 Sessions) ·
`/handover` sauberer Sitzungsabschluss. **Bei mehrteiligen Schritten: To-do-Liste führen**
(eingebautes Primitive — Plan sichtbar, nichts geht verloren).

## Überblick
- **Typ:** Desktop-App (Electron, cross-platform Windows + Linux) · **Tech-Stack:** Electron ·
  TypeScript · `@anthropic-ai/claude-agent-sdk` (Max-Abo-Login, kein API-Key) · xterm.js + node-pty
- **Spec:** `spec.md` · **Plan:** `PLAN.md` · **Gedächtnis:** `vault/` (Obsidian)
- **Design:** Pixel-Art bunt, Design-Tokens, Dark/Light = reiner Paletten-Wechsel. UI-Texte Deutsch.

## Konventionen
- TypeScript `strict`. Renderer ohne Node-Zugriff (`contextIsolation: true`), alles über
  Preload-IPC — der Agent-SDK-Code lebt **nur** im Hauptprozess.
- **Pfade immer über `path.join()`/`path`-API** — nie Strings mit `/` oder `\` zusammenbauen.
  OS-Weiche ausschließlich in `platform.ts`.
- Farben/Abstände **nur** über Design-Tokens, nie hartkodiert (Dark/Light-Versprechen).
- Agent-Events: ein zentraler Event-Mapper (`vault/concepts/agent-event-mapping.md`) — Chat,
  Charaktere und Statusanzeigen hängen alle an demselben Strom, kein Sonderweg.
- Surgical Changes (nur Nötiges ändern, Stil bewahren) · Simplicity First (minimaler Code).

## Verifikation (Gate)
Nach jeder Änderung:
```
npm run verify
```
(= typecheck + lint + Tests; wird in PLAN-Schritt 0.3 eingerichtet — bis dahin gilt das im
jeweiligen PLAN-Schritt genannte sichtbare Verhalten als Gate.)
Erst weiter, wenn grün. Bei Fehlschlag: Ursache fixen, nicht drumherum bauen.
- **QA = Bug-Jagd, keine Bestätigung:** „Nimm an, es gibt Probleme — finde sie." Mindestens ein
  Check **abseits des Happy Path** (Probe). Review-Ergebnisse: **erst Befunde, dann Verdict**.
- Bei Gate-FAIL: erst **Triage** (Root-Cause: fehlt ein Tool? Output-Struktur? Widerspruch im
  Kontext?), dann eskalieren — nicht blind neu würfeln.
- UI-Schritte zusätzlich: App wirklich starten (`/run` bzw. `npm start`) und das Gate-Verhalten
  **ansehen** (Screenshot bei Unsicherheit) — nicht nur kompilieren.

## Git-Disziplin (Sicherheitsnetz)
- **Commit nach jedem bestandenen Gate** (kleine, benannte Commits) → billiges Rollback, sauberer Diff.
- Regelmäßig zum privaten GitHub-Repo pushen (`Jfizzel007/Claude_GUI_Pixel`) — das ist zugleich
  das Backup (geplante Laptop-Formatierung!) und die Brücke zwischen Windows und CachyOS.
- In-Session-Rollback: Checkpoints via `Esc Esc` / `/rewind`. Beides ersetzt einander nicht.
- Vor riskanten Experimenten: Branch (oder `claude --worktree` für Parallel-Versuche).

## Modell-Routing (Orchestrierung)
- **Orchestrator (Haupt-Loop): Opus 4.8** — plant, delegiert, verifiziert, schreibt Lessons.
- **Routine-Subtasks → Sonnet-Subagenten** (`claude-sonnet-4-6`); siehe `.claude/agents/`.
- **Schwierig/mehrdeutig oder nach Gate-Fail → Opus** (`claude-opus-4-8`). In diesem Projekt
  grundsätzlich Opus: IPC-/Sicherheits-Architektur (1.1, 1.4, 3.1), Zustandsmaschine Charaktere
  (5.2), Design-Richtungen (2.1), Pixel-Art mit Vision (5.3), Trainings-Konzept (6.1/6.3),
  Cross-Platform-Fails (7.2).
- **Eskalation:** Gate gescheitert → Triage, dann Subtask auf Opus neu; zweimal gescheitert →
  anhalten + Lesson in `vault/lessons/`.
- **Effort pro Agent** (`effort:`-Frontmatter): Default **`high`**; **Review/höchste Denkleistung →
  `max`**; **`xhigh` meiden** (sehr hoher Verbrauch). Constraints via `tools:` durchsetzen
  (z. B. Reviewer read-only).
- **Rückgabe-Vertrag:** Jeder Subagent meldet strukturiert zurück: Geändert · Verifiziert (Befehl +
  Ergebnis wörtlich) · Annahmen · Offenes. (Kommunikationsbruch = häufigste Fehlerquelle.)
- Punktueller Denk-Boost ohne Effort-Wechsel: Wort **`ultrathink`** in den Prompt des harten Schritts.

## Tools & Skills
- **Tool-Reihenfolge:** Claude-Code-Primitives (bash/Dateisystem/Code-Ausführung/Websuche) → Custom
  Tools → MCP (nur bei geteiltem, governtem Bedarf). **Code-Ausführung > Daten in den Kontext laden.**
- **Aseprite-MCP** (global vorhanden, `mcp__pixel__*` + Skill `aseprite`): für alle Pixel-Art-Assets
  (Hintergrundszene, Charaktere, Icons). Bei Art-Schritten Opus nutzen (Vision).
- **Built-ins zuerst:** `/code-review` (Diff-Review) · `/security-review` · `/simplify` ·
  `/verify` / `/run` (App wirklich starten) · `/deep-research` — vorhandene Skills nicht nachbauen.
  Nach den ersten Sessions: **`/fewer-permission-prompts`** (Allowlist aus echter Nutzung).
- **Skill-Finder vor Skill-Bau:** erst Built-ins + vorhandene Skills (global `~/.claude/skills/`,
  projekt `.claude/skills/`) und Primitives prüfen. Neuen Skill nur bei **wiederkehrendem** Bedarf
  bauen (Quelle: bewährte `vault/lessons/`, Kandidaten nennt `/dream`). Wenige, scharfe Einheiten.
- **Subagenten** (`.claude/agents/`) nur für Parallelisierung oder unabhängigen Review.
- **Training starten:** Sagt der User „**starte Training**" / „**weiter**" / „**trainiere `<name>`**" (der
  Trainings-Tab speichert vorher `~/.claude/training/<name>/request.json`), führe den Skill **`training`**
  aus (`.claude/skills/training/SKILL.md`): Auftrag finden → Specialist produziert → **separater** Judge
  bewertet (Doer≠Judge) → Score/Lesson/`progress.json` schreiben. Macht den Trainings-Tab live.
- **Kontext-Hygiene:** Jeder Subagent bekommt nur seinen Auftrag + die für seine **Rolle/`area`**
  relevanten Regeln/Lessons/Dateien — **nicht** den ganzen Vault/alle Lessons. Projektweite Regeln
  hier in `CLAUDE.md`, rollen-spezifische in `.claude/agents/<name>.md`.
  **Areas dieses Projekts:** `ui` · `engine` (SDK/IPC/Permissions) · `art` (Pixel-Assets/Charaktere) ·
  `training` (XP/Evals) · `infra` (Build/Git/Windows/CachyOS) · `general`.

## Empfohlene Settings (Session)
**Opus 4.8** als Orchestrator (`/model opus`; Budget-Alternative: **`/model opusplan`** = Opus plant,
Sonnet führt aus) · **Auto Mode** an · **`/effort high`** (Default; höchste Denkleistung wie Review →
`max`; **`xhigh` meiden** — sehr hoher Verbrauch) · **Fast Mode** (`/fast`) zum schnellen Iterieren ·
**`/goal`** zum Zielsetzen · bei UI/Frontend: **Screenshots** geben + **Opus** nutzen (deutlich
besseres Vision-Modell als Sonnet).
- **Explore → Plan → Code:** bei unklarem/mehrdateiigem Vorgehen zuerst im **Plan-Mode** erkunden &
  planen (read-only), dann umsetzen. Kleine, klare Fixes direkt.

## Kontext-Management (Performance — wichtig)
Volle Kontextfenster verschlechtern die Qualität. Darum bewusst sauber halten:
- **`/clear`** zwischen unzusammenhängenden Tasks (vermeidet die „Kitchen-Sink-Session").
- Nach **zwei** erfolglosen Korrekturen am selben Punkt → `/clear` + besser formulierter Prompt
  (statt weiter im verschmutzten Kontext zu korrigieren).
- **`/compact <Fokus>`** zum gezielten Verdichten. **Beim Kompaktieren immer erhalten:** geänderte
  Dateien, Test-/Gate-Befehle und den aktuellen `PLAN.md`-Schritt.
- Große Recherche/Exploration in **Subagenten** auslagern (eigener Kontext), nicht im Hauptkontext.

## Gedächtnis (Obsidian-Vault)
- **Zentrales Selbst-Gehirn** der App in **`app-brain/`** (`core.md` = immer geladener Identitäts-Kern,
  `architecture.md` = Codebase-Karte für Selbst-Änderungen, `capabilities.md`). Projektunabhängig,
  getrennt vom Projekt-`vault/`. `runQuery` hängt `core.md` an jede Dashboard-Anfrage an (G4). Self-Steering = G5.
- **Abruf = Memory-Store-Muster** (Skill `gehirn`): `vault/index.md` ZUERST lesen → dann gezielt
  `python .claude/skills/gehirn/scripts/search_brain.py "<begriff>" [--area …]` bzw. `grep` →
  nur 1–3 relevante Seiten öffnen. **Nie den ganzen Vault laden** (Kontext-Hygiene). Architektur:
  `vault/decisions/gehirn-architektur.md`.
- Entscheidungen → `vault/decisions/` · Lessons/Fixes → `vault/lessons/` · Referenzen → `vault/sources/`
  · Bausteine/Agents → `vault/entities/` · Tagesnotizen → `vault/daily/` (via `/handover`).
- **Lessons mit `area:` skopen** (`ui`/`engine`/`art`/`training`/`infra`/`general`); beim Arbeiten nur
  die zum Task passenden (`area`-relevanten) Lessons laden — nicht den ganzen Ordner.
- `vault/index.md` aktuell halten (Slug + Einzeiler je Seite), mit `[[Wikilinks]]` querverlinken.
- **Lieber ein Detail zu viel notieren** (Pfade, Befehle, Fehlermeldungen wörtlich) — Aufräumen,
  Dedupe, Staleness-Check und Index-Neubau übernimmt **`/dream`** (alle ~10 Sessions).
- (Optional später: llm_wiki auf `vault/` zeigen lassen → Graph + semantische Suche via MCP.)

## Grundregeln (Karpathy)
1. Think Before Coding (bei Unklarheit fragen) · 2. Simplicity First · 3. Surgical Changes · 4. Goal-Driven (verifizierbare Kriterien + Loop)
