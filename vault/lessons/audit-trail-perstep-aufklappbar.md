---
area: engine
---

# Lesson: Belastbarer Audit-Trail — Lauf-Daten im Prozess akkumulieren, am Entscheidungspunkt persistieren

**Kontext (7.17, Audit #8):** Der Self-Steering-Verlauf hielt nur Outcome/Verdict/Steps-Zahl fest. Für
unbeaufsichtigte Autonomie braucht es Nachvollziehbarkeit: WAS wurde gemerged (`mergeSha`), gepusht
(`pushed`), warum endete der Lauf (`stoppedReason`), welche Schritte mit welchem Ausgang (`perStep[]`),
und der konkrete Diff (`diffSnapshot`). In der UI aufklappbar.

## Muster: Akkumulieren im Lauf → Persistieren am Schreibpunkt
Der Verlauf-Eintrag entsteht NICHT im Loop, sondern erst bei **apply** / **discard** (dort lebt
`appendHistory`). Die Schritt-Details fallen aber WÄHREND des Loops an. Lösung:
- Während des Loops ein `perStep: SelfSteerStepRecord[]` lokal akkumulieren (ein `push` je entschiedenem
  Schritt, am selben Punkt wie das `stepEv`/`emit`-Event → garantiert deckungsgleich mit der Live-Anzeige).
- Am Loop-Ende `selfSteer.perStep`/`selfSteer.stoppedReason` setzen — solange `selfSteer != null` (also VOR
  dem `fin.discard`-Null-Setzen).
- apply/discard lesen `ss.perStep`/`ss.stoppedReason` und schreiben sie + `pushed`/`mergeSha` (aus
  `applyChange`) + `diffSnapshot` in den Eintrag.

## Fallen, die geprüft wurden
- **perStep deckungsgleich mit den echten Ausgängen:** `push` am selben Entscheidungspunkt wie `decideFixedStep`
  (sequentiell) bzw. nach dem Attempt-Loop (autonom). Abbrüche (`session.stopped`) brechen VOR dem `push` →
  ein abgebrochener Schritt erzeugt KEINEN Eintrag (richtig). Kein Off-by-one: `step = steps[i]`, `stepEv`
  nutzt `steps[stepNo-1]` = derselbe Titel.
- **attempts (autonom):** `attemptsUsed = attempt` am Schleifenkopf mitführen (1 = ohne Korrektur, 2 = nach
  einer Korrektur bei `MAX_CORRECTIONS=1`).
- **diffSnapshot beim Discard VOR `selfsteer.discard`** lesen — danach ist der Worktree/Branch weg und
  `getDiff` läge leer.
- **Größe:** `diffSnapshot` über eine reine `clampSnapshot(diff, 20000)` kappen (mit Hinweis-Suffix) — sonst
  bläht ein großer Diff die `history.json` auf (50-Einträge-Cap bleibt). Reine Funktion = testbar.
- **UI verträgt Altdaten:** `hasDetail` nur true, wenn ein neues Feld vorliegt → alte Einträge ohne die Felder
  zeigen kein Caret, kein Detail, kein Crash. Undo-Button braucht `e.stopPropagation()`, sonst klappt der Klick
  zusätzlich die Zeile auf/zu.
- **Rein additiv:** nur `push`-Aufrufe + 2 Feldzuweisungen — kein verändertes Loop-/Branch-Verhalten gegenüber
  7.14–7.16 (Reviewer bestätigt).

## Bekanntes Loch — GESCHLOSSEN in 7.22b
Ein Mehrschritt-Lauf mit `completed === 0` wurde im Loop-Finalize per `discard` weggeräumt — OHNE Spur.
**7.22b** schließt das: im `fin.discard`-Zweig beider Loops schreibt jetzt `writeBrainStub` einen **Fehler-Stub**
(`buildFailNote` = Reason + gescheiterte Schritt-Titel) nach `vault/daily/` → gescheiterte Läufe sind
nachvollziehbar + Lerngrundlage fürs `/dream`. Genau ein Stub pro Lauf, best-effort. [[lessons/lernen-aus-fails-stub]]

Verknüpft: [[index]] · [[lessons/echtes-rollback-merge-abort-revert]] · [[lessons/selfsteer-loop-logik-extrahiert]] ·
[[decisions/self-steering-gui-endstate]]
