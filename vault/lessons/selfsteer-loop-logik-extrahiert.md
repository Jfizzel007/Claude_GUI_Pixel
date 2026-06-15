---
area: engine
---

# Lesson: Imperative Loops mit verschachtelten Seiteneffekten verhaltenstreu in reine Funktionen ziehen

**Kontext (7.14, Big-Bet a):** Die Self-Steering-Loops (`selfsteerStartLoop` sequentiell, `selfsteerStartAgentic`
autonom) steckten als langer imperativer Code inline in [ipc.ts](../../src/main/ipc.ts) — ungetestet, der
Audit-Befund „noch nicht autonomie-reif". Ziel: die **Loop-/Übergangslogik** rein + testbar machen, **ohne
Verhaltenswechsel** (Voraussetzung für 7.15 Zustandsautomat + 7.16 Rollback).

## Was extrahiert wurde (in [selfsteer.ts](../../src/main/selfsteer.ts), 5 reine Funktionen)
- `normalizeLoopSteps(raw, max)` — Roh-IPC-Schritte → saubere Liste (nicht-leere Strings, gekappt).
- `decideFixedStep(stepNo, {changed, gateOk?, verdict?})` → `{phase:'passed'|'failed', reason?}` — der
  Schritt-Übergang des sequentiellen Loops (Reihenfolge der Abbruchgründe: keine Änderung → Gate rot → Reviewer≠PASS).
- `classifyAttempt({changed, gateOk?, verdict?})` → `'ok'|'retry'|'stop'` — der Korrektur-Loop (autonom):
  keine Änderung = `stop` (nicht weiter korrigieren), Gate rot / Reviewer≠PASS = `retry`, sonst `ok`.
- `formatDoneList(titles)` — erledigte Titel als nummerierte Liste (`(noch nichts)` bei leer).
- `finalizeLoop({completed, stoppedAt?, reason?, emptyReason})` → `{discard, result: LoopResult}` — die
  Abschluss-Entscheidung (`completed===0` → discard+stopped mit `emptyReason`-Default; sonst done/stopped).

## Kerntechnik: Seiteneffekte VOR der reinen Entscheidung sammeln (Short-Circuit erhalten)
Das Tückische: die Phasen-Seiteneffekte (Gate, Reviewer) liefen im alten Code **kurzschließend** — Gate nur
wenn `changed`, Reviewer nur wenn Gate grün. Würde man alle Ergebnisse blind sammeln und dann EINE reine
Funktion füttern, liefe das Gate auch bei „keine Änderung" → **Verhaltenswechsel**. Lösung: die Phasen
weiter konditional verschachtelt ausführen (`if (changed) { …; if (gate.ok) { review } }`), die Ergebnisse
in `let gateOk/verdict` (anfangs `undefined`) sammeln, und am EINEN Entscheidungspunkt die reine Funktion
rufen. Die reine Funktion ist **total** (akzeptiert `undefined`), die Reihenfolge der Checks im Code spiegelt
die Reihenfolge der Abbruchgründe wider.

## Fallen, die das Verhalten still gekippt hätten
- **`continue` entfernen:** im autonomen Loop sprangen `continue` zur nächsten Korrektur. Nach dem Umbau
  (Reviewer in `if (gate.ok)` genestet) ist die failInfo-Zuweisung die **letzte** Anweisung der for-Schleife
  → Durchfallen = nächste Iteration. `continue` war nur noch redundant. Aber: prüfen, dass NACH der Stelle
  nichts mehr im Schleifenrumpf kommt.
- **`gateOut` aus dem `if`-Block heben:** wird in der retry-`failInfo` (`'Gate rot:\n' + gateOut.slice(-1500)`)
  gebraucht → in den Schleifen-Scope, sonst Typfehler/leer.
- **Stale `verdict` über Korrekturversuche:** `verdict` überlebt Attempts (wie vorher). Unkritisch, **weil**
  `classifyAttempt` `gateOk` VOR `verdict` prüft — ein altes verdict aus Attempt 1 kann die Gate-rot-
  Entscheidung in Attempt 2 nicht verfälschen (exakt wie der alte Gate-`continue` das verdict übersprang).
- **`failed`-Event mit/ohne verdict:** alt `stepEv('failed')` bei no-change/gate-fail, `stepEv('failed', verdict)`
  bei review-fail. Vereinheitlicht zu `stepEv('failed', verdict)` — in den ersten beiden Pfaden ist
  `verdict===undefined`, also bit-identisch. Solche „undefined = weglassen"-Äquivalenzen explizit durchdenken.
- **`emptyReason` nicht vertauschen:** sequentiell `'Kein Schritt bestanden.'`, autonom `'Kein Schritt verifiziert.'`.

## Vorgehen, das sich bewährt hat
Reine Funktion + Tabellen-Tests ZUERST schreiben (16 neue → 293), dann die inline-Logik chirurgisch durch
Aufrufe ersetzen, dann **unabhängiger Reviewer-Subagent** (frischer Blick, Doer≠Judge) mit der expliziten
Frage „Verhalten unverändert?" + Kriterienliste. Bei Refactorings auf **Schutzdateien** (ipc.ts/selfsteer.ts)
ist der adversariale Review Pflicht, nicht Kür — `npm run verify` grün beweist Kompilier-/Test-Erhalt, NICHT
Event-/String-Treue.

Verknüpft: [[index]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[decisions/self-steering-gui-endstate]] ·
[[lessons/reducer-rein-aber-event-sequenz-bricht]]
