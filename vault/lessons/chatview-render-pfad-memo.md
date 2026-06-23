---
area: ui
tags: [performance, react, memo, usememo, render-pfad, referenzstabilitaet, chatview]
---

# ChatView-Render-Pfad: pro-Tastendruck-Reparse killen (memo)

**Befund (aus einer Cross-Check-Debatte, am Code belegt):** `ChatView` hält den Eingabe-Text als **lokalen
State** (`input`). Jeder Tastendruck re-renderte damit die ganze Komponente → `items.map` lief komplett,
`md.render(item.text)` re-parste **jede fertige Nachricht** neu, und `ToolBlock` re-synthetisierte
`toolInputDiff`/`parseSpritePaths` **im Body** (vor dem Aufklapp-Gate). Kosten ∝ Session-Länge → genau der
Daily-Driver-/Coding-Fall wird über die Zeit zäh (im Demo unsichtbar). Treiber ist das **Re-Compute (Parsing/
Diff-Synth)**, NICHT die DOM-Knotenzahl → Fix ist **Memoisierung**, nicht Virtualisierung.

## Der Fix (rein additiv, kein Reducer-Umbau)
- `export const ToolBlock = memo(function ToolBlock(...))` — nur `item`-Prop kreuzt die Grenze.
- Assistant/User-Nachricht in modul-scope `MessageBubble = memo(...)` + `useMemo(() => md.render(item.text), [item.role, item.text])` → fertige Antwort parst **genau einmal**.
- Map-else-Zweig → `<MessageBubble key={item.id} item={item} />` (byte-identisches JSX verschoben).

## Die zwei unsichtbaren Bedingungen (sonst ist memo ein stiller No-Op)
1. **Referenzstabilität der Items.** `memo` bailt nur aus, wenn fertige Items über `setItems` ihre Referenz
   behalten. Die Reducer in [[../../src/renderer/src/transcript]] tun das schon: `appendText` = `items.slice()`
   + nur `next[len-1]` neu; `startTool`/`finishTool`/`finalize` = `.map(... : item)`-Fallthrough → O(1) neue
   Identität pro Event, nicht O(Historie). Plus `key={item.id}` (content-basiert). **Verifizieren, nicht
   annehmen** ([[reducer-rein-aber-event-sequenz-bricht]]: reiner Reducer grün ≠ Live-Sequenz korrekt).
2. **Prop-Stabilität (Hinge wandert Daten→Props).** Ein per-Render-neuer Callback an der memo-Grenze macht
   sie wertlos. `handleMsgLinkClick` hing als body-lokale Funktion an jeder Bubble (`onClick`) → neue Referenz
   pro Render. Weil **zustandslos** (nur `closest('a')`→href→`openExternal`), nach **Modul-Scope** verschoben
   → stabile Referenz, kein `useCallback`-Zeremoniell nötig. Eine Funktion, die nichts aus dem Parent-State
   liest, gehört nicht in dessen Render-Body.

## Bewusst NICHT
- **Kein „plain bis finalize".** Der Render-Pfad hat keinen `state`-Check (`item.role==='assistant' && item.text`)
  → Streaming rendert schon **live** Markdown. „Plain bis finalize" zu bauen wäre eine **Regression**. Die
  streamende Bubble re-parst weiter pro Token (ihr Text ändert sich) — korrekt + bounded; der Fix zielt auf die
  **Quer-Kosten** (ganze Historie pro Tastendruck), nicht die offene Bubble.
- **Keine Virtualisierung** (n = Dutzende/niedrige Hunderte; DOM ist nicht die Kostenquelle).
- **Offen/notiert (memo greift hier nicht):** O(n²)-Reparse der streamenden Bubble + Autoscroll-Reflow pro
  Token — falls je zäh: ein Render-Throttle (rAF/~50 ms), kein Plain-Snap. Nächster Schritt: **Syntax-
  Highlighting** (nur Highlight-Pass `state==='done'`-gegated, Farben als Theme-Tokens).

Gate: verify **653**, test:ui **37**. Reviewer **PASS** (byte-identisches JSX trägt die Regressionssicherheit;
die data-verify-Hooks sitzen am Container, nicht im Bubble-DOM). Erster umgesetzter Hebel aus dem Cross-Check-
Backlog (Lauf 3, Schritt 1). Verwandt: [[reducer-rein-aber-event-sequenz-bricht]] · [[runtime-jank-async-execfile]]
