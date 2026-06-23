---
area: ui
tags: [chat, autoscroll, onscroll, ref, timing, ui-verify, daily-driver]
---

# Auto-Scroll-Guard: Chat reißt beim Hochscrollen nicht mehr zurück

**Befund (aus einer Cross-Check-Debatte):** Der Autoscroll-Effekt `useEffect(() => { el.scrollTop =
el.scrollHeight }, [items])` feuerte **unkonditioniert** bei jedem Token. Scrollte man hoch, um Früheres zu
lesen, wurde man bei jeder Antwort-Zeile zurückgerissen — der häufigste tägliche Reibungspunkt.

## Der Fix — und der Timing-Knackpunkt
- Pure `shouldStickToBottom({scrollTop, scrollHeight, clientHeight}, threshold=40)` in
  [[../../src/renderer/src/transcript]] (`scrollHeight - scrollTop - clientHeight <= threshold`; nicht
  scrollbar/Abstand ≤ 0 → true = immer folgen). Unit-getestet.
- **Messen im `onScroll`, NICHT im Effekt.** Der naive Fix (im Effekt `scrollHeight - scrollTop - clientHeight
  < 40` prüfen) kippt: nach dem Anhängen von Höhe H ist der gemessene Abstand ≈ H → ein Mehrzeilen-Burst
  (H > 40) hält den am Boden klebenden Nutzer fälschlich für „hochgescrollt". Lösung: `onScroll` setzt
  `atBottomRef` (misst die Position **vor** dem nächsten Append), der Effekt liest nur die Ref:
  `if (atBottomRef.current) el.scrollTop = el.scrollHeight`. `atBottomRef` ist eine **Ref** (kein State) →
  kein Extra-Render, die MessageBubble/ToolBlock-Memoisierung bleibt unberührt.

## Die drei Reset-Stellen (sonst Regressionen — Reviewer-Fund)
`atBottomRef` startet `true` und MUSS bei JEDER „eigenen" items-setzenden Aktion auf `true` zurück, sonst
klebt die Ansicht oben fest:
- `openSession` (geladene Session ans Ende), `resetToNew` (neue Session), **und `handleSend`** (die eigene
  Absende-Aktion springt immer ans Ende — diese dritte Stelle wurde zuerst vergessen → eigene Frage + Antwort
  blieben unsichtbar, wenn man vor dem Senden hochgescrollt hatte).
- Konsequenz/Erkenntnis: Der Guard bleibt `false` NUR während des **Stream-Token-Anhängens** (`appendText`
  resettet nicht). Genau dort — und nur dort — verhindert er das Zurückreißen.

## Test-Abgrenzung (ehrlich)
- `data-verify-atbottom` (im onScroll imperativ gesetzt, reiner Test-Seitenkanal, kein Re-Render) macht den
  Guard headless prüfbar.
- ui-verify: (a) lange Session lädt ans Ende · (b) onScroll misst Hochscrollen korrekt · **(c) DISKRIMINIEREND:
  aus dem hochgescrollten Zustand senden → springt ans Ende** (wird ROT ohne den handleSend-Reset).
- **Nicht headless fahrbar:** der reine Stream-Token-„kein-Yank"-Fall (Guard false + Append) — denn jeder
  headless-auslösbare Append (openSession/resetToNew/handleSend) resettet den Guard korrekt auf true; ein echter
  Token-Strom braucht Login. Dieser Fall ruht bewusst auf dem `shouldStickToBottom`-Unit-Test + (b)+(c) + Code.

Gate: verify **659** (+6), test:ui **40** (+1). Reviewer **PASS** (fand die handleSend-Reset-Lücke + eine
vakuum-Invariante → beide behoben + nachverifiziert). Dritter umgesetzter Cross-Check-Hebel.
Verwandt: [[chatview-render-pfad-memo]] · [[reducer-rein-aber-event-sequenz-bricht]]
