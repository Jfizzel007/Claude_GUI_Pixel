---
area: engine
tags: [react, reducer, event-stream, sequence, testing, character-state, agent-events, burst-capture]
---

# Lesson: Reiner Reducer korrekt, aber die LIVE-Event-Sequenz bricht ihn

- **Datum:** 2026-06-14
- **Kontext/Auslöser:** Schritt 5.2 — success/failure-Animation live unsichtbar, obwohl alle
  Reducer-Tests grün waren.
- **Gilt für (Rolle/Bereich):** engine/ui — jede Zustandsmaschine, die einen Event-STROM konsumiert.

## Problem
`reduceCharacterState(current, event)` war isoliert korrekt (`done`→`success`, 13 Tests grün). Aber im
Live-Strom sendet `runQuery` im `finally` IMMER ein `status:'idle'` DIREKT nach `done`/`error`. Die
reale Folge `done → status:'idle'` überschrieb `success` nach ~1 IPC-Tick mit `idle` → der success/
failure-Flash war live praktisch unsichtbar (2 von 7 Zuständen tot). Die reinen Reducer-Tests prüfen
EINZEL-Events, nie die REIHENFOLGE → der Bug rutschte durch `verify`.

## Ursache
Pure-Reducer-Tests decken Event-PAARE/Sequenzen und zeitliche Effekte (Timer/Flash) nicht ab.
„verify grün" hieß hier nur: jedes Event mappt einzeln richtig — NICHT: die reale Folge ergibt das
gewünschte sichtbare Verhalten. (Gleiche Familie wie [[raf-loop-stale-closure-react]] und
[[cjs-main-esm-dep-startfehler]]: grünes verify ≠ korrektes Laufzeitverhalten.)

## Lösung
- Sequenz-/Timing-abhängige Entscheidungen als EIGENE reine Helfer extrahieren und testen:
  `revertTakesPriority(event, revertActive)` (ein nachgelagertes `status:'idle'` ignorieren, solange
  ein Flash-Revert läuft) + `isFlashEnd(event)`. Damit ist die SEQUENZ-Logik unit-getestet, nicht nur
  der Einzel-Reduce. Der Hook nutzt diese Helfer.
- Den Endzustand (`success`/`failure`) per Timer (REVERT_MS) selbst auf `idle` zurückblenden lassen,
  statt sich auf ein eintreffendes `status:'idle'` zu verlassen.

## Verifikation transienter UI-Zustände (GUI)
Ein 1,4-s-Flash ist per Einzel-Screenshot kaum zu treffen: zwischen „senden" und „capturen" liegt ein
Tool-Round-Trip-Gap, der kurze Zustände verpasst. Lösung: **Senden + Burst-Capture in EINEM Skript**
(kein Gap), viele Frames, je Frame die Mittelfarbe klassifizieren → die Sequenz wird messbar sichtbar
(`think×8 → success×3 → idle…`). So fängt man kurze Live-Zustände deterministisch.

## Künftig vermeiden / Regel
- Bei Event-Strom-Zustandsmaschinen NICHT nur Einzel-Events testen, sondern die kritischen SEQUENZEN
  (Endsequenzen, „X direkt gefolgt von Y") als reine, getestete Helfer.
- Transiente UI-Zustände immer per Burst-Capture-im-selben-Skript prüfen, nie per Einzel-Shot.

Verknüpft: [[index]] · [[raf-loop-stale-closure-react]] · [[cjs-main-esm-dep-startfehler]] · [[../concepts/agent-event-mapping]]
