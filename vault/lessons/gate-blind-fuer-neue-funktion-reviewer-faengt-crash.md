---
area: engine
tags: [selfsteer, reviewer, gate, doer-judge, fremd-projekt, custom-gate]
---
# Gate kann blind für die NEUE Funktion sein — der Reviewer fängt deren Crash-Bugs

**Kontext/Auslöser:** Self-Steering auf dem **Datenprojekt** (Fremd-Projekt, lokale Kopie, kein Remote),
2026-06-20. Ziel: rein additive `check_settlement_reconciliation` in `Workflow/db_health.py`. Custom-Gate
= `python verify_parity.py`. **Gate GRÜN, aber Reviewer FAIL** — und der Reviewer hatte recht.

## Problem
Das Gate war grün (Parität gehalten), trotzdem steckte in der **neu hinzugefügten** Funktion ein echter
Crash: Die Verdrahtung in `main()` machte `m.get('type')` → else → `m['date']`, aber ein Rückgabe-Shape war
`[{'error': …}]` (ohne `type`/`date`) → **KeyError**, der den ganzen `db_health.py`-Lauf abgebrochen hätte
(läuft laut CLAUDE.md **nach jedem Master-CSV-Schreibvorgang**). Wie kann das Gate grün sein?

## Ursache
Ein (Custom-)Gate verifiziert das **bestehende** Verhalten — hier: die Parität der Backtest-Kennzahlen
(`final_bk`, `n_bets`, `wr` …). Es **ruft die neu hinzugefügte Funktion gar nicht auf**. Ein Bug/Crash
**in** dem neuen Code bleibt für das Gate prinzipiell **unsichtbar**.
→ **„Gate grün" = „nichts Bestehendes kaputt", NICHT „das Neue ist korrekt".**

## Lösung (zwei + eine Schicht)
1. **Adversarialer Reviewer (Doer≠Judge)** liest den neuen Code IM KONTEXT → fing den `{'error':…}`-Shape
   vor dem Merge (genau die Klasse Bug, die das Gate nicht sehen kann).
2. **Empirische Eigen-Probe der neuen Funktion** (mit Bash, da Fremd-Projekt-Ausführung möglich war):
   - Happy Path: `db_health.py --days 7` → **16/16 Bets 1:1** gegen Buchungen → echter Positiv-Beweis.
   - **Error-/Leerpfad bewusst provoziert** (monkeypatch → `[{'error':…}]`) → **kein Crash** (Bug behoben).
3. Erst dann committen. Hier zusätzlich ein **unabhängiger Reviewer** → VERDICT PASS (205+/0−, Exit-Code
   byte-identisch, alle 5 Shapes crash-frei) → lokaler Commit `5a6076c`.

## Künftig vermeiden / Regel
- **Grünes Gate ist notwendig, nicht hinreichend.** Schützt das Gate nur Bestehendes (Parität/Regression),
  beweist es NICHTS über frisch hinzugefügten Code, den es nicht aufruft.
- **Bei neuen Funktionen, die das Gate nicht ausführt:** Reviewer ist Pflicht, FAIL ernst nehmen; wo
  Ausführung möglich ist, die Funktion **selbst laufen lassen — Happy Path UND bewusst der Error-/Leerpfad.**
- Verallgemeinert das Custom-Gate-/Self-Verify-Prinzip: das Netz ist nur so gut wie das, was es *anfasst*.

*Belege/Verknüpft:* [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] (Test 6, Datenprojekt) ·
[[decisions/custom-gate-fremd-projekte]] · [[lessons/builder-verifiziert-via-gate-tool-kein-shell]] ·
[[lessons/selfsteer-reviewer-grund-nicht-persistiert]] · [[index]]
