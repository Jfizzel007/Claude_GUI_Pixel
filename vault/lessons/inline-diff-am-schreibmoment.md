---
area: ui
tags: [diff, chat, tool-block, stale-closure, vscode-ersatz]
---

# Inline-Diff am Schreibmoment + Live-Refresh des Diff-Panels (Sprint A)

**Problem:** Edit/Write-Tool-Aufrufe zeigten im Chat nur rohes JSON; das „± Änderungen"-Panel
aktualisierte sich nur auf Klick. Für den VSCode-Ersatz-Anspruch braucht es Vertrauen **am Moment
des Schreibens**, nicht erst über einen manuellen Umweg.

## Drei Bausteine
1. **Per-Tool-Diff aus der Tool-Eingabe synthetisieren** — `toolInputDiff(name, input)` in
   [[../../src/renderer/src/diffmodel]]: Edit → gemeinsamer Anfang/Ende als Kontext, abweichende Mitte
   als `-`(alt)/`+`(neu); Write → jede Zeile `+`. Bewusst **pro Aufruf** (zeigt GENAU diese Änderung),
   **nicht** der kumulierte Datei-Stand. Darum hier `old_string`/`new_string` synthetisieren statt
   `gitwork.fileDiff` (das zeigt alle Edits einer Datei zusammen — falsch für „was tat dieser Schritt").
   Kein `null`-Fall → Tool-Block fällt sauber auf rohes JSON zurück (kein Sonderweg/Crash).
2. **Live-Refresh aus dem onEvent-Closure** — der Event-Listener wird EINMAL beim Mount registriert
   (Stale-Closure-Falle, vgl. [[raf-loop-stale-closure-react]]). Lösung: `showDiffRef`/`diffPathRef`
   spiegeln den State per Mirror-Effekt; `refreshChanges` liest `diffPathRef.current` statt `diffPath`
   → der einmal gefangene Closure bleibt korrekt. Refresh nur, **wenn das Panel offen ist**
   (`showDiffRef.current`) und nur nach **datei-ändernden** Tools (`MUTATOR_TOOLS`-Set: Write/Edit/
   MultiEdit/NotebookEdit/Bash) bei `tool_result`, plus einmal bei `done` (fängt den Endstand). Tool-Name
   kommt aus `itemsRef.current` (zum `tool_result`-Zeitpunkt befüllt). **Nicht pro Token feuern.**
3. **Zeilennummern-Gutter** im `DiffView` — `annotateDiff` zählt alt/neu aus den `@@`-Hunk-Headern hoch,
   erst **ab dem ersten Hunk** (synthetische Edit-Diffs ohne Header bekommen so korrekt keine
   irreführenden Nummern).

## Gotcha (Reviewer-Befund, gefixt)
Der git-Marker `\ No newline at end of file` ist **kein Datei-Inhalt** — beim Hochzählen überspringen,
sonst verschieben sich alle folgenden Gutter-Zahlen um 1 (eigener `ln.startsWith('\\')`-Zweig vor `+`/`-`).
→ Reine Logik (`diffmodel.ts`) ausgelagert + unit-getestet machte diesen Kanten-Bug überhaupt erst
sichtbar/fixbar. **Diff-/Parse-Logik gehört in ein reines Modul, nicht in die Komponente.**

Gate: verify **615**, test:ui **36**. Reviewer PASS (1 minor → gefixt).
Verwandt: [[diff-ansicht-chat-edits]] · [[reducer-rein-aber-event-sequenz-bricht]] · [[css-token-existenz-pruefen-nicht-verwendung]]
