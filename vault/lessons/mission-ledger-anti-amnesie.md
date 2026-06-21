---
area: engine
tags: [self-steering, autonomie, persistenz, mission-ledger, hint-not-truth]
---

# Mission-Ledger: Cross-Session-Gedächtnis der Autonomie (Sprint B)

**Problem:** Jeder autonome Auto-Lauf startete mit `doneTitles=[]` → der Loop „vergaß" zwischen
Sessions, was er schon verifiziert erledigt hatte, und der Decider konnte alte Schritte erneut
vorschlagen (Cross-Session-Amnesie). Das blockierte „länger an einem Projekt arbeiten".

**Lösung:** Ein persistentes, repo-skopiertes **Mission-Ledger** ([[../../src/main/mission]],
elektron-frei wie `selfsteer.ts`): kumuliert verifizierte Schritt-Titel pro Repo (eine JSON-Karte
`repo→Ledger` in userData, Muster wie `readHistory`/`appendHistory`), speist sie als `priorDone`
in den agentischen Loop (`doneTitles = [...(priorDone ?? [])]`) und setzt einen Abschluss-Marker,
wenn die Autonomie „nichts Offenes/Sicheres mehr" meldet.

## Tragende Designprinzipien
- **Hinweis, nicht Wahrheit** (Leitsatz „cursor is hint-not-truth"): Aufgezeichnet wird beim
  **Worktree-Verify** (Gate+Reviewer grün), NICHT beim Merge. Die menschliche Freigabe bleibt die
  Wahrheit. Verwirft der Mensch später einen awaiting-review-Branch, bleibt der Hinweis bewusst
  stehen (sonst wäre der Anti-Amnesie-Wert weg, bis jemand reviewt). Da nur behaltene Ziele
  (`completed>0`) passierte Schritte haben, verschmutzen verworfene Ziele das Ledger nicht.
- **Vergibt keine Rechte.** `priorDone` fließt AUSSCHLIESSLICH in den Decider-Prompt
  (`formatDoneList`) — nie in `isSafeAutoGoal`/`PROTECTED_PATHS`/Gate/Reviewer/Apply/No-Merge.
  Seeden von `doneTitles` verändert weder `completed`, `lastGoodRef`, `resetHard` noch `perStep`.
  (Vgl. [[leitplanke-als-code-nicht-prompt]]: eine Gedächtnis-Schicht darf keine Leitplanke sein.)
- **Reine Transitions + gekapselte fs** (`normalizeLedger`/`recordDone`/`markCompleted`/
  `priorDoneFor` rein + zeit-injiziert, vitest-testbar; `readLedger`/`writeLedger` best-effort wie
  `appendHistory`). `recordDone` dedupliziert case-insensitiv, kappt auf 200 jüngste, hebt bei
  neuem Erledigtem den Abschluss-Marker auf.
- **Kein Stub-Spam:** Der Abschluss-Stub (`writeBrainStub`, kuratierbar im Gehirn-Tab) wird nur beim
  **Übergang** aktiv→abgeschlossen geschrieben (`wasComplete`-Gate) — wiederholte Leerlauf-Ticks
  schreiben nur den Timestamp, keinen neuen Stub. Eindeutiger `stamp` im Pfad → kein Clobber trotz
  konstantem Titel ([[slugify-kollision-stiller-clobber]] nicht verletzt).

**Bewusste Scope-Grenze:** Die Headless-CLI (`selfsteer-cli.ts`) ist nicht ans Ledger verdrahtet
(`priorDone` undefined → altes Verhalten) — die GUI ist der Anti-Amnesie-Pfad, die CLI bleibt
deterministisch ([[headless-recap-nachtlaeufe-deterministisch]]).

Gate: verify **625** (mission.test.ts +10), test:ui **36**. Reviewer PASS (keine Blocker).

## Sprint C — Decider sieht vergangene Ziele + sauberer Abschluss
- **Anti-Re-Pick auf ZIEL-Ebene:** `chooseAutoGoal` liest die Lauf-Records dieses Repos
  (`readSelfsteerRuns().filter(r.repo===repo)`), formatiert sie via pure `formatTriedGoals`
  (dedupe nach Ziel, jüngster Ausgang gewinnt, lesbare Labels) und gibt sie als „BEREITS PROBIERT"-
  Block in `buildDeciderPrompt` — komplementär zum step-level `priorDone` aus dem Ledger
  (Ledger=Schritt-Titel, Run-Records=Ziel-Titel mit Ausgang). Wieder reiner Prompt-Kontext, kein Recht.
- **`missionComplete`** als expliziter Stop in `autoLoopContinue` + `AutoSessionResult.missionComplete`
  → die UI (Sprint D) kann „Mission abgeschlossen" von „gestoppt/Budget" unterscheiden. (Im Live-Loop
  beendet der `break` im Abschluss-Zweig; der Param ist defensive, unit-getestete Redundanz.)
- **Repo-Filter** (`r.repo === repo`) hält, weil beide Record-Quellen (In-Process-Audit + CLI) über
  `repoToplevel` denselben normalisierten Pfad schreiben wie `targetRepo()`.

Gate: verify **628**, test:ui **36**. Reviewer PASS (keine Befunde).
Verwandt: [[self-steering-fremd-projekte]] · [[auto-loop-ist-gui-self-scoped]] · [[vorschlags-modus-advisory-decider]]
