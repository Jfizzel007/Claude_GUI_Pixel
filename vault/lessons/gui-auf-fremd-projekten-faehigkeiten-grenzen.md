---
area: engine
tags: [selfsteer, fremd-projekt, grenzen, godot, loop-mechanik]
---
# GUI auf Fremd-Projekten — Fähigkeiten, Grenzen, Verbesserungen (laufend)

Live-Beobachtungen beim Bearbeiten echter Fremd-Projekte über die GUI (Self-Steering + Chat).
**Laufendes Dokument** — bei jedem neuen Projekt-Test ergänzen. Erster Test: `IDLE Game` (Godot 4),
2026-06-20, sichere Kopie ohne Remote.

## 🧭 Gesamt-Fazit (nach 4 Läufen IDLE Game / Godot, 2026-06-20)
Die GUI hat einen **echten Gate-Bug im fremden Spiel diagnostiziert + gefixt** — komplett, sicher,
reviewt. Bewährte Arbeitsteilung: **Diagnose → Chat** (tief/iterativ), **Umsetzung → Self-Steering**
(Worktree + Reviewer + Commit, no-merge bis Freigabe). **Verifikation bleibt beim Menschen** (kein Shell).
Größte Hebel-Verbesserung wäre ein **Custom-Gate + eng gegateter Shell-Zugang für Fremd-Projekte**
(dann könnte die GUI das projekteigene `verify.ps1` selbst ausführen → schließt die Verifikationslücke).
**→ UMGESETZT (2026-06-20, CG.0–CG.4, [[decisions/custom-gate-fremd-projekte]]):** pro Fremd-Projekt ein
konfigurierbarer Gate-Befehl, den `runGate` am bestehenden Kanal (isolierter Worktree) ausführt — npm hat
Vorrang, Befehl ist menschlich getippt (Builder bleibt shell-frei), Auto-Anwenden bleibt opt-in. Damit kann
die GUI Fremd-Projekt-Änderungen erstmals **selbst empirisch verifizieren**. Die Verifikationslücke ist zu.

## ✔️ Validierung (2026-06-20, manuell via PowerShell ausgeführt) — Fix BEWIESEN
Godot `v4.6.3 console` in Downloads gefunden (Auto-Suche von `verify.ps1` greift). Kette belegt:
**sauber → GRÜN (76 passed, exit 0)** · **Syntaxfehler in `src/data/rarity.gd` → ROT (Parse Error
erkannt, exit 1)** · **per git wiederhergestellt → wieder GRÜN (exit 0)**. Vorher wäre der `src/`-Parse-
Fehler fälschlich grün geblieben → der Fix kippt das Gate jetzt korrekt auf rot. **Echter Spiel-Bug
diagnostiziert + gefixt + verifiziert.** (Hinweis: das Ausführen ging nur, weil der Mensch/Claude-Code
Shell-Zugang hat — die GUI-INTERNEN Agenten weiterhin nicht; Grenze bleibt.)

## ✅ Was funktioniert (live belegt)
- **Tiefes Projekt-Verständnis ohne Vorwissen:** Planner zerlegte „warum greift der Godot-Tool nicht?"
  in einen domänen-richtigen 5-Schritte-Plan; Builder las `project.godot`/`tools/*.ps1` und fand
  korrekt `embed_subwindows`, `per_pixel_transparency`, `gl_compatibility`, Main Scene, Binary-Discovery.
- **Echte, brauchbare Diagnose:** Kernbefund war korrekt + konkret (s. u.). Das ist der eigentliche Wert.
- **Sicheres Substrat:** isolierter Worktree, kein Auto-Merge, kein Push → risikolos auf der Kopie.

## ❌ Harte Grenzen (live bestätigt — MERKEN)
1. **Kein Shell/Bash in den GUI-Agenten** → Godot/`verify.ps1`/MCP können **nicht ausgeführt** werden.
   Die GUI **liest + reasoned + schreibt Code**, **verifiziert aber nicht empirisch** (das machst DU).
2. **Kein `package.json` → kein ableitbares Gate** (`npm run verify`) → Änderungen werden **nicht
   auto-verifiziert**; Diff selbst prüfen vor dem Merge. Schwächeres Netz als auf der GUI selbst.
3. **Loop-Mechanik-Falle (wichtig):** Die Self-Steering-Schleife ist für **ÄNDERUNGEN** gebaut. Ein
   reiner **Lese-/Diagnose-Schritt** schreibt nur in den Text-Stream → **kein Diff** → der Loop wertet
   „Builder hat nichts geändert" als **Fehlschlag** und **stoppt** (live: Schritt 1 ✗, „nichts angewandt").
   Die Diagnose war inhaltlich top — sie fiel nur durchs Raster, weil nichts committet werden konnte.

