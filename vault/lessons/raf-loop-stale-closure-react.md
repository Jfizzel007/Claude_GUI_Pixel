---
area: ui
tags: [react, useeffect, requestanimationframe, stale-closure, animation, deps, sprite, canvas]
---

# Lesson: rAF-/Interval-Loop in React liest props/state → Stale-Closure

- **Datum:** 2026-06-14
- **Kontext/Auslöser:** Schritt 5.1 (SpritePlayer) — die Animation schaltete die Zustände nicht um.
- **Gilt für (Rolle/Bereich):** ui — jeder `requestAnimationFrame`-/`setInterval`-Loop in einem
  `useEffect`, der props/state liest (5.2 Event-Animationen, Sprechblasen, jede Live-Animation).

## Problem
Der rAF-Loop wurde in `useEffect(setupLoop, [data, scale])` aufgesetzt und las im Loop die Prop
`state`. Da `state` NICHT in den Deps stand, lief der beim Mount erzeugte Loop dauerhaft mit dem
**ersten** `state`-Wert weiter (Closure-Bindung). Ein State-Wechsel der Eltern → die Komponente
re-rendert, aber der Effekt läuft NICHT neu → der langlebige Loop sieht weiter den alten Wert → die
Animation friert im Anfangszustand ein. (Verbreiteter Irrtum: „rAF sieht doch den letzten Wert" —
**nein**, die Closure bindet den Wert vom Effekt-Lauf, nicht vom letzten Render.)

## Warum verify/Tests das nicht fangen
rAF + Canvas sind I/O. Die reine Logik (`frame-select.ts`) war unit-getestet + grün, aber die
Komponenten-Verdrahtung („liest der Loop den AKTUELLEN state?") ist kein Unit-Test. → per Code-Read +
echtem Klick-Test gefunden. **„verify grün" ≠ „Animation schaltet um".** (Gleiche Klasse wie der
chokidar-Start-Fail: grünes verify, kaputtes Laufzeitverhalten — siehe [[cjs-main-esm-dep-startfehler]].)

## Lösung
Den im Loop gelesenen reaktiven Wert in die Effect-Deps aufnehmen: `useEffect(setupLoop,
[data, scale, state])` → der Loop wird bei State-Wechsel neu aufgesetzt (frische Closure), das Cleanup
`cancelAnimationFrame` cancelt den alten Loop (kein Doppel-Loop, auch unter StrictMode, da React
Cleanup + Re-Setup synchron im selben Commit ausführt). Animation von vorne via
`startRef.current = performance.now()` im selben Effekt.
- Alternative, wenn Neu-Aufsetzen zu teuer wäre: den Wert über ein **`ref`** (in jedem Render
  aktualisiert) im Loop lesen, Loop einmalig.

## Künftig vermeiden / Regel
- Jeder rAF/Interval-Loop in `useEffect`: ENTWEDER alle gelesenen reaktiven Werte in die Deps, ODER
  per Ref lesen. Niemals einen reaktiven Wert nur aus der Closure eines langlebigen Loops lesen.
- Cleanup ist Pflicht (`cancelAnimationFrame`/`clearInterval`) — sonst Leak/Doppel-Loop.
- UI mit rAF/Canvas IMMER real anklicken/ansehen, nicht nur `verify` vertrauen.

Verknüpft: [[index]] · [[pty-lifecycle-strictmode-race]] · [[debounced-autosave-flush-unmount]] · [[cjs-main-esm-dep-startfehler]]