## 📏 Praxis-Regeln (daraus abgeleitet)
- **Reine Diagnose/Analyse → Chat (Dashboard)**, NICHT der Mehrschritt-Loop.
- **Loop nur für Änderungen.** Soll ein Schritt etwas „festhalten/dokumentieren", ihn explizit eine
  **Datei schreiben** lassen (z. B. „schreibe Befund nach `DIAGNOSE.md`") → Diff entsteht → Schritt zählt.
- Fremd-Projekt sicher aufsetzen: **Kopie + `git remote remove origin`** (Ordner-Kopie allein schützt
  das Remote NICHT — `.git` wandert mit). Vgl. [[lessons/auto-loop-ist-gui-self-scoped]].

## 💡 Verbesserungs-Ideen für die GUI (Backlog, aus diesem Test geboren)
- **Diagnose-/Read-only-Lauf-Modus**, der einen geschriebenen Report ODER die Text-Analyse als
  Erfolg wertet (statt „kein Diff = Fehlschlag" → Loop-Stop).
- **Custom-Gate für Fremd-Projekte:** konfigurierbarer Verify-Befehl (z. B. `tools/verify.ps1`), damit
  Nicht-npm-Projekte mit eigenem Skript ein echtes Gate bekommen (braucht aber Shell).
- **Optionaler, eng gegateter Shell-Zugang** für den Self-Steering-Builder im isolierten Worktree, damit
  er projekteigene Verify-Skripte/Engines ausführen kann (Sicherheits-Entscheidung — bewusst offen).
  **→ Stufe 1 UMGESETZT (2026-06-21, [[lessons/builder-exec-stufe1-run-probe]]):** `run_probe` — EIN
  human-konfigurierter **read-only** Befehl pro Repo, den der Builder im Worktree ausführen kann (kein offenes
  Shell; Bash bleibt gesperrt; rein informativ). Stufe 2 (beliebige Befehle mit Pro-Befehl-Freigabe) bleibt offen.

## 🛡️ Test 2 (2026-06-20): voller Loop „Einzelschritt" → Reviewer ist das Netz
Auftrag: `DIAGNOSE.md` mit Godot-Root-Cause schreiben (echte Datei-Änderung → Loop läuft durch).
- **Voller Zyklus lief:** Builder schrieb die Datei → **Gate ✓ grün** (trivial, reine Doku, kein Code) →
  **Reviewer ✗ FAIL** → Apply/Verwerfen-Entscheidung.
- **Schlüssel-Befund:** Auf einem Nicht-npm-Projekt ist der **Gate quasi wirkungslos** (nichts zu
  verifizieren) → **der adversariale Reviewer (Doer≠Judge) ist dort das EIGENTLICHE Sicherheitsnetz.**
  Und er trägt: er fing einen **fachlichen Domänen-Fehler** im Doku-Inhalt — der Builder empfahl als P0
  `--display-driver headless` ZUSÄTZLICH zu `--headless`, was in **Godot 4 ein No-op** ist (`--headless`
  impliziert bereits `--display-driver headless --audio-driver Dummy`). → **Verworfen** (keine falsche
  Diagnose committen). Validierte Reste: `--verbose`, `try/catch`, `$env:GODOT` setzen.
- **Merksatz:** Builder-Output (auch Doku) ist NICHT automatisch korrekt — der Reviewer-FAIL ist ein
  Feature, kein Defekt. Auf Fremd-Projekten ohne Gate: **Review immer laufen lassen, FAIL ernst nehmen.**

## 💬 Test 3 (2026-06-20): dieselbe Diagnose im Dashboard-Chat — klar überlegen
- **Chat-Modus liefert die DEUTLICH bessere Diagnose** als der Self-Steering-Loop: er las **breiter +
  iterativ** (v. a. den Test-Harness `run_tests.gd` + alle `src/**/*.gd` — genau der Knackpunkt), kein
  Loop-Stop, vermied den `--headless`-No-op-Fehler, und bot an, den Fix gleich umzusetzen.
- **Bestätigt die Regel hart: Diagnose/Analyse → Chat, NICHT der Mehrschritt-Loop.**
- **Modus-Unterschied (wichtig):** Chat editiert die **Live-Dateien direkt** (kein Worktree, kein
  Reviewer, kein Apply-Gate) → schnell, aber ohne Review-Disziplin. Self-Steering isoliert im Worktree +
  Reviewer + Apply. Für echte Fixes mit Review/Commit → Self-Steering; für Verstehen → Chat. Beide können
  Godot nicht ausführen (kein Shell) → Verifikation bleibt beim Menschen.
- **Echte Godot-Root-Cause (für IDLE Game wertvoll):** das verify-Gate ist unzuverlässig, weil das
  Erfolgssignal nichts garantiert — ① `run_tests.gd` lädt nur `test_*.gd` → Compile-Fehler in `src/`
  bleiben grün (`quit(0)`); ② Runtime-Fehler in Tests verschluckt (`inst.call` bricht nicht ab → passed);
  ③ `$LASTEXITCODE` bei GUI-Binary stale. **Godot exit-codet Script-/Parse-Fehler NICHT mit ≠0** →
  Output auf Marker scannen. Fix-Prio: P0 `verify.ps1` Output erfassen+scannen, P1 `run_tests.gd` alle
  `src/`-Skripte aktiv `reload()`-kompilieren, P2 Console-Binary erzwingen.

## 🏆 Test 4 (2026-06-20): Self-Steering „Einzelschritt" implementiert den Fix → Reviewer PASS
Auftrag: P0+P1 in `tools/verify.ps1` + `tests/run_tests.gd` umsetzen (korrekter Change → voller Zyklus).
- **Gate ✓ grün** (trivial) → **Reviewer ✓ PASS** mit **tiefer, domänenbewusster** Prüfung:
  rekursiver `_list_gd_files` + `reload(true)`-Compile-Check korrekt; LASTEXITCODE nicht überschrieben;
  Regex trifft echte Fehler ohne benigne Headless-Meldungen rot zu färben; Fallback sauber.
- **Capability-Highlight:** Der **memory-gestützte Reviewer (7.21) zog die PROJEKT-EIGENE Lesson**
  `[[class-name-in-headless-tests]]` aus dem IDLE-Game-Vault und prüfte gezielt den class_name-Cache-
  False-Positive (würde headless ohne `.godot` fälschlich failen) → korrekt als sicher befunden
  (preload/Duck-Typing statt globalem class_name). **Der Reviewer nutzt das Gehirn des Fremd-Projekts.**
- **Fazit der Serie:** Diagnose→Chat, Umsetzung→Self-Steering (Worktree+Reviewer+Commit) funktioniert
  end-to-end auf einem echten Fremd-Projekt. Auf Nicht-npm: Reviewer = Netz, Verifikation (verify.ps1
  ausführen + Bruch-Probe rot) bleibt beim Menschen. **Die GUI hat einen echten Gate-Bug im Spiel
  diagnostiziert UND gefixt.**

## 🧪 Test 5 (2026-06-20): Custom-Gate live — Feature wirkt, neuer Worktree-Befund
Custom-Gate (`powershell -File tools/verify.ps1`) auf der IDLE-Game-Kopie eingetragen → „Einzelschritt".
- **Feature bewiesen:** Der Gate-Block führte `verify.ps1` WIRKLICH aus (Godot lief im isolierten Worktree) —
  vorher „kein Gate". Die Custom-Gate-Verkabelung greift end-to-end.
- **Echtes Rot aus UMGEBUNGSGRUND (kein Code-Bug):** `ERROR: Unable to open res://.godot/imported/…ctex`.
  Der frische **Git-Worktree hat Godots Import-Cache (`.godot/imported/*.ctex`) nicht** (generiert + gitignored
  → nicht im Worktree). Godot kann importierte Ressourcen headless nicht laden → verify rot. = Kandidat P2 der
  Erst-Diagnose, klassischer Godot-Headless-Stolperstein.
- **Folge-Verbesserung (Kandidat CG.5):** in `prepareWorktree` den `.godot/`-Cache des Ziel-Repos in den
  Worktree teilen (analog zur bestehenden `node_modules`-Junction `linkNodeModules`) → Godot-Worktree-Gates
  laufen. Klein, spiegelt vorhandenes Muster. (Alternativ: Import-Pass im Gate — langsamer.)
- **Merksatz:** „Gate läuft jetzt" ≠ „Gate grün". Engine-spezifische Build-Caches (node_modules, `.godot/`)
  müssen im isolierten Worktree verfügbar sein, sonst scheitert der Gate aus Umgebungs- statt Code-Gründen.
- **CG.5 umgesetzt + LIVE GRÜN bestätigt (2026-06-20):** `prepareWorktree` teilt jetzt `.godot/` (per
  Junction, `WORKTREE_SHARED_DIRS`) in den Worktree. Nachtest: „Einzelschritt" (neue Doku-Datei) → Gate
  führte `verify.ps1` aus → Godot lief durch (kein `.ctex`-Fehler) → **✓ Gate grün** + Reviewer PASS.
  Die GUI verifiziert Godot-Fremd-Projekt-Änderungen damit **end-to-end empirisch** — Verifikationslücke ZU.

## 🎮 Konkreter Test-Payload (IDLE Game / Godot) — die Diagnose selbst
- Kein defekter MCP — **es existiert gar kein Godot-MCP**; `.mcp.json` deklariert nur `pixellab`.
- Godot-Steuerung läuft **nur** über `tools/verify.ps1`/`run.ps1`; Binary via `$env:GODOT` oder
  Glob in `%USERPROFILE%\Downloads\`.
- Scheitert `verify.ps1`, dann an: (1) `$env:GODOT` ungesetzt **und** keine `…_console.exe` in Downloads;
  (2) Binary ist „nicht-console"-Variante → kein stdout; (3) fehlendes `.mcp.json` (nur Art-Workflows betroffen).
- **Nächster Schritt für den Menschen (GUI kann's nicht):** `echo $env:GODOT` + Downloads auf
  `…console.exe` prüfen → ggf. `$env:GODOT` setzen / Console-Build laden.

---

## 🎾 Test 6 (2026-06-20): Datenprojekt — riesiges Python-Projekt, Custom-Gate als Backtest-Anker
Zweites Fremd-Projekt, **viel größer** (Python-Datenprojekt). Sichere Kopie mit **eigenem `.git`, kein
Remote** → Self-Steering committet **lokal**, Original `Datenprojekt` bleibt unberührt (vorm
Start belegt: `git remote -v` leer + grep „kein `.py` referenziert das Original"). Custom-Gate =
`python verify_parity.py` (prüft 6 Backtest-Kennzahlen als Paritäts-Anker).

**Befund-Phase (GUI-Chat):** GUI verstand das System ohne Vorwissen, fand 4 Schwächen — überstufte sie aber
(🔴 aus Code-Möglichkeit ohne Daten-Beleg). Mit **Bash an** verifizierte sie die Daten **selbst**
(`verify_parity.py` PASS, Bankroll-Kette `chain_ok`, keine Doppelbuchung) → korrekt re-klassifiziert →
schrieb sich daraus eine Lesson. **Ausführung schließt die Verifikationslücke** (vorher war eine zweite KI nötig).

**Fix-Phase (Self-Steering → dann Orchestrator direkt):** Ziel = rein additive `check_settlement_reconciliation`
in `Workflow/db_health.py` (Fund 3, der strukturelle Kern). Verlauf:
- Self-Steering: Step 1 (Funktion) Gate grün + Reviewer PASS; **Step 2 (Verdrahtung) Reviewer FAIL** → 2×
  verworfen. **Der Reviewer hatte recht:** `{'error':…}`-Shape (5., nicht 4 Shapes) → `m['date']`-KeyError →
  ganzer `db_health.py`-Lauf gecrasht (läuft nach jedem CSV-Schreibvorgang). **Gate (Parität) war blind dafür,
  weil es die neue Funktion nicht aufruft** → eigene Lesson [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]].
- Orchestrator baute es **gehärtet** neu (alle 5 Shapes via Codebase-Konvention `if 'error' in m`,
  Exit-Code byte-identisch) + **empirisch verifiziert** (`--days 7`: **16/16 Bets 1:1** → [OK]; Error-Pfad
  per monkeypatch → kein Crash; Parität PASS) + **unabhängiger Reviewer PASS** (205+/0−) → lokal committet `5a6076c`.

**Neue Belege/Regeln:**
- **Custom-Gate trägt auch auf einem riesigen Python-Projekt** (`verify_parity.py` als Anker) — Verkabelung
  end-to-end. Wie bei Godot: der **isolierte Worktree hat nur git-getrackte Dateien** (hier waren die nötigen
  Daten getrackt; sonst Umgebungs-Rot wie `.godot`/`node_modules`).
- **Audit-Lücke gefunden:** der Reviewer-**Grund** stand nur live im UI, nicht in `.selfsteer-runs/` →
  [[lessons/selfsteer-reviewer-grund-nicht-persistiert]].
- Bestätigt erneut: **Gate schützt Bestehendes, Reviewer prüft Neues** — beide Schichten nötig.
